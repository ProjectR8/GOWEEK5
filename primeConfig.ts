// GO-PRIME: клиентская часть конфигурации.
//
// Лимиты, цены и права принадлежат серверу (functions/primeConfig.js) — клиент получает их
// через goGetPrimeState. Значения ниже нужны только для подписей до загрузки состояния
// и для визуального описания элементов каталога.
//
// Как добавить новую коллекцию оформления:
//   1. добавь объект в COLLECTIONS в functions/primeConfig.js (id элементов и доступ);
//   2. опиши внешний вид этих id здесь (THEMES / BANNERS / FRAMES / DECOR) и в prime.css.
// Основной код менять не нужно.

import type { PrimeFilters, PrimeLimits, PrimeView } from './goApi';

export const DEFAULT_LIMITS: { free: PrimeLimits; prime: PrimeLimits } = {
  free: {
    photos: 5,
    savedProfiles: 20,
    themes: 1,
    customBanner: false,
    advancedFilters: false,
    insights: false,
    spotlightPerWeek: 0,
  },
  prime: {
    photos: 10,
    savedProfiles: 100,
    themes: null,
    customBanner: true,
    advancedFilters: true,
    insights: true,
    spotlightPerWeek: 1,
  },
};

// Spotlight занимает каждый N-й слот ленты, остальные анкеты сохраняют порядок.
export const SPOTLIGHT_EVERY_NTH = 5;

// Баннер: 16:5, итоговый размер рисуется на canvas.
export const BANNER_SPEC = {
  width: 1280,
  height: 400,
  maxInputBytes: 12 * 1024 * 1024,
  targetBytes: 600 * 1024,
  types: ['image/jpeg', 'image/png', 'image/webp'],
};

export type Swatch = { title: string; css: string };

export const THEMES: Record<string, Swatch> = {
  default: { title: 'Стандарт', css: 'linear-gradient(135deg,#a78bfa,#6d3fe0)' },
  aurora: { title: 'Аврора', css: 'linear-gradient(135deg,#BBA1FF,#7c4df0)' },
  twilight: { title: 'Сумерки', css: 'linear-gradient(135deg,#f0abfc,#5835B8)' },
  rose: { title: 'Розовый кварц', css: 'linear-gradient(135deg,#fbcfe8,#9d4edd)' },
  midnight: { title: 'Полночь', css: 'linear-gradient(135deg,#9874F5,#3b2a8f)' },
  citrus: { title: 'Цитрин', css: 'linear-gradient(135deg,#F8D8D4,#9061f9)' },
};

export const BANNERS: Record<string, Swatch> = {
  'b-aurora': {
    title: 'Аврора',
    css: 'radial-gradient(70% 120% at 85% 0%,rgba(187, 161, 255,.55),transparent 60%),linear-gradient(120deg,#2a1470,#7c4df0)',
  },
  'b-orbit': {
    title: 'Орбита',
    css: 'radial-gradient(circle at 78% 40%,transparent 0 34%,rgba(255,255,255,.22) 34.5% 35.5%,transparent 36% 48%,rgba(255,255,255,.12) 48.5% 49.5%,transparent 50%),linear-gradient(135deg,#1b0f4a,#6d3fe0 70%,#c4b5fd)',
  },
  'b-nebula': {
    title: 'Туманность',
    css: 'radial-gradient(50% 90% at 20% 30%,rgba(244,114,182,.5),transparent 65%),radial-gradient(55% 100% at 80% 70%,rgba(139,92,246,.7),transparent 65%),#12082b',
  },
  'b-dusk': {
    title: 'Закат',
    css: 'linear-gradient(100deg,#2b1065 0%,#8b3fc7 55%,#f0abfc 100%)',
  },
  'b-glass': {
    title: 'Матовое стекло',
    css: 'linear-gradient(135deg,rgba(255,255,255,.22),rgba(255,255,255,.04) 45%,rgba(196,181,253,.25)),linear-gradient(120deg,#35207a,#5b34c9)',
  },
  'b-wave': {
    title: 'Волна',
    css: 'repeating-linear-gradient(115deg,rgba(255,255,255,.07) 0 2px,transparent 2px 18px),linear-gradient(120deg,#1d1050,#7c4df0)',
  },
};

export const FRAMES: Record<string, { title: string }> = {
  none: { title: 'Без рамки' },
  prime: { title: 'Prime' },
  founder: { title: 'Founder' },
};

export const DECOR: Record<string, { title: string }> = {
  none: { title: 'Без украшений' },
  sparks: { title: 'Искры' },
  orbit: { title: 'Орбита' },
};

export const THEME_ORDER = ['default', 'aurora', 'twilight', 'rose', 'midnight', 'citrus'];

export type Feature = { id: string; title: string; text: string };

export const FEATURES: Feature[] = [
  {
    id: 'profile',
    title: 'Prime Profile',
    text: 'Рамка, темы и акценты, которые видят все, кто открывает твою анкету.',
  },
  {
    id: 'banners',
    title: 'Prime Banners',
    text: 'Свой баннер 16:5 с кадрированием или готовый из коллекции GOWEEK.',
  },
  {
    id: 'discovery',
    title: 'Prime Discovery',
    text: 'Несколько интересов сразу, фильтры по активности, сохранённые настройки.',
  },
  {
    id: 'insights',
    title: 'Prime Insights',
    text: 'Показы, переходы и динамика симпатий за неделю и месяц — без имён смотревших.',
  },
  {
    id: 'spotlight',
    title: 'Prime Spotlight',
    text: 'Раз в неделю анкета заметнее в рекомендациях на три часа. С пометкой «Продвигается».',
  },
  {
    id: 'collections',
    title: 'Prime Collections',
    text: 'Темы, баннеры, рамки и украшения. Новые коллекции появятся без обновления подписки.',
  },
];

export const emptyFilters: PrimeFilters = {
  interests: [],
  mode: 'any',
  minMatch: 0,
  walking: false,
  fresh: false,
  hasPhoto: false,
};

export const filtersActive = (f: PrimeFilters) =>
  f.interests.length > 0 || f.minMatch > 0 || f.walking || f.fresh || f.hasPhoto;

const norm = (value: string) => value.trim().toLowerCase();

type Filterable = {
  interests: string[];
  photoUrl?: string;
  walking?: boolean;
  fresh?: boolean;
};

// Расширенные фильтры работают по уже загруженным публичным данным.
export function passesDiscovery(f: PrimeFilters, person: Filterable, percent: number) {
  if (f.interests.length) {
    const own = new Set(person.interests.map(norm));
    const picked = f.interests.map(norm);

    const ok =
      f.mode === 'all'
        ? picked.every((i) => own.has(i))
        : picked.some((i) => own.has(i));

    if (!ok) return false;
  }

  if (f.minMatch > 0 && percent < f.minMatch) return false;
  if (f.walking && !person.walking) return false;
  if (f.fresh && !person.fresh) return false;
  if (f.hasPhoto && !person.photoUrl) return false;

  return true;
}

/**
 * Spotlight без вытеснения: на каждый N-й показ (seen — сколько карточек уже просмотрено)
 * вперёд выходит одна анкета со Spotlight. Остальные анкеты не удаляются и не переставляются
 * между собой, поэтому бесплатные пользователи не теряют показы.
 */
export function withSpotlight<T extends { prime?: { spotlight: boolean } }>(
  list: T[],
  seen: number,
  every = SPOTLIGHT_EVERY_NTH
): T[] {
  if (seen % every !== every - 1) return list;

  const index = list.findIndex((item) => item.prime?.spotlight);

  if (index <= 0) return list;

  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)];
}

export const founderLabel = (n: number) => String(n).padStart(3, '0');

export const isPrimeView = (view?: PrimeView | null) => Boolean(view && view.active);

export function limitLabel(value: number | null) {
  return value === null ? 'Без ограничений' : String(value);
}

export function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
