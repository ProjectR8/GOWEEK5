"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createFakeDb, FieldValue, HttpsError } = require("./fakeDb");
const { createPrimeHandlers, primeView, dayKey } = require("../goPrime");
const { DAY_MS, LIMITS, PLANS, FOUNDERS, SPOTLIGHT } = require("../primeConfig");

const T0 = 1_800_000_000_000;

const cleanString = (value, max) => String(value ?? "").trim().slice(0, max);

const isOwnProfileStorageUrl = (value, uid) => {
  try {
    const parsed = new URL(value);

    return parsed.hostname === "firebasestorage.googleapis.com" &&
      decodeURIComponent(parsed.pathname).includes(`/profilePhotos/${uid}/`);
  } catch (_) {
    return false;
  }
};

const bannerUrl = (uid, name = "1.jpg", bucket = "proj.appspot.com") =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(`profilePhotos/${uid}/banners/${name}`)}?alt=media&token=x`;

function setup({ payments = false } = {}) {
  const fake = createFakeDb();
  let t = T0;
  const files = new Map(); // "bucket|path" -> { size, contentType }
  const removed = [];
  const answered = [];

  const handlers = createPrimeHandlers({
    db: fake.db,
    FieldValue,
    HttpsError,
    requireUser: (request) => request.auth.uid,
    cleanString,
    ageGroup: (age) => (Number(age) < 18 ? 0 : 1),
    toPublic: (id, data) => ({ uid: id, name: data.name }),
    isOwnProfileStorageUrl,
    storageApi: {
      getMetadata: async (bucket, path) => {
        const meta = files.get(`${bucket}|${path}`);
        if (!meta) throw new Error("not found");
        return meta;
      },
      remove: async (bucket, path) => {
        removed.push(`${bucket}|${path}`);
        files.delete(`${bucket}|${path}`);
      },
    },
    allowedBuckets: ["proj.appspot.com"],
    telegram: {
      createInvoiceLink: async (body) => `https://t.me/$invoice/${body.payload}`,
      answerPreCheckoutQuery: async (id, ok) => { answered.push({ id, ok }); },
    },
    paymentsEnabled: () => payments,
    now: () => t,
  });

  const addProfile = async (uid, extra = {}) => {
    await fake.db.collection("profiles").doc(uid).set({
      name: uid, age: 16, city: "Тюмень", bio: "", interests: [], isVisible: true, ...extra,
    });
  };

  const call = (fn, uid, data = {}) => handlers[fn]({ auth: { uid }, data });
  const advance = (ms) => { t += ms; };

  return { fake, handlers, addProfile, call, advance, files, removed, answered, now: () => t };
}

const code = async (promise) => {
  try {
    await promise;
    return "ok";
  } catch (e) {
    return e.code || "error";
  }
};

const read = async (fake, path) => {
  const parts = path.split("/");
  let ref = fake.db.collection(parts[0]).doc(parts[1]);
  for (let i = 2; i < parts.length; i += 2) ref = ref.collection(parts[i]).doc(parts[i + 1]);
  const snap = await ref.get();

  return snap.exists ? snap.data() : null;
};

// ---------- primeView ----------

test("primeView: бесплатный профиль без оформления, статус Основателя остаётся навсегда", () => {
  const free = primeView({}, T0);
  assert.equal(free.active, false);
  assert.equal(free.frame, "none");
  assert.equal(free.banner, null);

  const founderExpired = primeView({ founderNo: 7, primeUntil: T0 - 1, prime: { theme: "aurora", bannerType: "preset", bannerPreset: "b-orbit" } }, T0);
  assert.equal(founderExpired.active, false);
  assert.equal(founderExpired.founderNo, 7);
  assert.equal(founderExpired.frame, "founder");
  assert.equal(founderExpired.theme, "default");
  assert.equal(founderExpired.banner, null);
});

test("primeView: платное оформление применяется только при активной подписке", () => {
  const data = { primeUntil: T0 + DAY_MS, prime: { theme: "aurora", decor: "sparks", bannerType: "preset", bannerPreset: "b-orbit" } };
  const view = primeView(data, T0);
  assert.equal(view.active, true);
  assert.equal(view.theme, "aurora");
  assert.equal(view.frame, "prime");
  assert.equal(view.decor, "sparks");
  assert.deepEqual(view.banner, { type: "preset", preset: "b-orbit", url: "" });

  // Подделанные значения не проходят каталог.
  const forged = primeView({ primeUntil: T0 + DAY_MS, prime: { theme: "hack", frame: "founder", decor: "x" } }, T0);
  assert.equal(forged.theme, "default");
  assert.equal(forged.frame, "prime");
  assert.equal(forged.decor, "none");

  // Через сутки подписка закончилась — оформление исчезло.
  assert.equal(primeView(data, T0 + 2 * DAY_MS).theme, "default");
});

// ---------- FOUNDERS ----------

test("FOUNDERS: номера выдаются по порядку, повторный запрос не даёт новый номер", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.addProfile("tg_2");

  const a = await s.call("goClaimFounder", "tg_1");
  const b = await s.call("goClaimFounder", "tg_2");
  const again = await s.call("goClaimFounder", "tg_1");

  assert.equal(a.number, 1);
  assert.equal(a.granted, true);
  assert.equal(b.number, 2);
  assert.equal(again.granted, false);
  assert.equal(again.already, true);
  assert.equal(again.number, 1);

  const counter = await read(s.fake, "founderMeta/counter");
  assert.equal(counter.count, 2);

  // 12 месяцев Prime и номер в анкете.
  const sub = await read(s.fake, "subscriptions/tg_1");
  assert.equal(sub.status, "active");
  assert.equal(sub.source, "founder");
  assert.equal(sub.endsAtMs, T0 + FOUNDERS.freeDays * DAY_MS);

  const profile = await read(s.fake, "profiles/tg_1");
  assert.equal(profile.founderNo, 1);
  assert.equal(profile.primeUntil, sub.endsAtMs);
});

test("FOUNDERS: параллельные запросы дают разные номера без дыр и дублей", async () => {
  const s = setup();
  const uids = Array.from({ length: 8 }, (_, i) => `tg_${100 + i}`);

  for (const uid of uids) await s.addProfile(uid);

  const results = await Promise.all(uids.map((uid) => s.call("goClaimFounder", uid)));
  const numbers = results.map((r) => r.number).sort((x, y) => x - y);

  assert.deepEqual(numbers, Array.from({ length: 8 }, (_, i) => i + 1));
  assert.equal((await read(s.fake, "founderMeta/counter")).count, 8);
});

test("FOUNDERS: лимит 100 нельзя обойти, 101-й не получает статус", async () => {
  const s = setup();
  await s.fake.db.collection("founderMeta").doc("counter").set({ count: FOUNDERS.max - 1 });
  await s.addProfile("tg_a");
  await s.addProfile("tg_b");

  const last = await s.call("goClaimFounder", "tg_a");
  const over = await s.call("goClaimFounder", "tg_b");

  assert.equal(last.number, 100);
  assert.equal(over.granted, false);
  assert.equal(over.reason, "full");
  assert.equal(await read(s.fake, "founders/tg_b"), null);
  assert.equal(await read(s.fake, "subscriptions/tg_b"), null);
});

test("FOUNDERS: без анкеты или со скрытой анкетой статус не выдаётся", async () => {
  const s = setup();
  await s.addProfile("tg_hidden", { isVisible: false });

  assert.equal((await s.call("goClaimFounder", "tg_none")).reason, "not_eligible");
  assert.equal((await s.call("goClaimFounder", "tg_hidden")).reason, "not_eligible");
  assert.equal((await read(s.fake, "founderMeta/counter")), null);
});

test("FOUNDERS: после окончания бесплатного года статус и номер остаются", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.call("goClaimFounder", "tg_1");
  s.advance((FOUNDERS.freeDays + 1) * DAY_MS);

  const state = await s.call("goGetPrimeState", "tg_1");
  assert.equal(state.tier, "free");
  assert.equal(state.subscription.status, "expired");
  assert.equal(state.founder.number, 1);
  assert.equal(state.view.frame, "founder");
  assert.equal(state.view.active, false);
});

// ---------- подписка ----------

test("подписка: продление добавляется к текущему сроку, отмена мгновенно снимает доступ", async () => {
  const s = setup();
  await s.addProfile("tg_1");

  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });
  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });

  const sub = await read(s.fake, "subscriptions/tg_1");
  assert.equal(sub.endsAtMs, T0 + 60 * DAY_MS);
  assert.equal((await s.handlers.getEntitlement("tg_1")).active, true);

  await s.handlers.cancelSubscription("tg_1", "test");
  assert.equal((await s.handlers.getEntitlement("tg_1")).status, "cancelled");
  assert.equal((await s.handlers.getEntitlement("tg_1")).active, false);
  assert.equal((await read(s.fake, "profiles/tg_1")).primeUntil, T0);
});

test("подписка: доступ пропадает по дате, ночная проверка переводит в expired", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 7, source: "admin" });

  s.advance(8 * DAY_MS);

  // До ночной проверки статус уже считается expired.
  const ent = await s.handlers.getEntitlement("tg_1");
  assert.equal(ent.active, false);
  assert.equal(ent.status, "expired");
  assert.equal(await code(s.call("goActivateSpotlight", "tg_1")), "permission-denied");

  const result = await s.handlers.sweepExpired();
  assert.equal(result.expired, 1);
  assert.equal((await read(s.fake, "subscriptions/tg_1")).status, "expired");

  // Второй запуск ничего не меняет.
  assert.equal((await s.handlers.sweepExpired()).expired, 0);

  const logs = [...s.fake.docs.entries()].filter(([p, v]) => p.startsWith("primeLogs/") && v.type === "expired");
  assert.equal(logs.length, 1);
});

test("клиентские данные не дают Prime: без подписки все платные функции закрыты", async () => {
  const s = setup();
  await s.addProfile("tg_1");

  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { theme: "aurora" })), "permission-denied");
  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { bannerType: "preset", bannerPreset: "b-orbit" })), "permission-denied");
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1") })), "permission-denied");
  assert.equal(await code(s.call("goSavePrimeFilters", "tg_1", { interests: ["a"] })), "permission-denied");
  assert.equal(await code(s.call("goGetInsights", "tg_1", { days: 7 })), "permission-denied");
  assert.equal(await code(s.call("goActivateSpotlight", "tg_1")), "permission-denied");
  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { frame: "founder" })), "permission-denied");

  // Стандартное оформление вернуть можно всегда.
  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { theme: "default", frame: "none" })), "ok");
});

// ---------- оформление и баннеры ----------

test("оформление: Prime-пользователь меняет тему, рамку и баннер; рамка Основателя — только Основателю", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });

  const res = await s.call("goSetPrimeStyle", "tg_1", { theme: "twilight", decor: "orbit", bannerType: "preset", bannerPreset: "b-nebula" });
  assert.equal(res.view.theme, "twilight");
  assert.equal(res.view.banner.preset, "b-nebula");

  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { frame: "founder" })), "permission-denied");
  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { bannerType: "preset", bannerPreset: "nope" })), "invalid-argument");
  assert.equal(await code(s.call("goSetPrimeStyle", "tg_1", { theme: "nope" })), "permission-denied");
});

test("баннер: проверка типа и размера, замена удаляет старый файл", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });

  const path = (n) => `proj.appspot.com|profilePhotos/tg_1/banners/${n}`;

  // чужая ссылка и неверный путь
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_2") })), "invalid-argument");
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: "https://evil.example/x.jpg" })), "invalid-argument");
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "x.jpg", "other.appspot.com") })), "invalid-argument");

  // файла нет
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "a.jpg") })), "failed-precondition");

  // неверный тип и слишком большой — файл удаляется
  s.files.set(path("bad.png"), { size: 1000, contentType: "image/png" });
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "bad.png") })), "invalid-argument");
  assert.ok(s.removed.includes(path("bad.png")));

  s.files.set(path("big.jpg"), { size: 5 * 1024 * 1024, contentType: "image/jpeg" });
  assert.equal(await code(s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "big.jpg") })), "invalid-argument");

  // успешная установка и замена
  s.files.set(path("one.jpg"), { size: 200_000, contentType: "image/jpeg" });
  s.files.set(path("two.jpg"), { size: 210_000, contentType: "image/jpeg" });

  const first = await s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "one.jpg") });
  assert.equal(first.view.banner.type, "custom");

  await s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "two.jpg") });
  assert.ok(s.removed.includes(path("one.jpg")), "старый баннер удалён");
  assert.ok(!s.removed.includes(path("two.jpg")));

  // возврат к стандартному оформлению удаляет и текущий файл
  await s.call("goSetPrimeStyle", "tg_1", { bannerType: "none" });
  assert.ok(s.removed.includes(path("two.jpg")));
  assert.equal(primeView(await read(s.fake, "profiles/tg_1"), s.now()).banner, null);
});

test("баннер: после окончания подписки не показывается", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 1, source: "admin" });
  s.files.set("proj.appspot.com|profilePhotos/tg_1/banners/one.jpg", { size: 1000, contentType: "image/jpeg" });
  await s.call("goSetBanner", "tg_1", { url: bannerUrl("tg_1", "one.jpg") });

  assert.ok(primeView(await read(s.fake, "profiles/tg_1"), s.now()).banner);

  s.advance(2 * DAY_MS);

  assert.equal(primeView(await read(s.fake, "profiles/tg_1"), s.now()).banner, null);
});

// ---------- фильтры ----------

test("фильтры: сохраняются у Prime и очищаются от лишнего", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });

  const res = await s.call("goSavePrimeFilters", "tg_1", {
    interests: ["Игры", "Игры", "Музыка", 5, ""],
    mode: "all",
    minMatch: 500,
    walking: true,
  });

  assert.deepEqual(res.filters.interests, ["Игры", "Музыка"]);
  assert.equal(res.filters.mode, "all");
  assert.equal(res.filters.minMatch, 100);
  assert.equal(res.filters.walking, true);

  const state = await s.call("goGetPrimeState", "tg_1");
  assert.equal(state.filters.mode, "all");

  // после окончания подписки сохранённые фильтры не отдаются
  s.advance(31 * DAY_MS);
  assert.equal((await s.call("goGetPrimeState", "tg_1")).filters, null);
});

// ---------- Spotlight ----------

test("Spotlight: 1 в неделю, повторная активация и чужой доступ запрещены", async () => {
  const s = setup();
  await s.addProfile("tg_1");
  await s.addProfile("tg_free");
  await s.handlers.grantSubscription({ uid: "tg_1", days: 60, source: "admin" });

  const first = await s.call("goActivateSpotlight", "tg_1");
  assert.equal(first.untilMs, T0 + SPOTLIGHT.durationMinutes * 60 * 1000);
  assert.equal(primeView(await read(s.fake, "profiles/tg_1"), s.now()).spotlight, true);

  assert.equal(await code(s.call("goActivateSpotlight", "tg_1")), "already-exists");

  s.advance(SPOTLIGHT.durationMinutes * 60 * 1000 + 1000);
  assert.equal(primeView(await read(s.fake, "profiles/tg_1"), s.now()).spotlight, false);
  assert.equal(await code(s.call("goActivateSpotlight", "tg_1")), "resource-exhausted");

  const state = await s.call("goGetPrimeState", "tg_1");
  assert.equal(state.usage.spotlight.used, 1);
  assert.ok(state.usage.spotlight.nextAvailableAt > s.now());

  s.advance(7 * DAY_MS);
  assert.equal(await code(s.call("goActivateSpotlight", "tg_1")), "ok");

  assert.equal(await code(s.call("goActivateSpotlight", "tg_free")), "permission-denied");
});

// ---------- лимиты ----------

test("лимит фото: 5 для FREE, 10 для PRIME", async () => {
  const s = setup();
  await s.addProfile("tg_1");

  for (let i = 0; i < LIMITS.free.photos; i += 1) {
    await s.fake.db.collection("profiles").doc("tg_1").collection("posts").doc(`p${i}`).set({ photoUrl: "x" });
  }

  assert.equal(await code(s.handlers.assertPhotoSlot("tg_1")), "resource-exhausted");

  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });
  assert.equal(await code(s.handlers.assertPhotoSlot("tg_1")), "ok");

  for (let i = LIMITS.free.photos; i < LIMITS.prime.photos; i += 1) {
    await s.fake.db.collection("profiles").doc("tg_1").collection("posts").doc(`p${i}`).set({ photoUrl: "x" });
  }

  assert.equal(await code(s.handlers.assertPhotoSlot("tg_1")), "resource-exhausted");
});

test("сохранённые анкеты: лимит 20 для FREE, список доступен, удаление освобождает место", async () => {
  const s = setup();
  await s.addProfile("tg_me");

  for (let i = 0; i < LIMITS.free.savedProfiles + 1; i += 1) await s.addProfile(`tg_${i}`);

  for (let i = 0; i < LIMITS.free.savedProfiles; i += 1) {
    assert.equal((await s.call("goToggleSaved", "tg_me", { targetUid: `tg_${i}` })).saved, true);
  }

  const over = await code(s.call("goToggleSaved", "tg_me", { targetUid: `tg_${LIMITS.free.savedProfiles}` }));
  assert.equal(over, "resource-exhausted");

  const list = await s.call("goGetSaved", "tg_me");
  assert.equal(list.people.length, LIMITS.free.savedProfiles);
  assert.equal(list.limit, 20);

  assert.equal((await s.call("goToggleSaved", "tg_me", { targetUid: "tg_0" })).saved, false);
  assert.equal((await s.call("goToggleSaved", "tg_me", { targetUid: `tg_${LIMITS.free.savedProfiles}` })).saved, true);
});

test("сохранённые анкеты: чужая возрастная группа и скрытые анкеты недоступны", async () => {
  const s = setup();
  await s.addProfile("tg_me", { age: 15 });
  await s.addProfile("tg_adult", { age: 30 });
  await s.addProfile("tg_hidden", { isVisible: false });

  assert.equal(await code(s.call("goToggleSaved", "tg_me", { targetUid: "tg_adult" })), "not-found");
  assert.equal(await code(s.call("goToggleSaved", "tg_me", { targetUid: "tg_hidden" })), "not-found");
  assert.equal(await code(s.call("goToggleSaved", "tg_me", { targetUid: "tg_me" })), "invalid-argument");
});

// ---------- статистика ----------

test("статистика: просмотры и переходы считаются один раз в сутки на зрителя, личности не отдаются", async () => {
  const s = setup();
  await s.addProfile("tg_owner");
  await s.addProfile("tg_v1");
  await s.addProfile("tg_v2");
  await s.addProfile("tg_adult", { age: 30 });
  await s.handlers.grantSubscription({ uid: "tg_owner", days: 40, source: "admin" });

  await s.call("goTrackImpressions", "tg_v1", { uids: ["tg_owner", "tg_owner", "tg_v1", "tg_adult"] });
  await s.call("goTrackImpressions", "tg_v1", { uids: ["tg_owner"] }); // повтор в тот же день
  await s.call("goTrackImpressions", "tg_v2", { uids: ["tg_owner"] });
  await s.handlers.trackOpen("tg_v1", "tg_owner");
  await s.handlers.trackOpen("tg_v1", "tg_owner");
  await s.handlers.trackOpen("tg_owner", "tg_owner"); // себя не считаем

  // «Завтра» тот же зритель считается снова.
  s.advance(DAY_MS);
  await s.call("goTrackImpressions", "tg_v1", { uids: ["tg_owner"] });

  const week = await s.call("goGetInsights", "tg_owner", { days: 7 });
  assert.equal(week.series.length, 7);
  assert.equal(week.totals.impressions, 3);
  assert.equal(week.totals.opens, 1);
  assert.equal(week.series.at(-1).impressions, 1);
  assert.ok(!JSON.stringify(week).includes("tg_v1"), "ни один uid зрителя не попадает в ответ");

  // взрослая анкета не получила просмотров от подростка
  assert.equal(await read(s.fake, `profileStats/tg_adult/days/${dayKey(T0)}`), null);
});

test("статистика: симпатии и совпадения из транзакции свайпа попадают в графики", async () => {
  const s = setup();
  await s.addProfile("tg_owner");
  await s.handlers.grantSubscription({ uid: "tg_owner", days: 40, source: "admin" });

  await s.fake.db.runTransaction(async (tx) => {
    s.handlers.trackLikeInTx(tx, "tg_owner", { like: true, match: true });
  });
  await s.fake.db.runTransaction(async (tx) => {
    s.handlers.trackLikeInTx(tx, "tg_owner", { like: true });
  });

  const res = await s.call("goGetInsights", "tg_owner", { days: 30 });
  assert.equal(res.totals.likes, 2);
  assert.equal(res.totals.matches, 1);
  assert.equal(res.series.length, 30);
});

// ---------- голосования ----------

test("голосования: только Основатели, один голос, результаты после голосования", async () => {
  const s = setup();
  await s.addProfile("tg_f");
  await s.addProfile("tg_plain");
  await s.call("goClaimFounder", "tg_f");

  await s.fake.db.collection("polls").doc("p1").set({
    title: "Что делаем дальше?",
    status: "open",
    options: [{ id: "a", text: "Клубы" }, { id: "b", text: "Карта" }],
  });

  assert.deepEqual(await s.call("goGetPolls", "tg_plain"), { founder: false, polls: [] });
  assert.equal(await code(s.call("goVotePoll", "tg_plain", { pollId: "p1", optionId: "a" })), "permission-denied");

  const before = await s.call("goGetPolls", "tg_f");
  assert.equal(before.polls[0].options[0].votes, null);

  assert.equal(await code(s.call("goVotePoll", "tg_f", { pollId: "p1", optionId: "zzz" })), "invalid-argument");
  assert.equal(await code(s.call("goVotePoll", "tg_f", { pollId: "p1", optionId: "a" })), "ok");
  assert.equal(await code(s.call("goVotePoll", "tg_f", { pollId: "p1", optionId: "b" })), "already-exists");

  const after = await s.call("goGetPolls", "tg_f");
  assert.equal(after.polls[0].voted, "a");
  assert.equal(after.polls[0].options[0].votes, 1);
  assert.equal(after.polls[0].options[1].votes, 0);
});

// ---------- оплата ----------

test("оплата: пока не подключена — счёт не создаётся и статус не выдаётся", async () => {
  const s = setup({ payments: false });
  await s.addProfile("tg_1");

  assert.equal(await code(s.call("goCreatePrimeInvoice", "tg_1", { plan: "month" })), "failed-precondition");
  assert.equal(await read(s.fake, "subscriptions/tg_1"), null);

  const state = await s.call("goGetPrimeState", "tg_1");
  assert.equal(state.paymentsEnabled, false);
  assert.equal(state.tier, "free");
});

test("оплата: счёт создаётся только для известного тарифа", async () => {
  const s = setup({ payments: true });
  await s.addProfile("tg_1");

  assert.equal(await code(s.call("goCreatePrimeInvoice", "tg_1", { plan: "forever" })), "invalid-argument");
  const res = await s.call("goCreatePrimeInvoice", "tg_1", { plan: "quarter" });
  assert.equal(res.link, "https://t.me/$invoice/prime:quarter:tg_1");
});

const successful = (overrides = {}) => ({
  message: {
    from: { id: 1 },
    successful_payment: {
      currency: "XTR",
      total_amount: PLANS.month.stars,
      invoice_payload: "prime:month:tg_1",
      telegram_payment_charge_id: "charge-1",
      ...overrides,
    },
  },
});

test("оплата: successful_payment выдаёт подписку один раз, повтор события игнорируется", async () => {
  const s = setup({ payments: true });
  await s.addProfile("tg_1");

  const first = await s.handlers.handleTelegramUpdate(successful());
  const second = await s.handlers.handleTelegramUpdate(successful());

  assert.equal(first.applied, true);
  assert.equal(second.duplicate, true);

  const sub = await read(s.fake, "subscriptions/tg_1");
  assert.equal(sub.endsAtMs, T0 + PLANS.month.days * DAY_MS);
  assert.equal(sub.source, "telegram_stars");
  assert.equal((await read(s.fake, "payments/charge-1")).status, "applied");

  // Параллельная доставка одного и того же события тоже не удваивает срок.
  await Promise.all([
    s.handlers.handleTelegramUpdate(successful({ telegram_payment_charge_id: "charge-2" })),
    s.handlers.handleTelegramUpdate(successful({ telegram_payment_charge_id: "charge-2" })),
    s.handlers.handleTelegramUpdate(successful({ telegram_payment_charge_id: "charge-2" })),
  ]);

  assert.equal(
    (await read(s.fake, "subscriptions/tg_1")).endsAtMs,
    T0 + 2 * PLANS.month.days * DAY_MS
  );
});

test("оплата: неверная сумма, валюта или плательщик не дают подписку", async () => {
  const s = setup({ payments: true });
  await s.addProfile("tg_1");

  await s.handlers.handleTelegramUpdate(successful({ total_amount: 1, telegram_payment_charge_id: "c-a" }));
  await s.handlers.handleTelegramUpdate(successful({ currency: "USD", telegram_payment_charge_id: "c-b" }));
  await s.handlers.handleTelegramUpdate({
    message: { from: { id: 999 }, successful_payment: { currency: "XTR", total_amount: PLANS.month.stars, invoice_payload: "prime:month:tg_1", telegram_payment_charge_id: "c-c" } },
  });
  await s.handlers.handleTelegramUpdate(successful({ invoice_payload: "prime:forever:tg_1", telegram_payment_charge_id: "c-d" }));

  assert.equal(await read(s.fake, "subscriptions/tg_1"), null);
  assert.equal((await read(s.fake, "payments/c-a")).status, "rejected");
});

test("оплата: pre_checkout проверяет сумму и плательщика, подписку не выдаёт", async () => {
  const s = setup({ payments: true });
  await s.addProfile("tg_1");

  const ok = await s.handlers.handleTelegramUpdate({
    pre_checkout_query: { id: "q1", from: { id: 1 }, currency: "XTR", total_amount: PLANS.month.stars, invoice_payload: "prime:month:tg_1" },
  });
  const bad = await s.handlers.handleTelegramUpdate({
    pre_checkout_query: { id: "q2", from: { id: 2 }, currency: "XTR", total_amount: PLANS.month.stars, invoice_payload: "prime:month:tg_1" },
  });

  assert.equal(ok.ok, true);
  assert.equal(bad.ok, false);
  assert.deepEqual(s.answered, [{ id: "q1", ok: true }, { id: "q2", ok: false }]);
  assert.equal(await read(s.fake, "subscriptions/tg_1"), null);
});

// ---------- состояние ----------

test("состояние: FREE и PRIME видят свои лимиты и счётчики", async () => {
  const s = setup();
  await s.addProfile("tg_1");

  const free = await s.call("goGetPrimeState", "tg_1");
  assert.equal(free.tier, "free");
  assert.equal(free.limits.photos, 5);
  assert.equal(free.limits.customBanner, false);
  assert.equal(free.founder.spotsLeft, 100);
  assert.equal(free.founder.claimable, true);

  await s.handlers.grantSubscription({ uid: "tg_1", days: 30, source: "admin" });
  const prime = await s.call("goGetPrimeState", "tg_1");
  assert.equal(prime.tier, "prime");
  assert.equal(prime.limits.photos, 10);
  assert.equal(prime.limits.spotlightPerWeek, 1);
  assert.equal(prime.subscription.daysLeft, 30);
});
