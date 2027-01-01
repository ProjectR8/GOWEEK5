/**
 * Колесо событий на главной: карточки по дуге, крутятся по кругу в обе стороны.
 * Позиция живёт в ref и пишется прямо в style, чтобы React не перерисовывался
 * на каждом кадре: он обновляется только когда в центр приезжает новая карточка.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { play, tap, tick, WAVE } from './haptics';
import './wheel.css';

const SLOTS = [-4, -3, -2, -1, 0, 1, 2, 3, 4]; // с запасом по краям на быструю прокрутку
const TICK = 11; // px между делениями шкалы

/* вытягивание карточки вниз → «Все события» */
const PULL_AT = 92; // сколько px пальцем нужно вытянуть
const PULL_MAX = 150; // предел сопротивления: дальше карточка почти не едет
const rubber = (raw: number) => PULL_MAX * (1 - Math.exp(-raw / PULL_MAX));
const PULL_VISUAL = rubber(PULL_AT);
const WAVE_LAG = 55; // мс запаздывания на каждую карточку от центра — бежит волна

type Item = { id: string; title: string };

/* где остановились в прошлый раз: вернуться на то же событие после вкладок и фильтров */
const lastIds: Record<string, string> = {};
const played: Record<string, boolean> = {};

/** Запомнить, какую карточку показать в центре при следующем открытии колеса. */
export function rememberWheel(memory: string, id: string) {
  lastIds[memory] = id;
}

const mod = (value: number, n: number) => ((value % n) + n) % n;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function EventWheel<T extends Item>({
  events,
  onOpen,
  onPull,
  renderCard, bookmark,
  onSwipe,
  swipeBusy = false,
  onCenter,
  canSwipe,
  memory = 'events',
}: {
  events: T[];
  /** card — нажатая карточка: из неё разворачивается экран события. */
  onOpen: (id: string, card: HTMLElement) => void;
  /** Текущую карточку потянули вниз и отпустили — открыть список всех событий (card — из неё разворачивается страница). */
  onPull?: (card: HTMLElement | null) => void;
  renderCard: (event: T, center:boolean, offset:number) => ReactNode;
  bookmark?: (event:T)=>ReactNode;
  /** Режим анкет: взмах центральной карточки вверх или вниз. */
  swipeBusy?: boolean;
  onSwipe?: (id: string, direction: 'up' | 'down') => void;
  onCenter?: (id: string) => void;
  /** Можно ли смахнуть эту анкету (для мэтчей — нельзя: карточка только пружинит назад). */
  canSwipe?: (id: string) => boolean;
  memory?: string;
}) {
  const count = events.length;
  const startIndex = Math.max(0, events.findIndex((event) => event.id === lastIds[memory]));

  const stageRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const pos = useRef(played[memory] || reduced() || count < 2 ? startIndex : startIndex - (onPull ? .45 : 0));
  const anim = useRef<{ to: number; tau: number; done?: () => void } | null>(null);
  const raf = useRef(0);
  const drag = useRef<{
    x: number;
    y: number;
    p: number;
    locked: boolean;
    s: [number, number][];
    axis: 'y' | null;
    pull: boolean;
    step: number;
    lastY: number;
    ys: [number, number][];
  } | null>(null);
  const skipClick = useRef(false);
  const wheelRef = useRef<HTMLDivElement>(null);
  const pull = useRef(0); // px, на которые карточка уже опущена
  const pullRaw = useRef(0); // px пальца
  const pullRaf = useRef(0);
  const trail = useRef<[number, number][]>([]); // след опускания по времени: из него считается волна
  const fling = useRef(0);
  const [center, setCenter] = useState(Math.round(pos.current));

  const lastCenter=useRef(center);
  const measured=useRef(220);
  const cardWidth=()=>measured.current;

  const paintRuler = () => {
    const strip=rulerRef.current?.firstElementChild as HTMLElement | null;
    if(strip) strip.style.transform='translate3d('+(-(pos.current%1)*5*TICK)+'px,0,0)';
  };

  const paint = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const width = cardWidth();
    const radius = width * (bookmark?3.23:3.15);
    const progress = clamp(pull.current / PULL_VISUAL, 0, 1);
    const now = performance.now();
    const history = trail.current;
    // опускание в момент now - ms: дальние карточки повторяют движение центральной с запозданием
    const lagged = (ms: number) => {
      if (!ms || !history.length) return pull.current;
      const at = now - ms;
      for (let i = history.length - 1; i >= 0; i--) if (history[i][0] <= at) return history[i][1];
      return history[0][1];
    };

    stage.querySelectorAll<HTMLElement>('.wheel-card').forEach((card) => {
      // номер места на колесе абсолютный: пока React не обновил карточки, старые стоят где стояли
      const d = Number(card.dataset.slot) - pos.current;
      const far = Math.abs(d);
      const near = Math.max(0, 1 - far);
      const angle = d * 17;
      const rad = (angle * Math.PI) / 180;
      // в анкетах двигается только центральная карточка, в событиях волна идёт по всем
      const drop = onSwipe
        ? pull.current * Math.max(0, 1 - far * 2)
        : lagged(far * WAVE_LAG) * Math.pow(0.62, far);

      card.style.transform =
        `translate3d(${radius * Math.sin(rad)}px, ${radius * (1 - Math.cos(rad)) * (bookmark ? .15 : .8) - 8 * near + drop}px, ${-Math.min(far, 3) * 70}px) ` +
        `rotateY(${Math.sign(d) * Math.min(far, 1) * (bookmark?29:8)}deg) rotateZ(${angle * (bookmark?0:.8)}deg) ` +
        `scale(${(1 - Math.min(far, 2) * 0.07) * (1 - progress * 0.07 * near)})`;
      card.style.opacity = String(clamp(3.4 - far, 0, 1));
      card.style.visibility = far > 3.4 ? 'hidden' : 'visible';
      card.style.zIndex = String(100 - Math.round(far * 10));
      const shade=card.lastElementChild as HTMLElement | null;
      if(shade) shade.style.opacity=String(clamp(far * 0.3, 0, 0.68));
    });

    paintRuler();

    const wheel = wheelRef.current;
    if (wheel) {
      wheel.style.setProperty('--pull', progress.toFixed(3));
      const armed = !onSwipe && pullRaw.current >= PULL_AT;
      wheel.style.setProperty('--up', clamp(-pull.current / PULL_VISUAL, 0, 1).toFixed(3));
      if ((wheel.dataset.armed === 'true') !== armed) wheel.dataset.armed = String(armed);
    }
  };

  /* когда в центр приезжает другая карточка — обновляем содержимое слотов */
  const sync = () => {
    paint();
    const next = Math.round(pos.current);
    if (lastCenter.current!==next) {
      lastCenter.current=next;
      setCenter(next);
      tick();
    }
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

  // Read layout only when the stage changes, before writing any transforms.
  useLayoutEffect(()=>{
    const stage=stageRef.current;
    if(!stage) return;
    const measure=()=>{
      measured.current=stage.querySelector<HTMLElement>('.wheel-card')?.offsetWidth || 220;
      paint();
    };
    measure();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
    observer?.observe(stage);
    window.addEventListener('resize',measure);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
  },[count]);
  useLayoutEffect(paint);

  useEffect(() => {
    if (pos.current !== startIndex && count > 1) go(startIndex, onPull ? .105 : .28);
    played[memory] = true;
    return () => {
      stop();
      cancelAnimationFrame(pullRaf.current);
      cancelAnimationFrame(fling.current);
    };
  }, []);

  useEffect(() => {
    if (!count) return;
    const id = events[mod(center, count)].id;
    lastIds[memory] = id;
    onCenter?.(id);
  }, [center, count, events]);

  const pushTrail = () => {
    const now = performance.now();
    const list = trail.current;
    list.push([now, pull.current]);
    while (list.length > 48 || (list.length > 2 && now - list[0][0] > 700)) list.shift();
  };

  /* карточка возвращается пружиной с перелётом; соседние карточки повторяют её с запозданием — получается волна */
  const springBack = (velocity: number) => {
    cancelAnimationFrame(pullRaf.current);
    pullRaw.current = 0;

    if (reduced()) {
      pull.current = 0;
      pushTrail();
      paint();
      return;
    }

    let v = velocity;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      v += (-230 * pull.current - 23 * v) * dt;
      pull.current += v * dt;

      if (Math.abs(pull.current) < 0.15 && Math.abs(v) < 4) {
        pull.current = 0;
        pushTrail();
        paint();
        return;
      }
      pushTrail();
      paint();
      pullRaf.current = requestAnimationFrame(step);
    };
    pullRaf.current = requestAnimationFrame(step);
  };

  /** Карточка в центре, которую нельзя смахнуть (уже мэтч): тянется туго и возвращается. */
  const centerLocked = () => {
    if (!onSwipe || !canSwipe || !count) return false;
    return !canSwipe(events[mod(Math.round(pos.current), count)].id);
  };

  const pullTo = (raw: number, g: NonNullable<typeof drag.current>) => {
    if (centerLocked()) raw *= 0.28;
    pullRaw.current = raw;
    pull.current = Math.sign(raw) * rubber(Math.abs(raw));
    pushTrail();

    // нарастающая «лесенка» отклика: чем ближе к порогу, тем плотнее удар
    const stepNow = Math.floor(clamp(Math.abs(raw) / PULL_AT, 0, 1) * 6);
    if (stepNow !== g.step) {
      if (stepNow > g.step) tap(stepNow >= 6 ? 'heavy' : stepNow >= 5 ? 'medium' : stepNow >= 3 ? 'light' : 'soft');
      else tap('soft');
      g.step = stepNow;
    }
    paint();
  };

  const sendSwipe = (direction: 'up' | 'down') => {
    if (drag.current || swipeBusy || centerLocked() || stageRef.current?.classList.contains('is-leaving')) return;
    stop();
    const at = mod(Math.round(pos.current), count);
    // после исчезновения анкеты в центр встаёт следующая
    lastIds[memory] = events[mod(at + 1, count)].id;
    play(WAVE);
    pull.current = direction === 'up' ? -700 : 700;
    stageRef.current?.classList.add('is-leaving');
    paint();
    window.setTimeout(() => onSwipe?.(events[at].id, direction), reduced() ? 0 : 240);
  };

  const releaseSwipe = (g: NonNullable<typeof drag.current>) => {
    const raw = pullRaw.current;
    const sample = g.ys.find((item) => performance.now() - item[0] < 90);
    const speed = sample ? Math.abs(g.lastY - sample[1]) / Math.max(8, performance.now() - sample[0]) : 0;

    if (!centerLocked() && (Math.abs(raw) >= PULL_AT || (speed > 1.1 && Math.abs(raw) > 28))) {
      const direction = raw < 0 ? 'up' : 'down';
      sendSwipe(direction);
      return;
    }

    springBack(0);
  };

  const releasePull = (g: NonNullable<typeof drag.current>) => {
    const sample = g.ys.find((item) => performance.now() - item[0] < 90);
    const speed = sample ? (g.lastY - sample[1]) / Math.max(8, performance.now() - sample[0]) : 0; // px/мс вниз
    const commit = pullRaw.current >= PULL_AT || (speed > 1.1 && pullRaw.current > 28);

    if (commit && onPull) {
      play(WAVE);
      const card = stageRef.current?.querySelector<HTMLElement>('.wheel-card[data-offset="0"]') ?? null;
      onPull(card);
      // страница разворачивается поверх — карточка тихо встаёт на место уже под ней, без второй волны
      pullRaw.current = 0;
      window.setTimeout(() => {
        pull.current = 0;
        pushTrail();
        paint();
      }, 520);
    } else {
      if (pullRaw.current > 14) tap('soft');
      springBack(0);
    }
  };

  /* касание на колесе, но не на пул-жесте: листаем страницу сами (на сцене touch-action: none) */
  const flingPage = (velocity: number) => {
    cancelAnimationFrame(fling.current);
    let v = velocity;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(32, now - last);
      last = now;
      window.scrollBy(0, v * dt);
      v *= Math.pow(0.992, dt);
      if (Math.abs(v) > 0.03) fling.current = requestAnimationFrame(step);
    };
    if (Math.abs(v) > 0.2) fling.current = requestAnimationFrame(step);
  };

  const down = (event: React.PointerEvent) => {
    if (swipeBusy || stageRef.current?.classList.contains('is-leaving')) return;
    if (event.button > 0 || (event.target as Element).closest('.orbit-save,.orbit-join')) return;
    cancelAnimationFrame(fling.current);
    // касание по крутящемуся колесу только останавливает его, как на iPhone
    skipClick.current = Boolean(anim.current) && Math.abs((anim.current?.to ?? 0) - pos.current) > 0.35;
    stop();
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      p: pos.current,
      locked: false,
      s: [[performance.now(), event.clientX]],
      axis: null,
      pull: false,
      step: 0,
      lastY: event.clientY,
      ys: [[performance.now(), event.clientY]],
    };
  };

  const move = (event: React.PointerEvent<HTMLElement>) => {
    const g = drag.current;
    if (!g) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    const onStage = event.currentTarget === stageRef.current;

    if (g.axis === 'y') {
      const now = performance.now();
      g.ys.push([now, event.clientY]);
      if (g.ys.length > 6) g.ys.shift();

      if (g.pull) {
        pullTo(onSwipe ? dy - Math.sign(dy) * 8 : Math.max(0, dy - 8), g);
      } else {
        window.scrollBy(0, g.lastY - event.clientY);
      }
      g.lastY = event.clientY;
      return;
    }

    if (!g.locked) {
      if (onStage && Math.abs(dy) >= 8 && Math.abs(dy) > Math.abs(dx)) {
        g.axis = 'y';
        g.pull = onSwipe
          ? Math.abs(pull.current) < 2
          : dy > 0 && window.scrollY <= 1 && Math.abs(pull.current) < 2 && Boolean(onPull);
        skipClick.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        if (g.pull) {
          cancelAnimationFrame(pullRaf.current);
          pullTo(onSwipe ? dy - Math.sign(dy) * 8 : Math.max(0, dy - 8), g);
        }
        g.lastY = event.clientY;
        return;
      }
      if (count < 2 || Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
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

    if (g.axis === 'y') {
      if (g.pull) {
        if (onSwipe) releaseSwipe(g);
        else releasePull(g);
      } else {
        const sample = g.ys.find((item) => performance.now() - item[0] < 90);
        const speed = sample ? (sample[1] - g.lastY) / Math.max(8, performance.now() - sample[0]) : 0;
        flingPage(speed);
      }
      return;
    }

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
    if (swipeBusy || stageRef.current?.classList.contains('is-leaving')) return;
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (Math.abs(slot - pos.current) < 0.05) onOpen(id, card);
    else go(slot, 0.09, () => onOpen(id, card));
  };

  if (!count) return null;

  return (
    <div className="wheel" ref={wheelRef} data-no-tab-swipe data-no-back-swipe>
      <div
        className="wheel-stage"
        ref={stageRef}
        {...gestures}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && onPull) {
            event.preventDefault();
            play(WAVE);
            onPull(stageRef.current?.querySelector<HTMLElement>('.wheel-card[data-offset="0"]') ?? null);
            return;
          }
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

          if(bookmark) return <div key={slot} data-slot={slot} data-offset={offset}
            className="wheel-card" aria-hidden={offset!==0}>
            {renderCard(item,offset===0,offset)}
            <button type="button" className="orbit-open" aria-label={item.title}
              tabIndex={offset===0?0:-1} onClick={e=>pick(slot,item.id,e.currentTarget.parentElement!)}/>
            {offset===0&&bookmark(item)}
            <span className="wheel-shade"/>
          </div>;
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
              {renderCard(item,offset===0,offset)}
              <span className="wheel-shade" />
            </button>
          );
        })}
      </div>

      {onSwipe && (canSwipe?.(events[mod(center, count)].id) === false ? (
        <p className="pw-hint">Открой анкету, чтобы написать</p>
      ) : (
        <div className="pw-actions">
          <button type="button" disabled={swipeBusy} onClick={() => sendSwipe('down')}>Пропустить</button>
          <button type="button" disabled={swipeBusy} onClick={() => sendSwipe('up')}>В компанию</button>
        </div>
      ))}
      {!onSwipe && count > 1 && <div className="wheel-ruler" ref={rulerRef} aria-hidden="true" {...gestures}><i/></div>}

      {onPull && (
        <button type="button" className="wheel-hint" aria-label="Все события"
          onClick={()=>onPull(stageRef.current?.querySelector<HTMLElement>('.wheel-card[data-offset="0"]') ?? null)}>
          <span className="wh-idle">Список встреч</span>
          <span className="wh-go">Отпусти</span>
        </button>
      )}
    </div>
  );
}
