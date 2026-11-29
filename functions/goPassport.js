"use strict";

/**
 * GO-ПАСПОРТ — достижения за реальную активность.
 *
 * Отдельной коллекции верхнего уровня нет: штампы лежат в подколлекции профиля.
 *   profiles/{uid}/stamps/{eventId} — { eventId, title, kind, category, date, role, createdAt }
 * Штамп выдаёт только сервер (goCheckInEvent в goEvents.js), клиент его записать не может.
 * Уровень и достижения всегда вычисляются из штампов, поэтому хранить их отдельно не нужно.
 */

const STAMPS_MAX = 200;

const XP_GUEST = 10;
const XP_HOST = 15;
const XP_BONUS_SPECIAL = 5; // дополнительно за GO-СБОР и GO-ДРОП

const LEVELS = [
  { level: 1, name: "Новичок", xp: 0 },
  { level: 2, name: "Свой", xp: 20 },
  { level: 3, name: "Завсегдатай", xp: 50 },
  { level: 4, name: "Знаток города", xp: 100 },
  { level: 5, name: "Легенда GO", xp: 200 },
];

// Каждое достижение считается по списку штампов. progress/target нужны для полоски в UI.
const ACHIEVEMENTS = [
  {
    id: "first_stamp",
    title: "Первый штамп",
    text: "Сходи на любое событие",
    target: 1,
    count: (stamps) => stamps.length,
  },
  {
    id: "five_stamps",
    title: "Пять встреч",
    text: "Собери 5 штампов",
    target: 5,
    count: (stamps) => stamps.length,
  },
  {
    id: "ten_stamps",
    title: "Десятка",
    text: "Собери 10 штампов",
    target: 10,
    count: (stamps) => stamps.length,
  },
  {
    id: "gather_3",
    title: "Душа компании",
    text: "3 раза сходи на GO-СБОР",
    target: 3,
    count: (stamps) => stamps.filter((s) => s.kind === "gather").length,
  },
  {
    id: "drop_1",
    title: "Успел на дроп",
    text: "Побывай на GO-ДРОПе",
    target: 1,
    count: (stamps) => stamps.filter((s) => s.kind === "drop").length,
  },
  {
    id: "host_1",
    title: "Организатор",
    text: "Проведи своё событие с гостями",
    target: 1,
    count: (stamps) => stamps.filter((s) => s.role === "host").length,
  },
  {
    id: "explorer_3",
    title: "Исследователь",
    text: "Побывай в 3 разных категориях",
    target: 3,
    count: (stamps) =>
      new Set(stamps.map((s) => s.category).filter(Boolean)).size,
  },
];

function xpOf(stamps) {
  return stamps.reduce((sum, stamp) => {
    const base = stamp.role === "host" ? XP_HOST : XP_GUEST;
    const bonus = stamp.kind === "gather" || stamp.kind === "drop"
      ? XP_BONUS_SPECIAL
      : 0;

    return sum + base + bonus;
  }, 0);
}

function levelOf(xp) {
  let current = LEVELS[0];

  for (const row of LEVELS) {
    if (xp >= row.xp) current = row;
  }

  const next = LEVELS.find((row) => row.xp > current.xp) || null;

  return {
    level: current.level,
    levelName: current.name,
    levelFromXp: current.xp,
    nextLevelXp: next ? next.xp : null,
  };
}

// Чистая функция без обращения к базе: удобно тестировать.
function computePassport(stamps) {
  const xp = xpOf(stamps);

  return {
    xp,
    stampCount: stamps.length,
    ...levelOf(xp),
    achievements: ACHIEVEMENTS.map((item) => {
      const progress = Math.min(item.target, item.count(stamps));

      return {
        id: item.id,
        title: item.title,
        text: item.text,
        progress,
        target: item.target,
        earned: progress >= item.target,
      };
    }),
  };
}

function createPassportHandlers({ db, requireUser }) {
  const toMillis = (value) =>
    value && typeof value.toMillis === "function" ? value.toMillis() : null;

  async function loadStamps(uid) {
    const snap = await db
      .collection("profiles")
      .doc(uid)
      .collection("stamps")
      .limit(STAMPS_MAX)
      .get();

    return snap.docs
      .map((doc) => {
        const data = doc.data();

        return {
          id: doc.id,
          eventId: data.eventId || doc.id,
          title: data.title || "Событие",
          kind: data.kind || "meetup",
          category: data.category || "",
          date: data.date || "",
          role: data.role === "host" ? "host" : "guest",
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  // Краткая сводка для чужой анкеты: без списка штампов.
  async function summaryFor(uid) {
    const stamps = await loadStamps(uid);
    const passport = computePassport(stamps);

    return {
      level: passport.level,
      levelName: passport.levelName,
      stampCount: passport.stampCount,
    };
  }

  async function goGetPassport(request) {
    const uid = requireUser(request);
    const stamps = await loadStamps(uid);

    return { stamps, ...computePassport(stamps) };
  }

  return { goGetPassport, summaryFor };
}

module.exports = {
  createPassportHandlers,
  computePassport,
  LEVELS,
  ACHIEVEMENTS,
};
