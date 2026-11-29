"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWalkHandlers } = require("../goWalk");
const { FieldValue, createFakeDb, HttpsError } = require("./fakeDb");

function setup() {
  const fake = createFakeDb();
  const h = createWalkHandlers({
    db: fake.db, FieldValue, HttpsError,
    requireUser: (r) => r.auth.uid,
    cleanString: (v, max) => String(v ?? "").trim().slice(0, max),
    ageGroup: (age) => (Number(age) < 18 ? 0 : 1),
    now: fake.now,
  });
  const profile = (uid, extra = {}) =>
    fake.docs.set(`profiles/${uid}`, { name: uid, age: 20, city: "Екатеринбург", isVisible: true, tgUsername: `${uid}_u`, ...extra });
  const call = (name, uid, data = {}) => h[name]({ auth: { uid }, data });
  const fails = async (p, code) => assert.rejects(p, (e) => e.code === code);
  return { fake, call, fails, profile };
}

test("включить и выключить сигнал", async () => {
  const { fake, call, profile } = setup();
  profile("tg_a");
  const on = await call("goSetWalk", "tg_a", { on: true, hours: 2, note: "  у набережной  " });
  assert.equal(on.on, true);
  assert.equal(fake.docs.get("profiles/tg_a").walkNote, "у набережной");
  assert.ok(fake.docs.get("profiles/tg_a").walkUntil > fake.now());
  await call("goSetWalk", "tg_a", { on: false });
  assert.equal(fake.docs.get("profiles/tg_a").walkUntil, 0);
});

test("без анкеты и со скрытой анкетой включить нельзя; часы ограничены", async () => {
  const { fake, call, fails, profile } = setup();
  await fails(call("goSetWalk", "tg_none", {}), "failed-precondition");
  profile("tg_h", { isVisible: false });
  await fails(call("goSetWalk", "tg_h", {}), "permission-denied");
  profile("tg_a");
  await call("goSetWalk", "tg_a", { hours: 99 });
  assert.ok(fake.docs.get("profiles/tg_a").walkUntil <= fake.now() + 6 * 3600 * 1000 + 10);
});

test("список: только свои по возрасту, видимые, с городом; сигнал истекает", async () => {
  const { fake, call, profile } = setup();
  profile("tg_me", { city: "Пермь" });
  profile("tg_adult", { city: "Екатеринбург" });
  profile("tg_adult2", { city: "Пермь" });
  profile("tg_teen", { age: 15 });
  profile("tg_hidden", { isVisible: false, walkUntil: fake.now() + 3600 * 1000 }); // скрыли уже после включения
  for (const uid of ["tg_adult", "tg_adult2", "tg_teen"]) await call("goSetWalk", uid, { on: true });
  await call("goSetWalk", "tg_me", { on: true });

  const res = await call("goGetWalkers", "tg_me");
  assert.deepEqual(res.walkers.map((w) => w.uid), ["tg_adult2", "tg_adult"]); // свой город первым
  assert.equal(res.walkers[0].city, "Пермь");
  assert.equal(res.walkers[0].age, 20);
  assert.equal(res.walkers[0].username, "");
  assert.equal(res.me.on, true);

  fake.tick(7 * 3600 * 1000);
  assert.equal((await call("goGetWalkers", "tg_me")).walkers.length, 0);
});

test("отклик: создаёт совпадение, открывает контакт, не дублируется", async () => {
  const { fake, call, fails, profile } = setup();
  profile("tg_a"); profile("tg_b"); profile("tg_teen", { age: 15 });
  await call("goSetWalk", "tg_b", { on: true });
  await call("goSetWalk", "tg_teen", { on: true });

  await fails(call("goRespondWalk", "tg_a", { targetUid: "tg_teen" }), "permission-denied");
  await fails(call("goRespondWalk", "tg_a", { targetUid: "tg_a" }), "invalid-argument");

  const first = await call("goRespondWalk", "tg_a", { targetUid: "tg_b" });
  assert.equal(first.created, true);
  assert.deepEqual(fake.docs.get("matches/tg_a_tg_b").memberUids, ["tg_a", "tg_b"]);
  assert.equal(fake.docs.get("profiles/tg_b").swipesRight, 1);

  const again = await call("goRespondWalk", "tg_a", { targetUid: "tg_b" });
  assert.equal(again.created, false);
  const notes = [...fake.docs.keys()].filter((k) => k.startsWith("notifications/"));
  assert.equal(notes.length, 2);

  const list = await call("goGetWalkers", "tg_a");
  assert.equal(list.walkers[0].matched, true);
  assert.equal(list.walkers[0].username, "tg_b_u");
});

test("отклик на выключенный сигнал отклоняется", async () => {
  const { call, fails, profile } = setup();
  profile("tg_a"); profile("tg_b");
  await fails(call("goRespondWalk", "tg_a", { targetUid: "tg_b" }), "failed-precondition");
});
