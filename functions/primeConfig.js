"use strict";

/**
 * GO-PRIME — вся конфигурация подписки в одном месте.
 *
 * Хочешь поменять лимит, цену, длительность Spotlight или добавить коллекцию оформления —
 * правь только этот файл (и, для новой коллекции, визуал в primeConfig.ts на клиенте).
 * Клиент получает действующие значения с сервера (goGetPrimeState), поэтому проверки
 * нигде больше не дублируются.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

// null = без ограничения.
const LIMITS = {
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

// Цены в Telegram Stars (XTR). Подставь свои перед включением оплаты.
const PLANS = {
  month: { id: "month", days: 30, stars: 199, title: "1 месяц" },
  quarter: { id: "quarter", days: 90, stars: 499, title: "3 месяца" },
  year: { id: "year", days: 365, stars: 1490, title: "12 месяцев" },
};

const FOUNDERS = {
  max: 100,
  freeDays: 365,
  // Голосуют только Основатели.
};

const SPOTLIGHT = {
  durationMinutes: 180,
  windowDays: 7,
  // В ленте рекомендаций Spotlight-анкета занимает каждый N-й слот,
  // остальные анкеты сохраняют свой порядок — бесплатные пользователи не вытесняются.
  everyNth: 5,
};

const BANNER = {
  maxBytes: 2 * 1024 * 1024,
  contentTypes: ["image/jpeg", "image/webp"],
  // 16:5 — итоговый размер, который клиент рисует на canvas.
  width: 1280,
  height: 400,
};

const STATS = {
  maxRangeDays: 30,
  // Дедупликация: один зритель учитывается один раз в сутки на каждую анкету.
  seenTtlDays: 3,
  trackBatchMax: 20,
};

const FILTERS = {
  maxInterests: 8,
  maxMinMatch: 100,
};

/**
 * Каталог оформления. access: "free" | "prime" | "founder".
 * Новая коллекция = новый объект в COLLECTIONS, основной код менять не нужно.
 * Визуальное описание каждого id живёт в primeConfig.ts (клиент).
 */
const COLLECTIONS = [
  {
    id: "base",
    title: "GO Basic",
    access: "free",
    themes: ["default"],
    frames: ["none"],
    banners: [],
    decor: ["none"],
  },
  {
    id: "prime-core",
    title: "Prime Core",
    access: "prime",
    themes: ["aurora", "twilight", "rose", "midnight", "citrus"],
    frames: ["prime"],
    banners: ["b-aurora", "b-orbit", "b-nebula", "b-dusk", "b-glass", "b-wave"],
    decor: ["sparks", "orbit"],
  },
  {
    id: "founders",
    title: "Founders",
    access: "founder",
    themes: [],
    frames: ["founder"],
    banners: [],
    decor: [],
  },
];

const KINDS = ["themes", "frames", "banners", "decor"];

function limitsFor(active) {
  return active ? LIMITS.prime : LIMITS.free;
}

/** Все id указанного вида (themes/frames/banners/decor) вместе с требуемым доступом. */
function catalogIndex(kind) {
  const map = new Map();

  for (const collection of COLLECTIONS) {
    for (const id of collection[kind] || []) {
      map.set(id, collection.access);
    }
  }

  return map;
}

/** Можно ли пользователю применить элемент каталога. */
function canUseItem(kind, id, { active, founder }) {
  const access = catalogIndex(kind).get(id);

  if (!access) return false;
  if (access === "free") return true;
  if (access === "founder") return founder === true;

  return active === true;
}

const DEFAULT_STYLE = {
  theme: "default",
  frame: "none",
  decor: "none",
  bannerType: "none", // none | preset | custom
  bannerPreset: "",
  bannerUrl: "",
};

module.exports = {
  DAY_MS,
  LIMITS,
  PLANS,
  FOUNDERS,
  SPOTLIGHT,
  BANNER,
  STATS,
  FILTERS,
  COLLECTIONS,
  KINDS,
  DEFAULT_STYLE,
  limitsFor,
  catalogIndex,
  canUseItem,
};
