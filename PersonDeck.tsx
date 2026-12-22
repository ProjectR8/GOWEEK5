import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { tap } from './haptics';

export type DeckSlide = {
  id: string;
  label: string;
  className?: string;
  content: ReactNode;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Резиновая граница: за краем «барабан» тянется туго и возвращается. */
const rubber = (over: number) => (over * 0.32) / (1 + over * 0.45);

/**
 * Не замкнутый «барабан» в пространстве: центральная карточка (фото) и соседние
 * под углом по бокам. Листается пальцем влево/вправо, на концах упирается.
 * Вертикальные жесты остаются браузеру — внутри длинной карточки можно скроллить текст.
 */
export default function PersonDeck({
  slides,
  initial = 0,
  footer,
}: {
  slides: DeckSlide[];
  initial?: number;
  /** Имя и чипы под барабаном — остаются на месте, пока карточки листаются. */
  footer?: ReactNode;
}) {
  const count = slides.length;
  const start = clamp(initial, 0, Math.max(0, count - 1));

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  const pos = useRef(start);
  const vel = useRef(0);
  const raf = useRef(0);
  const step = useRef(240);
  const shown = useRef(start);
  const moved = useRef(false);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    from: number;
    lock: '' | 'x' | 'y';
    lastX: number;
    lastT: number;
    speed: number;
  } | null>(null);

  const [active, setActive] = useState(start);
  const [intro, setIntro] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 1100);
    return () => window.clearTimeout(timer);
  }, []);

  const paint = () => {
    const p = pos.current;

    cardRefs.current.forEach((card, index) => {
      if (!card) return;

      const d = index - p;
      const ad = Math.abs(d);
      const sign = Math.sign(d);
      const near = Math.min(ad, 1);
      const far = Math.max(0, Math.min(ad - 1, 1.5));

      const x = sign * (near * step.current + far * step.current * 0.34);
      const rotate = -sign * (near * 50 + far * 8);
      const depth = -(near * 80 + far * 90);
      const scale = 1 - near * 0.1 - far * 0.06;
      const opacity = ad <= 1 ? 1 : Math.max(0, 1 - (ad - 1) * 1.1);
      const dim = 1 - near * 0.3;

      card.style.transform = `translate3d(${x.toFixed(2)}px, 0, ${depth.toFixed(1)}px) rotateY(${rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      card.style.opacity = opacity.toFixed(3);
      card.style.zIndex = String(100 - Math.round(ad * 10));
      card.style.setProperty('--dim', dim.toFixed(3));
      card.style.setProperty('--focus', (1 - near).toFixed(3));
      card.style.pointerEvents = ad > 1.6 ? 'none' : '';
    });

    stageRef.current?.style.setProperty('--pos', p.toFixed(3));

    if (indicatorRef.current) {
      indicatorRef.current.style.transform = `translate3d(${(clamp(p, 0, count - 1) * 100).toFixed(2)}%, 0, 0)`;
    }

    const nearest = clamp(Math.round(p), 0, count - 1);
    if (nearest !== shown.current) {
      shown.current = nearest;
      setActive(nearest);
      tap('light');
    }
  };

  const measure = () => {
    const card = cardRefs.current[0];
    if (card) step.current = card.offsetWidth * 0.78;
    paint();
  };

  const settle = (target: number, v0 = 0) => {
    cancelAnimationFrame(raf.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pos.current = target;
      vel.current = 0;
      paint();
      return;
    }
    vel.current = v0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;

      // чуть недодемпфированная пружина: один мягкий «довод», без качелей
      vel.current += (-190 * (pos.current - target) - 25 * vel.current) * dt;
      pos.current += vel.current * dt;
      paint();

      if (Math.abs(pos.current - target) < 0.0008 && Math.abs(vel.current) < 0.01) {
        pos.current = target;
        vel.current = 0;
        paint();
        return;
      }

      raf.current = requestAnimationFrame(tick);
    };

    raf.current = requestAnimationFrame(tick);
  };

  useLayoutEffect(() => {
    measure();
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const onDown = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelAnimationFrame(raf.current);
    moved.current = false;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from: pos.current,
      lock: '',
      lastX: event.clientX,
      lastT: performance.now(),
      speed: 0,
    };
  };

  const onMove = (event: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== event.pointerId) return;

    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;

    if (!g.lock) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      g.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (g.lock === 'x') {
        try {
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        } catch {
          // захват не обязателен
        }
      }
    }

    if (g.lock !== 'x') return;

    moved.current = true;

    const now = performance.now();
    const dt = Math.max(1, now - g.lastT);
    g.speed = g.speed * 0.6 + ((event.clientX - g.lastX) / dt) * 1000 * 0.4;
    g.lastX = event.clientX;
    g.lastT = now;

    const raw = g.from - dx / step.current;
    const max = count - 1;
    pos.current = raw < 0 ? -rubber(-raw) : raw > max ? max + rubber(raw - max) : raw;
    paint();
  };

  const onUp = (event: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== event.pointerId) return;
    drag.current = null;

    if (g.lock !== 'x') return;

    const flick = clamp((-g.speed / step.current) * 0.16, -1, 1);
    const target = clamp(Math.round(pos.current + flick), 0, count - 1);
    settle(target, clamp(-g.speed / step.current, -6, 6) * 0.25);
  };

  const go = (index: number) => {
    if (moved.current) return;
    settle(clamp(index, 0, count - 1));
  };

  return (
    <div className="pc" data-active={slides[active]?.id} data-intro={intro ? "yes" : undefined}>
      <div className="pc-tabs" role="tablist" style={{ ['--n' as string]: count }} data-no-back-swipe>
        <span className="pc-ind" ref={indicatorRef} aria-hidden="true" />
        {slides.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            role="tab"
            aria-selected={active === index}
            className={active === index ? 'on' : ''}
            onClick={() => settle(index)}
          >
            {slide.label}
          </button>
        ))}
      </div>

      <div
        className="pc-stage"
        ref={stageRef}
        data-no-back-swipe
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <i className="pc-stars a" aria-hidden="true" />
        <i className="pc-stars b" aria-hidden="true" />

        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`pc-card ${slide.className ?? ''}${active === index ? ' is-active' : ''}`}
            ref={(el) => {
              cardRefs.current[index] = el;
            }}
            onClick={() => (index === active ? undefined : go(index))}
            aria-hidden={active === index ? undefined : true}
          >
            <div className="pc-card-in">{slide.content}</div>
            <span className="pc-shade" aria-hidden="true" />
          </div>
        ))}
      </div>

      {footer}
    </div>
  );
}
