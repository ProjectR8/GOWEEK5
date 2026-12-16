/**
 * Анкета разворачивается из нажатой карточки и складывается обратно —
 * тот же приём, что и у экрана события (eventTransition.ts).
 */
import { play, RIPPLE, tap } from './haptics';

let source: HTMLElement | null = null;
let busy = false;

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Snap = { rect: Box; radius: number };

/** Последнее нажатие: из чего разворачивать анкету, если её открыли не с карточки (чат, «Сохранённые», участники…). */
let tapped: { el: HTMLElement; snap: Snap; at: number } | null = null;
const ORIGIN = '.gallery-photo, img, [class*="avatar"], button, [role="button"], a';

const FULL = 'inset(0px 0px 0px 0px round 0px)';
const EASE = 'cubic-bezier(.22,1,.28,1)';
const PAGE = '.person-screen';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Радиус карточки-источника в px: круглые аватарки (50%) тоже сворачиваются красиво. */
function radiusOf(card: HTMLElement, rect: DOMRect) {
  const value = getComputedStyle(card).borderTopLeftRadius || '0px';
  const n = parseFloat(value) || 0;
  const px = value.endsWith('%') ? (Math.min(rect.width, rect.height) * n) / 100 : n;
  return Math.max(0, Math.round(px));
}

function snapOf(card: HTMLElement): Snap {
  const r = card.getBoundingClientRect();
  return {
    rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
    radius: radiusOf(card, r),
  };
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const el = target.closest<HTMLElement>(ORIGIN) ?? target;
      tapped = { el, snap: snapOf(el), at: performance.now() };
    },
    { capture: true, passive: true },
  );
}

/** Элемент, по которому только что нажали (≤1.5 с назад), — стартовая точка для анимации анкеты. */
export function recentTapOrigin(): HTMLElement | null {
  if (!tapped || performance.now() - tapped.at > 1500) return null;
  return tapped.el;
}

function frames(page: HTMLElement, cover: HTMLElement, snap: Snap) {
  const r = snap.rect;
  const p = page.getBoundingClientRect();
  const c = cover.getBoundingClientRect();
  const scale = Math.max(r.width / c.width, r.height / c.height);
  const radius = snap.radius;

  return {
    clip: `inset(${r.top - p.top}px ${p.right - r.right}px ${p.bottom - r.bottom}px ${r.left - p.left}px round ${radius}px)`,
    cover: `translate(${r.left + r.width / 2 - (c.left + c.width / 2)}px, ${r.top + r.height / 2 - (c.top + c.height / 2)}px) scale(${scale})`,
    visible: r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth,
  };
}

const parts = (page: HTMLElement) => ({
  cover: page.querySelector<HTMLElement>('.pc-photo, .fs-gallery'),
  back: page.querySelector<HTMLElement>('.fs-back'),
  actions: page.querySelector<HTMLElement>('.fs-actions'),
  veils: Array.from(page.querySelectorAll<HTMLElement>('.fs-fade, .fs-banner-bg')),
  rows: Array.from(page.querySelectorAll<HTMLElement>('.fs-card > *')),
});

/** Вызывать сразу после того, как экран анкеты попал в DOM (flushSync). */
export function expandPersonPage(card: HTMLElement | null) {
  source = card;
  const page = document.querySelector<HTMLElement>(PAGE);
  if (!page || !card || still()) return;
  const { cover, back, actions, veils, rows } = parts(page);
  if (!cover) return;

  // карточка могла исчезнуть при открытии (закрылся лист «Сохранённые») — берём снимок в момент нажатия
  const snap = card.isConnected ? snapOf(card) : tapped && tapped.el === card ? tapped.snap : null;
  if (!snap) return;

  page.style.animation = 'none';
  // у макета с баннером есть свои CSS-анимации появления (pf-portrait, pf-text): они длиннее
  // нашей и дёргали фото уже после раскрытия — разворачиванием управляем только отсюда
  cover.style.animation = 'none';
  page.querySelector<HTMLElement>('.fs-card')?.style.setProperty('animation', 'none');
  page.querySelectorAll<HTMLElement>('.pc-card').forEach((el) => el.style.setProperty('animation', 'none'));
  page.scrollTop = 0;
  const from = frames(page, cover, snap);
  const options = { duration: 580, easing: EASE };

  play(RIPPLE);

  page.animate([{ clipPath: from.clip }, { clipPath: FULL }], options);
  cover.animate([{ transform: from.cover }, { transform: 'none' }], options);
  veils.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 160, easing: 'ease-out', fill: 'backwards' }));

  rows.forEach((row, index) => {
    row.animate(
      [{ opacity: 0, transform: 'translateY(34px) scale(.98)' }, { opacity: 1, transform: 'none' }],
      { duration: 540, delay: 190 + index * 60, easing: EASE, fill: 'backwards' },
    );
  });

  back?.animate(
    [{ opacity: 0, transform: 'scale(.4) rotate(-40deg)' }, { opacity: 1, transform: 'none' }],
    { duration: 520, delay: 240, easing: 'cubic-bezier(.3,1.6,.4,1)', fill: 'backwards' },
  );

  // у панели нет подложки: кнопки по очереди всплывают снизу, как плавающие стеклянные капли
  actions &&
    Array.from(actions.children).forEach((button, index) => {
      (button as HTMLElement).animate(
        [
          { opacity: 0, transform: 'translateY(46px) scale(.55)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 600, delay: 300 + index * 70, easing: 'cubic-bezier(.3,1.5,.4,1)', fill: 'backwards' },
      );
    });
}

/** done() вызывается, когда экран сложился (или сразу, если открывали не из карточки). */
export function collapsePersonPage(done: () => void) {
  const page = document.querySelector<HTMLElement>(PAGE);
  const card = source;

  if (busy) return;
  if (!page || still()) {
    source = null;
    done();
    return;
  }

  const { cover, back, actions, veils, rows } = parts(page);
  const target = card?.isConnected && cover ? frames(page, cover, snapOf(card)) : null;

  busy = true;
  page.scrollTop = 0;
  tap('light');

  const finish = () => {
    busy = false;
    source = null;
    done();
  };

  rows.concat(veils, back ? [back] : []).forEach((el) =>
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }),
  );
  actions?.animate(
    [
      { opacity: 1, transform: 'translateX(-50%) translateY(0)' },
      { opacity: 0, transform: 'translateX(-50%) translateY(100%)' },
    ],
    { duration: 240, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
  );

  // карточки нет на экране (прокрутили список, перерисовали) — просто плавно опускаем
  if (!target || !target.visible || !cover) {
    page
      .animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(44px) scale(.97)' },
        ],
        { duration: 280, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
      )
      .finished.then(finish, finish);
    return;
  }

  const options: KeyframeAnimationOptions = { duration: 440, easing: 'cubic-bezier(.4,0,.15,1)', fill: 'forwards' };
  cover.animate([{ transform: 'none' }, { transform: target.cover }], options);
  const shrink = page.animate([{ clipPath: 'inset(0px 0px 0px 0px round 28px)' }, { clipPath: target.clip }], options);

  shrink.finished
    .then(() => page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished)
    .then(finish, finish);
}
