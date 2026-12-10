/**
 * Колесо событий на главной: карточки по дуге, крутятся по кругу в обе стороны.
 * Позиция живёт в ref и пишется прямо в style, чтобы React не перерисовывался
 * на каждом кадре: он обновляется только когда в центр приезжает новая карточка.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './wheel.css';

const SLOTS = [-4, -3, -2, -1, 0, 1, 2, 3, 4]; // с запасом по краям на быструю прокрутку
const TICK = 11; // px между делениями шкалы

type Item = { id: string; title: string };

/* где остановились в прошлый раз: вернуться на то же событие после вкладок и фильтров */
let lastId = '';
let played = false;

const mod = (value: number, n: number) => ((value % n) + n) % n;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function haptic() {
  const tg = (window as unknown as {
    Telegram?: { WebApp?: { HapticFeedback?: { selectionChanged?: () => void } } };
  }).Telegram?.WebApp;
  tg?.HapticFeedback?.selectionChanged?.();
}

export function EventWheel<T extends Item>({
  events,
  onOpen,
  renderCard,
}: {
  events: T[];
  /** card — нажатая карточка: из неё разворачивается экран события. */
  onOpen: (id: string, card: HTMLElement) => void;
  renderCard: (event: T) => ReactNode;
}) {
  const count = events.length;
  const startIndex = Math.max(0, events.findIndex((event) => event.id === lastId));

  const stageRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const pos = useRef(played || reduced() || count < 2 ? startIndex : startIndex - 4);
  const anim = useRef<{ to: number; tau: number; done?: () => void } | null>(null);
  const raf = useRef(0);
  const drag = useRef<{ x: number; y: number; p: number; locked: boolean; s: [number, number][] } | null>(null);
  const skipClick = useRef(false);
  const [center, setCenter] = useState(Math.round(pos.current));

  const cardWidth = () => (stageRef.current?.querySelector<HTMLElement>('.wheel-card')?.offsetWidth || 220);

  const paintRuler = () => {
    const canvas = rulerRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;

    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    if (canvas.width !== Math.round(width * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(44 * ratio);
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, 44);

    const first = Math.floor(pos.current * 5 - width / TICK / 2);
    for (let k = first; k <= first + Math.ceil(width / TICK) + 2; k++) {
      const x = width / 2 + (k - pos.current * 5) * TICK;
      const fade = Math.max(0, 1 - Math.abs(x - width / 2) / (width / 2));
      const major = mod(k, 5) === 0;
      const height = (major ? 17 : 8) + (major ? 8 : 5) * Math.max(0, 1 - Math.abs(x - width / 2) / 40);
      g.fillStyle = `rgba(215,197,255,${fade * (major ? 0.95 : 0.45)})`;
      g.fillRect(x - 1, 22 - height / 2, 2, height);
    }

    g.fillStyle = '#F2A5A0';
    g.beginPath();
    g.moveTo(width / 2 - 5, 0);
    g.lineTo(width / 2 + 5, 0);
    g.lineTo(width / 2, 7);
    g.fill();
  };

  const paint = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const width = cardWidth();
    const radius = width * 3.15;

    stage.querySelectorAll<HTMLElement>('.wheel-card').forEach((card) => {
      // номер места на колесе абсолютный: пока React не обновил карточки, старые стоят где стояли
      const d = Number(card.dataset.slot) - pos.current;
      const far = Math.abs(d);
      const near = Math.max(0, 1 - far);
      const angle = d * 17;
      const rad = (angle * Math.PI) / 180;

      card.style.transform =
        `translate3d(${radius * Math.sin(rad)}px, ${radius * (1 - Math.cos(rad)) * 0.8 - 8 * near}px, ${-Math.min(far, 3) * 70}px) ` +
        `rotateY(${Math.sign(d) * Math.min(far, 1) * 8}deg) rotateZ(${angle * 0.8}deg) scale(${1 - Math.min(far, 2) * 0.07})`;
      card.style.opacity = String(clamp(3.4 - far, 0, 1));
      card.style.visibility = far > 3.4 ? 'hidden' : 'visible';
      card.style.zIndex = String(100 - Math.round(far * 10));
      card.style.setProperty('--shade', String(clamp(far * 0.3, 0, 0.68)));
    });

    paintRuler();
  };

  /* когда в центр приезжает другая карточка — обновляем содержимое слотов */
  const sync = () => {
    paint();
    const next = Math.round(pos.current);
    setCenter((prev) => {
      if (prev !== next) haptic();
      return next;
    });
  };

  const stop = () => {
    anim.current = null;
    cancelAnimationFrame(raf.current);
  };

  const go = (to: number, tau = 0.14, done?: () => void) => {
    stop();
    if (reduced()) {
      pos.current = to;
      sync();
      done?.();
      return;
    }
    anim.current = { to, tau, done };
    let last = performance.now();
    const tick = (now: number) => {
      const a = anim.current;
      if (!a) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      pos.current += (a.to - pos.current) * (1 - Math.exp(-dt / a.tau));

      if (Math.abs(a.to - pos.current) < 0.002) {
        pos.current = a.to;
        anim.current = null;
        sync();
        a.done?.();
        return;
      }
      sync();
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  useLayoutEffect(paint);

  useEffect(() => {
    if (!played && count > 1) go(startIndex, 0.28);
    played = true;
    window.addEventListener('resize', paint);
    return () => {
      stop();
      window.removeEventListener('resize', paint);
    };
  }, []);

  useEffect(() => {
    if (count) lastId = events[mod(center, count)].id;
  }, [center, count, events]);

  const down = (event: React.PointerEvent) => {
    if (event.button > 0 || count < 2) return;
    // касание по крутящемуся колесу только останавливает его, как на iPhone
    skipClick.current = Boolean(anim.current) && Math.abs((anim.current?.to ?? 0) - pos.current) > 0.35;
    stop();
    drag.current = { x: event.clientX, y: event.clientY, p: pos.current, locked: false, s: [[performance.now(), event.clientX]] };
  };

  const move = (event: React.PointerEvent<HTMLElement>) => {
    const g = drag.current;
    if (!g) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;

    if (!g.locked) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      g.locked = true;
      skipClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    const unit = event.currentTarget === rulerRef.current ? 55 : cardWidth() * 0.9;
    pos.current = g.p - dx / unit;
    g.s.push([performance.now(), event.clientX]);
    if (g.s.length > 6) g.s.shift();
    sync();
  };

  const up = (event: React.PointerEvent<HTMLElement>) => {
    const g = drag.current;
    if (!g) return;
    drag.current = null;

    if (!g.locked) {
      go(Math.round(pos.current));
      return;
    }

    const unit = event.currentTarget === rulerRef.current ? 55 : cardWidth() * 0.9;
    const now = performance.now();
    const sample = g.s.find((item) => now - item[0] < 110);
    const speed = sample && now - sample[0] > 8
      ? -(event.clientX - sample[1]) / unit / ((now - sample[0]) / 1000)
      : 0;
    const to = Math.round(pos.current + clamp(speed * 0.28, -14, 14));
    go(to, Math.abs(speed) > 0.5 ? clamp((to - pos.current) / speed, 0.12, 0.5) : 0.12);
  };

  const gestures = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up };

  const pick = (slot: number, id: string, card: HTMLElement) => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (Math.abs(slot - pos.current) < 0.05) onOpen(id, card);
    else go(slot, 0.09, () => onOpen(id, card));
  };

  if (!count) return null;

  return (
    <div className="wheel" data-no-tab-swipe data-no-back-swipe>
      <div
        className="wheel-stage"
        ref={stageRef}
        {...gestures}
        onKeyDown={(event) => {
          if (count < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
          event.preventDefault();
          go(Math.round(anim.current?.to ?? pos.current) + (event.key === 'ArrowRight' ? 1 : -1));
        }}
      >
        {SLOTS.map((offset) => {
          // ключ по месту на колесе: при прокрутке появляется только дальняя карточка, остальные не трогаются
          const slot = center + offset;
          if (count === 1 && slot !== 0) return null;
          const item = events[mod(slot, count)];

          return (
            <button
              type="button"
              key={slot}
              data-slot={slot}
              data-offset={offset}
              className="wheel-card"
              tabIndex={offset === 0 ? 0 : -1}
              aria-hidden={offset !== 0}
              aria-label={item.title}
              onClick={(event) => pick(slot, item.id, event.currentTarget)}
            >
              {renderCard(item)}
              <span className="wheel-shade" />
            </button>
          );
        })}
      </div>

      {count > 1 && <canvas className="wheel-ruler" ref={rulerRef} aria-hidden="true" {...gestures} />}
    </div>
  );
}
