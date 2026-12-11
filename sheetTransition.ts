/** Лист «Все события» выезжает снизу пружиной, строки списка подтягиваются следом. */
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function playEventsSheetIn() {
  const sheet = document.querySelector<HTMLElement>('.events-sheet');
  if (!sheet || still()) return;

  sheet.style.animation = 'none';
  sheet.animate(
    [{ transform: 'translate3d(0, 100%, 0)' }, { transform: 'none' }],
    { duration: 640, easing: 'cubic-bezier(.2,1.04,.26,1)' },
  );

  const rise = (el: Element, delay: number, from: string) =>
    el.animate(
      [{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }],
      { duration: 480, delay, easing: 'cubic-bezier(.22,1,.28,1)', fill: 'backwards' },
    );

  Array.from(sheet.querySelectorAll('.detail-content > *')).forEach((el, index) => {
    if (!el.classList.contains('people-preview')) rise(el, 150 + index * 45, 'translateY(26px)');
  });
  Array.from(sheet.querySelectorAll('.people-preview > *'))
    .slice(0, 9)
    .forEach((el, index) => rise(el, 260 + index * 45, 'translateY(30px) scale(.97)'));
}
