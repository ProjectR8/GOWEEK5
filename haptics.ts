/**
 * Тактильный отклик: одиночные касания и «волны» — серии касаний по таймеру.
 * В Telegram идёт через HapticFeedback, в обычном браузере на Android — через vibrate.
 */

export type Impact = 'soft' | 'light' | 'medium' | 'heavy' | 'rigid';

type Bridge = {
  impactOccurred?: (style: Impact) => void;
  selectionChanged?: () => void;
  notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
};

const bridge = (): Bridge | undefined => {
  try {
    return (window as unknown as { Telegram?: { WebApp?: { HapticFeedback?: Bridge } } }).Telegram?.WebApp
      ?.HapticFeedback;
  } catch {
    return undefined;
  }
};

const MS: Record<Impact, number> = { soft: 6, light: 9, medium: 15, heavy: 24, rigid: 12 };

export function tap(style: Impact = 'light') {
  const h = bridge();
  try {
    if (h?.impactOccurred) h.impactOccurred(style);
    else navigator.vibrate?.(MS[style]);
  } catch {
    // вибрации нет — не страшно
  }
}

export function tick() {
  const h = bridge();
  try {
    if (h?.selectionChanged) h.selectionChanged();
    else navigator.vibrate?.(5);
  } catch {
    // вибрации нет — не страшно
  }
}

export function success() {
  const h = bridge();
  try {
    if (h?.notificationOccurred) h.notificationOccurred('success');
    else navigator.vibrate?.([12, 40, 22]);
  } catch {
    // вибрации нет — не страшно
  }
}

export type Beat = [at: number, style: Impact];

/** Проигрывает серию касаний; возвращает функцию, которая обрывает оставшиеся. */
export function play(pattern: Beat[]) {
  const timers = pattern.map(([at, style]) => window.setTimeout(() => tap(style), at));
  return () => timers.forEach((timer) => window.clearTimeout(timer));
}

/** Волна: нарастает к гребню и спадает. Отпускание карточки при вытягивании вниз. */
export const WAVE: Beat[] = [
  [0, 'soft'],
  [42, 'light'],
  [90, 'medium'],
  [145, 'heavy'],
  [205, 'rigid'],
  [268, 'medium'],
  [335, 'light'],
  [410, 'soft'],
];

/** Короткая волна: раскрытие анкеты и возврат. */
export const RIPPLE: Beat[] = [
  [0, 'light'],
  [55, 'medium'],
  [120, 'light'],
  [200, 'soft'],
];

/**
 * Экран входа: сердцебиение под появление логотипа и трёх слов (GO. MEET. CONNECT. — 0.5 / 0.75 / 1 с),
 * в конце затухающее эхо.
 */
export const SPLASH: Beat[] = [
  [0, 'soft'],
  [140, 'light'],
  [260, 'soft'],
  [500, 'medium'],
  [750, 'medium'],
  [1000, 'heavy'],
  [1090, 'rigid'],
  [1190, 'medium'],
  [1310, 'light'],
  [1450, 'soft'],
  [1620, 'soft'],
];

/** Экран «Присоединиться к GO»: мягкое нарастание, когда появляется карточка входа. */
export const INTRO: Beat[] = [
  [0, 'soft'],
  [90, 'light'],
  [190, 'medium'],
  [320, 'light'],
  [470, 'soft'],
];
