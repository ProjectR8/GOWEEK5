"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { computePassport } = require("../goPassport");

const stamp = (extra = {}) => ({
  kind: "meetup", role: "guest", category: "Игры", ...extra,
});

test("пустой паспорт: уровень 1, достижения не получены", () => {
  const p = computePassport([]);
  assert.equal(p.level, 1);
  assert.equal(p.xp, 0);
  assert.equal(p.stampCount, 0);
  assert.equal(p.nextLevelXp, 20);
  assert.ok(p.achievements.every((a) => !a.earned));
});

test("опыт: гость 10, организатор 15, СБОР и ДРОП дают бонус 5", () => {
  const p = computePassport([
    stamp(), stamp({ role: "host" }), stamp({ kind: "gather" }), stamp({ kind: "drop", role: "host" }),
  ]);
  assert.equal(p.xp, 10 + 15 + 15 + 20);
  assert.equal(p.level, 3);
});

test("достижения: счётчики и пороги", () => {
  const stamps = [
    stamp({ kind: "gather", category: "Игры" }),
    stamp({ kind: "gather", category: "Спорт" }),
    stamp({ kind: "gather", category: "Музыка" }),
    stamp({ kind: "drop", category: "Спорт", role: "host" }),
    stamp(),
  ];
  const byId = Object.fromEntries(computePassport(stamps).achievements.map((a) => [a.id, a]));
  assert.equal(byId.first_stamp.earned, true);
  assert.equal(byId.five_stamps.earned, true);
  assert.equal(byId.ten_stamps.earned, false);
  assert.equal(byId.ten_stamps.progress, 5);
  assert.equal(byId.gather_3.earned, true);
  assert.equal(byId.drop_1.earned, true);
  assert.equal(byId.host_1.earned, true);
  assert.equal(byId.explorer_3.earned, true);
});

test("максимальный уровень: следующего нет", () => {
  const stamps = Array.from({ length: 20 }, () => stamp({ role: "host", kind: "drop" }));
  const p = computePassport(stamps);
  assert.equal(p.level, 5);
  assert.equal(p.nextLevelXp, null);
});
