/**
 * Страница «Все события»: разворачивается из карточки, которую потянули вниз
 * (тот же приём, что у экрана события и анкеты). Анимацию ведёт только WAAPI —
 * у самой страницы и её строк нет CSS-анимаций, поэтому ничего не играет дважды.
 */
import { play, RIPPLE, tap } from './haptics';

const EASE = 'cubic-bezier(.22,1,.28,1)';
const PAGE = '.events-page';
const FULL = 'inset(0px 0px 0px 0px round 0px)';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let busy = false;

/** Вызывать сразу после flushSync, когда страница уже в DOM. */
export function expandEventsPage(card: HTMLElement | null) {
  const page = document.querySelector<HTMLElement>(PAGE);
  if (!page || still()) return;

  const parts = {
    head: page.querySelector<HTMLElement>('.ep2-head'),
    filters: page.querySelector<HTMLElement>('.ep2-filters'),
    rows: Array.from(page.querySelectorAll<HTMLElement>('.ep2-row')).slice(0, 10),
    create: page.querySelector<HTMLElement>('.ep2-create'),
  };

  // CSS-появление страницы отключаем: дальше всё делает WAAPI
  page.style.animation = 'none';
  play(RIPPLE);

  const rect = card?.isConnected ? card.getBoundingClientRect() : null;
  const p = page.getBoundingClientRect();

  if (rect && rect.bottom > 0 && rect.top < window.innerHeight) {
    const clip = `inset(${rect.top - p.top}px ${p.right - rect.right}px ${p.bottom - rect.bottom}px ${rect.left - p.left}px round 30px)`;
    page.animate([{ clipPath: clip }, { clipPath: FULL }], { duration: 560, easing: EASE });
  } else {
    page.animate(
      [{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, easing: EASE },
    );
  }

  const rise = (el: HTMLElement | null, delay: number, from: string) =>
    el?.animate(
      [{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }],
      { duration: 480, delay, easing: EASE, fill: 'backwards' },
    );

  rise(parts.head, 170, 'translateY(-18px)');
  rise(parts.filters, 220, 'translateY(18px)');
  parts.rows.forEach((row, index) => rise(row, 270 + index * 42, 'translateY(30px) scale(.97)'));
  rise(parts.create, 420, 'translateY(40px) scale(.9)');
}

/** done() вызывается, когда страница ушла. */
export function collapseEventsPage(done: () => void) {
  const page = document.querySelector<HTMLElement>(PAGE);

  if (busy) return;
  if (!page || still()) {
    done();
    return;
  }

  busy = true;
  tap('light');

  const finish = () => {
    busy = false;
    done();
  };

  page
    .animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(56px) scale(.97)' },
      ],
      { duration: 280, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
    )
    .finished.then(finish, finish);
}
