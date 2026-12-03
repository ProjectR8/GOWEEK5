import { useEffect, useRef } from 'react';

/**
 * Единая система жестов «назад / закрыть».
 *
 *  • Полноэкранные страницы (событие, чат, карта, GO-PRIME, анкета…) —
 *    свайп вправо: страница едет за пальцем и уходит вправо.
 *  • Боковая панель (настройки) — свайп вправо.
 *  • Шторки и диалоги (.detail-sheet, просмотр фото, подтверждение) — свайп вниз.
 *  • Состояния внутри вкладки (мастер создания, редактирование анкеты) —
 *    свайп вправо от левого края.
 *
 * Хук ничего не знает про React-состояния экранов: он определяет верхний слой
 * по DOM и в конце жеста вызывает onBack() — ту же функцию, что и кнопка
 * «назад» Telegram. Поэтому любой новый экран получает жесты автоматически,
 * достаточно класса .fs-screen / .group-screen / .detail-backdrop.
 */

type Options = {
  /** Закрыть верхний слой (то же, что BackButton в Telegram). */
  onBack: () => void;
  /** Есть ли состояние внутри вкладки, из которого можно выйти без слоя в DOM. */
  inlineBack: boolean;
  /** Контейнер вкладки — он «едет» при выходе из inline-состояния. */
  followRef?: React.RefObject<HTMLElement | null>;
};

type Kind = 'page' | 'panel' | 'sheet' | 'inline';

const LAYERS =
  '.fs-screen, .group-screen, .detail-backdrop, .confirm-backdrop';

// Где горизонтальный жест принадлежит самому элементу (кроме жеста от края).
const NO_SWIPE =
  'input, textarea, select, [contenteditable], [data-no-back-swipe], ' +
  '.leaflet-container, .ig-viewer';

const EDGE = 32; // px от левого края — «системная» зона жеста назад
const LOCK = 10; // px до определения направления
const COMMIT_RATIO = 0.3; // доля ширины/высоты для закрытия
const COMMIT_SPEED = 0.55; // px/мс — быстрый флик
const OUT_MS = 220;

function haptic() {
  try {
    const tg = (window as unknown as {
      Telegram?: { WebApp?: { HapticFeedback?: { impactOccurred?: (s: string) => void } } };
    }).Telegram?.WebApp;
    tg?.HapticFeedback?.impactOccurred?.('light');
  } catch {
    // вибрации нет — не страшно
  }
}

// Самый верхний слой: по z-index, при равенстве — тот, что позже в DOM.
function topLayer(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(LAYERS);
  let best: HTMLElement | null = null;
  let bestZ = -Infinity;
  all.forEach((el) => {
    const z = parseInt(getComputedStyle(el).zIndex, 10);
    const value = Number.isNaN(z) ? 0 : z;
    if (value >= bestZ) {
      best = el;
      bestZ = value;
    }
  });
  return best;
}

// Вертикально прокрученный блок под пальцем не должен отдавать жест шторке.
function scrolledInside(start: Element | null, stop: Element): boolean {
  let el: Element | null = start;
  while (el && el !== stop.parentElement) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 2) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollTop > 1) return true;
    }
    el = el.parentElement;
  }
  return false;
}

// Горизонтальный скроллер забирает жест, пока не упрётся в начало.
function scrollerConsumes(start: Element | null) {
  let el: Element | null = start;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 4) {
      const ox = getComputedStyle(el).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollLeft > 2) return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function useGestureNav({ onBack, inlineBack, followRef }: Options) {
  const live = useRef({ onBack, inlineBack });
  live.current = { onBack, inlineBack };

  useEffect(() => {
    const s = {
      active: false,
      locked: false,
      kind: 'page' as Kind,
      x: 0,
      y: 0,
      t: 0,
      dx: 0,
      dy: 0,
      target: null as Element | null,
      el: null as HTMLElement | null,
      backdrop: null as HTMLElement | null,
      size: 1,
      busy: false,
    };

    const clear = (el: HTMLElement | null, backdrop: HTMLElement | null) => {
      if (el) {
        el.style.transition = '';
        el.style.transform = '';
        el.style.willChange = '';
        el.classList.remove('is-dragging');
      }
      if (backdrop) {
        backdrop.style.transition = '';
        backdrop.style.removeProperty('--dim');
      }
    };

    const settle = (back: boolean) => {
      const { el, backdrop, kind } = s;
      if (!el) return;
      el.style.transition = `transform ${OUT_MS}ms cubic-bezier(.2,.8,.2,1)`;
      if (backdrop) backdrop.style.transition = `--dim ${OUT_MS}ms linear`;
      el.style.transform = back ? 'translate3d(0,0,0)' : kind === 'sheet'
        ? 'translate3d(0,105%,0)'
        : 'translate3d(105%,0,0)';
      if (backdrop) backdrop.style.setProperty('--dim', back ? '1' : '0');
    };

    const start = (event: TouchEvent) => {
      s.active = false;
      s.locked = false;
      if (s.busy || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const target = event.target as Element | null;
      if (!target) return;

      const layer = topLayer();
      const edge = touch.clientX <= EDGE;
      let kind: Kind;
      let el: HTMLElement | null = null;
      let backdrop: HTMLElement | null = null;

      if (layer) {
        if (layer.classList.contains('detail-backdrop') || layer.classList.contains('confirm-backdrop')) {
          el = layer.firstElementChild as HTMLElement | null;
          backdrop = layer;
          if (!el) return;
          kind = el.classList.contains('settings-sheet') ? 'panel' : 'sheet';
        } else {
          el = layer;
          kind = 'page';
        }

        if (kind === 'sheet') {
          // свайп вниз: шторка должна быть прокручена к началу
          if (scrolledInside(target, el)) return;
          if (target.closest('input, textarea, select, [contenteditable], .leaflet-container')) return;
        } else if (!edge) {
          // не от края — только если жест не принадлежит элементу
          if (target.closest(NO_SWIPE) || scrollerConsumes(target)) return;
          if (el.classList.contains('map-screen')) return;
        }
      } else if (live.current.inlineBack && edge && followRef?.current) {
        kind = 'inline';
        el = followRef.current;
      } else {
        return;
      }

      s.kind = kind;
      s.el = el;
      s.backdrop = backdrop;
      s.target = target;
      s.x = touch.clientX;
      s.y = touch.clientY;
      s.t = performance.now();
      s.dx = 0;
      s.dy = 0;
      s.size = kind === 'sheet' ? el.offsetHeight || window.innerHeight : el.offsetWidth || window.innerWidth;
      s.active = true;
    };

    const move = (event: TouchEvent) => {
      if (!s.active || !s.el) return;

      const touch = event.touches[0];
      const dx = touch.clientX - s.x;
      const dy = touch.clientY - s.y;
      const vertical = s.kind === 'sheet';

      if (!s.locked) {
        const along = vertical ? dy : dx;
        const across = vertical ? dx : dy;
        if (Math.abs(along) < LOCK && Math.abs(across) < LOCK) return;
        // нужное направление и явно доминирует над перпендикулярным
        if (along > 0 && Math.abs(along) > Math.abs(across) * (vertical ? 1.1 : 1.5)) {
          s.locked = true;
          s.el.classList.add('is-dragging');
          s.el.style.willChange = 'transform';
          s.el.style.transition = 'none';
          if (s.backdrop) s.backdrop.style.transition = 'none';
        } else {
          s.active = false;
          return;
        }
      }

      if (event.cancelable) event.preventDefault();

      s.dx = Math.max(0, dx);
      s.dy = Math.max(0, dy);

      if (s.kind === 'inline') {
        // вкладка слегка уезжает вслед за пальцем
        s.el.style.transform = `translate3d(${Math.min(s.dx * 0.5, 120)}px,0,0)`;
        s.el.style.opacity = String(1 - Math.min(s.dx / s.size, 1) * 0.5);
        return;
      }

      const progress = Math.min((vertical ? s.dy : s.dx) / s.size, 1);
      s.el.style.transform = vertical
        ? `translate3d(0,${s.dy}px,0)`
        : `translate3d(${s.dx}px,0,0)`;
      if (s.backdrop) s.backdrop.style.setProperty('--dim', String(1 - progress));
    };

    const end = () => {
      if (!s.active || !s.locked || !s.el) {
        s.active = false;
        return;
      }

      s.active = false;
      const elapsed = Math.max(1, performance.now() - s.t);
      const distance = s.kind === 'sheet' ? s.dy : s.dx;
      const speed = distance / elapsed;
      const commit = distance > s.size * COMMIT_RATIO || (distance > 36 && speed > COMMIT_SPEED);
      const { el, backdrop, kind } = s;

      if (kind === 'inline') {
        el.style.transition = '';
        el.style.transform = '';
        el.style.opacity = '';
        el.classList.remove('is-dragging');
        if (commit) {
          haptic();
          live.current.onBack();
        }
        return;
      }

      if (!commit) {
        s.busy = true;
        settle(true);
        window.setTimeout(() => {
          clear(el, backdrop);
          s.busy = false;
        }, OUT_MS + 20);
        return;
      }

      haptic();
      s.busy = true;
      settle(false);

      window.setTimeout(() => {
        live.current.onBack();
        // Если слой не закрылся (например, идёт сохранение) — возвращаем на место.
        window.setTimeout(() => {
          if (el.isConnected) {
            el.style.transition = `transform ${OUT_MS}ms cubic-bezier(.2,.8,.2,1)`;
            el.style.transform = 'translate3d(0,0,0)';
            if (backdrop) backdrop.style.setProperty('--dim', '1');
            window.setTimeout(() => clear(el, backdrop), OUT_MS + 20);
          }
          s.busy = false;
        }, 90);
      }, OUT_MS - 20);
    };

    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });

    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', end);
    };
  }, [followRef]);
}
