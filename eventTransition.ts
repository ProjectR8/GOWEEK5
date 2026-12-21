/** Карточка колеса разворачивается в экран события и складывается обратно. */
let busy = false;
const origins = new WeakMap<HTMLElement, HTMLElement>();

const FULL = 'inset(0px 0px 0px 0px round 0px)';
const EASE = 'cubic-bezier(.22,1,.28,1)';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function frames(page: HTMLElement, cover: HTMLElement, card: HTMLElement) {
  const r = card.getBoundingClientRect();
  const p = page.getBoundingClientRect();
  const c = cover.getBoundingClientRect();
  const scale = [r.width / c.width, r.height / c.height];

  return {
    clip: `inset(${r.top - p.top}px ${p.right - r.right}px ${p.bottom - r.bottom}px ${r.left - p.left}px round 28px)`,
    cover: `translate(${r.left + r.width / 2 - (c.left + c.width / 2)}px, ${r.top + r.height / 2 - (c.top + c.height / 2)}px) scale(${scale[0]},${scale[1]})`,
  };
}

export function expandEventPage(card: HTMLElement) {
  const page = document.querySelector<HTMLElement>('.event-page');
  const cover = page?.querySelector<HTMLElement>('.pc-card.is-active');
  if (page) origins.set(page, card);
  if (!page || !cover || still()) return;

  page.style.animation = 'none';
  page.scrollTop = 0;
  const from = frames(page, cover, card);
  const options = { duration: 420, easing: EASE };

  page.animate([{ clipPath: from.clip }, { clipPath: FULL }], options);
  cover.animate([{ transform: from.cover }, { transform: 'none' }], options);

  Array.from(page.querySelectorAll(':scope > :not(.pc), .pc-tabs, .pc-foot, .pc-card:not(.is-active)'))
    .forEach((child, index) => {
      child.animate(
        [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }],
        { duration: 300, delay: 55 + index * 12, easing: EASE, fill: 'backwards' },
      );
    });
}

/** done() вызывается, когда экран сложился (или сразу, если открывали не из колеса). */
export function collapseEventPage(done: () => void) {
  const page = document.querySelector<HTMLElement>('.event-page');
  const cover = page?.querySelector<HTMLElement>('.pc-card.is-active');
  if (busy) return;
  const card = page && origins.get(page);
  if (page) origins.delete(page);
  if (!page || !cover || !card?.isConnected || still()) {
    done();
    return;
  }

  busy = true;
  page.scrollTop = 0;
  const to = frames(page, cover, card);
  const start = getComputedStyle(cover).transform;
  const options: KeyframeAnimationOptions = { duration: 310, easing: 'cubic-bezier(.4,0,.15,1)', fill: 'forwards' };

  Array.from(page.querySelectorAll(':scope > :not(.pc), .pc-tabs, .pc-foot, .pc-card:not(.is-active)'))
    .forEach((child) => child.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }));

  cover.animate([{ transform: start }, { transform: to.cover }], options);
  const shrink = page.animate(
    [{ clipPath: 'inset(0px 0px 0px 0px round 28px)' }, { clipPath: to.clip }],
    options,
  );

  const finish = () => {
    busy = false;
    done();
  };

  shrink.finished
    .then(() => page.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }).finished)
    .then(finish, finish);
}
