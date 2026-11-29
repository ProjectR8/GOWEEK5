"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPushHandlers, chatIdOf } = require("../goPush");
const { createFakeDb, HttpsError } = require("./fakeDb");

function setup({ status = 200, token = "T0KEN" } = {}) {
  const fake = createFakeDb();
  const sent = [];
  const h = createPushHandlers({
    db: fake.db, HttpsError,
    requireUser: (r) => r.auth.uid,
    getToken: () => token,
    appUrl: "https://example.test/app/",
    fetchImpl: async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return { ok: status < 300, status }; },
  });
  return { fake, h, sent };
}

const note = (extra = {}) => ({ recipientUid: "tg_123", title: "Новый штамп", text: "Ты был на встрече", read: false, ...extra });

test("chatIdOf принимает только tg_<число>", () => {
  assert.equal(chatIdOf("tg_42"), "42");
  assert.equal(chatIdOf("tg_abc"), null);
  assert.equal(chatIdOf("u_42"), null);
  assert.equal(chatIdOf(undefined), null);
});

test("пуш уходит в нужный чат с кнопкой открытия приложения", async () => {
  const { h, sent } = setup();
  assert.equal(await h.handleNotification(note()), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://api.telegram.org/botT0KEN/sendMessage");
  assert.equal(sent[0].body.chat_id, "123");
  assert.equal(sent[0].body.text, "Новый штамп\nТы был на встрече");
  assert.equal(sent[0].body.reply_markup.inline_keyboard[0][0].web_app.url, "https://example.test/app/");
});

test("пуш не уходит: выключен пользователем, прочитано, нет токена, чужой формат uid", async () => {
  const a = setup();
  a.fake.docs.set("profiles/tg_123", { name: "A", pushEnabled: false });
  assert.equal(await a.h.handleNotification(note()), false);

  const b = setup();
  assert.equal(await b.h.handleNotification(note({ read: true })), false);
  assert.equal(await b.h.handleNotification(note({ recipientUid: "x" })), false);
  assert.equal(await b.h.handleNotification(note({ title: "", text: "" })), false);
  assert.equal(await b.h.handleNotification(undefined), false);
  assert.equal(b.sent.length, 0);

  const c = setup({ token: "" });
  assert.equal(await c.h.handleNotification(note()), false);
  assert.equal(c.sent.length, 0);
});

test("ответ Telegram 403 не бросает ошибку", async () => {
  const { h } = setup({ status: 403 });
  assert.equal(await h.handleNotification(note()), false);
});

test("goSetPush переключает флаг и требует анкету", async () => {
  const { fake, h } = setup();
  await assert.rejects(h.goSetPush({ auth: { uid: "tg_1" }, data: { enabled: false } }), (e) => e.code === "failed-precondition");
  fake.docs.set("profiles/tg_1", { name: "A" });
  await h.goSetPush({ auth: { uid: "tg_1" }, data: { enabled: false } });
  assert.equal(fake.docs.get("profiles/tg_1").pushEnabled, false);
  await h.goSetPush({ auth: { uid: "tg_1" }, data: { enabled: true } });
  assert.equal(fake.docs.get("profiles/tg_1").pushEnabled, true);
});
