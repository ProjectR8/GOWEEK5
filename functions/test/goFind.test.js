"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createFindHandlers } = require("../goFind");
const { makeFindPhotoCleaner } = require("../findPhoto");
const { FieldValue, createFakeDb, HttpsError } = require("./fakeDb");

const NOW = Date.parse("2026-12-06T12:00:00Z");

function setup() {
  const fake = createFakeDb();
  let clock = NOW;
  const handlers = createFindHandlers({
    db: fake.db,
    FieldValue,
    HttpsError,
    requireUser: (request) => {
      const uid = request.auth?.uid;
      if (!uid || !uid.startsWith("tg_")) throw new HttpsError("unauthenticated", "no");
      return uid;
    },
    cleanString: (v, n) => String(v ?? "").trim().slice(0, n),
    ageGroup: (age) => (Number(age) < 18 ? 0 : 1),
    now: () => (clock += 1000),
  });

  const profiles = {
    tg_a: { name: "Аня", age: 16, city: "Оренбург", tgUsername: "anya", showUsername: true },
    tg_b: { name: "Боб", age: 15, city: "Оренбург", tgUsername: "bob", showUsername: false },
    tg_c: { name: "Кира", age: 17, city: "Самара" },
    tg_adult: { name: "Взрослый", age: 35, city: "Оренбург" },
  };
  for (const [uid, p] of Object.entries(profiles)) fake.docs.set(`profiles/${uid}`, p);

  const call = (fn, uid, data) => handlers[fn]({ auth: uid ? { uid } : undefined, data });
  const fails = (promise, code) =>
    assert.rejects(promise, (e) => e instanceof HttpsError && e.code === code, `ожидалась ${code}`);

  const base = { kind: "lost", title: "Чёрный рюкзак", place: "Парк", date: "2026-12-05", category: "Сумки и рюкзаки" };
  const create = (uid, extra = {}) => call("goFindCreate", uid, { ...base, ...extra });

  return { fake, call, fails, create };
}

test("создание сохраняет объявление и не светит uid автора", async () => {
  const { call, create } = setup();
  const { id } = await create("tg_a", { description: "Синий, с брелоком" });

  const { post, contact } = await call("goFindGet", "tg_b", { id });
  assert.equal(post.title, "Чёрный рюкзак");
  assert.equal(post.city, "Оренбург"); // город из анкеты по умолчанию
  assert.equal(post.authorName, "Аня");
  assert.equal(post.mine, false);
  assert.equal("authorUid" in post, false);
  assert.equal(contact, "anya");
});

test("контакт скрыт, если автор не разрешил или скрыл username", async () => {
  const { call, create } = setup();
  const hidden = await create("tg_a", { showContact: false });
  assert.equal((await call("goFindGet", "tg_b", { id: hidden.id })).contact, "");

  const noUser = await create("tg_b");
  assert.equal((await call("goFindGet", "tg_a", { id: noUser.id })).contact, "");

  const own = await create("tg_a");
  assert.equal((await call("goFindGet", "tg_a", { id: own.id })).contact, "");
});

test("валидация: вид, название, место, дата, фото", async () => {
  const { create, fails } = setup();
  await fails(create("tg_a", { kind: "stolen" }), "invalid-argument");
  await fails(create("tg_a", { title: " " }), "invalid-argument");
  await fails(create("tg_a", { place: "" }), "invalid-argument");
  await fails(create("tg_a", { date: "2027-05-01" }), "invalid-argument");
  await fails(create("tg_a", { date: "2020-01-01" }), "invalid-argument");
  await fails(create("tg_a", { date: "вчера" }), "invalid-argument");
  await fails(create("tg_a", { photoUrl: "https://evil.example/x.jpg" }), "invalid-argument");
  await fails(create(null), "unauthenticated");
});

test("лента: только своя возрастная группа, фильтры и поиск", async () => {
  const { call, create } = setup();
  await create("tg_a", { title: "Ключи от дома", category: "Ключи", kind: "found" });
  await create("tg_b", { title: "Чёрный рюкзак" });
  await create("tg_adult", { title: "Ключи от машины", category: "Ключи" });

  const teen = await call("goFindList", "tg_c", {});
  assert.deepEqual(teen.items.map((i) => i.title).sort(), ["Ключи от дома", "Чёрный рюкзак"]);

  const adult = await call("goFindList", "tg_adult", {});
  assert.deepEqual(adult.items.map((i) => i.title), ["Ключи от машины"]);

  assert.equal((await call("goFindList", "tg_c", { kind: "found" })).items.length, 1);
  assert.equal((await call("goFindList", "tg_c", { category: "Ключи" })).items.length, 1);
  assert.equal((await call("goFindList", "tg_c", { q: "рюкзак" })).items.length, 1);
  assert.equal((await call("goFindList", "tg_c", { q: "нет такого" })).items.length, 0);
});

test("взрослый не видит объявление подростка по id", async () => {
  const { call, create, fails } = setup();
  const { id } = await create("tg_a");
  await fails(call("goFindGet", "tg_adult", { id }), "not-found");
});

test("закрыть может только автор; закрытое пропадает из ленты, но остаётся в «моих»", async () => {
  const { call, create, fails } = setup();
  const { id } = await create("tg_a");

  await fails(call("goFindClose", "tg_b", { id }), "permission-denied");
  await call("goFindClose", "tg_a", { id, reason: "resolved" });

  assert.equal((await call("goFindList", "tg_b", {})).items.length, 0);

  const mine = await call("goFindList", "tg_a", { mine: true });
  assert.equal(mine.items.length, 1);
  assert.equal(mine.items[0].status, "closed");

  await fails(call("goFindGet", "tg_b", { id }), "not-found");
});

test("удаление: только автор", async () => {
  const { call, create, fails } = setup();
  const { id } = await create("tg_a");
  await fails(call("goFindDelete", "tg_b", { id }), "permission-denied");
  await call("goFindDelete", "tg_a", { id });
  assert.equal((await call("goFindList", "tg_a", { mine: true })).items.length, 0);
});

test("лимит открытых объявлений", async () => {
  const { create, fails } = setup();
  for (let i = 0; i < 10; i += 1) await create("tg_a", { title: `Вещь ${i + 1}` });
  await fails(create("tg_a"), "resource-exhausted");
});

test("жалобы: три разных человека скрывают объявление", async () => {
  const { fake, call, create, fails } = setup();
  for (const uid of ["tg_x1", "tg_x2", "tg_x3"]) {
    fake.docs.set(`profiles/${uid}`, { name: uid, age: 16, city: "Оренбург" });
  }
  const { id } = await create("tg_a");

  await fails(call("goFindReport", "tg_a", { id }), "invalid-argument"); // на своё нельзя
  await call("goFindReport", "tg_x1", { id });
  await call("goFindReport", "tg_x1", { id }); // повтор не считается
  await call("goFindReport", "tg_x2", { id });
  assert.equal((await call("goFindList", "tg_b", {})).items.length, 1);

  await call("goFindReport", "tg_x3", { id });
  assert.equal((await call("goFindList", "tg_b", {})).items.length, 0);
});

test("фото: только своя папка findPhotos", () => {
  const clean = makeFindPhotoCleaner(HttpsError);
  const good =
    "https://firebasestorage.googleapis.com/v0/b/p.firebasestorage.app/o/findPhotos%2Ftg_1%2F1-ab.jpg?alt=media&token=t-1";
  assert.equal(clean("", "tg_1"), "");
  assert.equal(clean(good, "tg_1"), good);
  assert.throws(() => clean(good, "tg_2"));
  assert.throws(() => clean(good.replace("findPhotos", "covers"), "tg_1"));
  assert.throws(() => clean("javascript:alert(1)", "tg_1"));
});
