import { useEffect, useRef } from 'react';

type Options<T extends string> = {
  /** Порядок вкладок слева направо. */
  order: readonly T[];
  current: T;
  /** false — свайп отключён (открыт оверлей, идёт заполнение формы). */
  enabled: boolean;
  onChange: (next: T, direction: 'left' | 'right') => void;
  /** Элемент, который «следует» за пальцем (необязательно). */
  followRef?: React.RefObject<HTMLElement | null>;
};

// Зоны, где горизонтальный жест принадлежит самому элементу.
const BLOCK =
  'input, textarea, select, [contenteditable], [data-no-tab-swipe], ' +
  '.swipe-stage, .fs-gallery, ' +
  '.leaflet-container, .detail-sheet, .fs-screen, .group-screen, .confirm-dialog, ' +
  '.ig-viewer, .wizard-card, .brand-menu';

const EDGE = 14; // px от края экрана — зона системных жестов
const MIN_DIST = 56; // px для срабатывания
const MIN_SPEED = 0.42; // px/мс — быстрый «флик»

// Горизонтальный скроллер уступает жест вкладкам только когда упёрся в край.
function scrollerConsumes(start: Element | null, dx: number) {
  let el: Element | null = start;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 4) {
      const overflowX = getComputedStyle(el).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') {
        const atStart = el.scrollLeft <= 2;
        const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
        if (dx > 0 ? !atStart : !atEnd) return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Навигация между разделами горизонтальным свайпом.
 * Жест распознаётся только если он явно горизонтальный и начался вне зон,
 * где свайп уже что-то делает (карточки людей, карусели, поля ввода, карта).
 */
export function useTabSwipe<T extends string>({
  order,
  current,
  enabled,
  onChange,
  followRef,
}: Options<T>) {
  const state = useRef({
    x: 0,
    y: 0,
    t: 0,
    active: false,
    locked: false,
    dx: 0,
    target: null as Element | null,
  });

  // Актуальные значения без переподписки на каждый рендер.
  const live = useRef({ order, current, enabled, onChange });
  live.current = { order, current, enabled, onChange };

  useEffect(() => {
    // Слушаем document: оболочка приложения монтируется позже заставки.
    const follow = () => followRef?.current || null;

    const reset = (animate: boolean) => {
      const el = follow();
      if (!el) return;
      el.style.transition = animate ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : '';
      el.style.transform = '';
      el.classList.remove('is-swiping');
    };

    const onStart = (event: TouchEvent) => {
      const s = state.current;
      s.active = false;
      s.locked = false;
      s.dx = 0;

      if (!live.current.enabled || event.touches.length !== 1) return;

      const touch = event.touches[0];
      if (touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;

      const target = event.target as Element | null;
      if (!target || !target.closest('.main-content') || target.closest(BLOCK)) return;
      s.target = target;
      s.x = touch.clientX;
      s.y = touch.clientY;
      s.t = performance.now();
      s.active = true;
    };

    const onMove = (event: TouchEvent) => {
      const s = state.current;
      if (!s.active) return;

      const touch = event.touches[0];
      const dx = touch.clientX - s.x;
      const dy = touch.clientY - s.y;

      if (!s.locked) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          s.active = false; // вертикальный скролл
          return;
        }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          if (scrollerConsumes(s.target, dx)) {
            s.active = false;
            return;
          }
          s.locked = true;
        } else {
          return;
        }
      }

      s.dx = dx;

      const { order: tabs, current: cur } = live.current;
      const index = tabs.indexOf(cur);
      const blocked =
        (dx > 0 && index <= 0) || (dx < 0 && index >= tabs.length - 1);

      // Лёгкое следование за пальцем с затуханием («резинка» на краях).
      const el = follow();
      if (el) {
        const k = blocked ? 0.12 : 0.32;
        el.classList.add('is-swiping');
        el.style.transition = 'none';
        el.style.transform = `translate3d(${Math.max(-90, Math.min(90, dx * k))}px,0,0)`;
      }
    };

    const onEnd = () => {
      const s = state.current;
      if (!s.active || !s.locked) {
        s.active = false;
        reset(false);
        return;
      }

      s.active = false;
      const elapsed = Math.max(1, performance.now() - s.t);
      const speed = Math.abs(s.dx) / elapsed;
      const passed = Math.abs(s.dx) > MIN_DIST || (Math.abs(s.dx) > 28 && speed > MIN_SPEED);

      const { order: tabs, current: cur, onChange: change } = live.current;
      const index = tabs.indexOf(cur);
      const next = s.dx < 0 ? tabs[index + 1] : tabs[index - 1];

      if (passed && next) {
        reset(false);
        change(next, s.dx < 0 ? 'left' : 'right');
      } else {
        reset(true);
      }
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });

    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [followRef]);
}
