"use strict";

// Запуск: cd functions && node --test test/
// Тесты гоняют РЕАЛЬНЫЕ обработчики из goEvents.js на in-memory реализации Firestore
// с оптимистичными транзакциями (конфликт чтения => повтор), как в настоящем Firestore.
// Это проверка логики, а не замена проверки на реальной базе.

const test = require("node:test");
const assert = require("node:assert/strict");
const { createEventHandlers } = require("../goEvents");

const { Ts, FieldValue, createFakeDb, HttpsError } = require("./fakeDb");

// ---------- окружение ----------

function setup() {
  const fake = createFakeDb();
  const handlers = createEventHandlers({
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
    now: fake.now,
  });

  const as = (uid, data) => ({ auth: uid ? { uid } : undefined, data });

  const profiles = {
    tg_org: { name: "Организатор", age: 16, photoUrl: "https://x/org.jpg" },
    tg_b: { name: "Боб", age: 15 },
    tg_c: { name: "Кира", age: 17 },
    tg_d: { name: "Дима", age: 16 },
    tg_e: { name: "Чужой", age: 16 },
    tg_adult: { name: "Взрослый", age: 35 },
  };
  for (const [uid, p] of Object.entries(profiles)) {
    fake.docs.set(`profiles/${uid}`, { ...p, isVisible: true });
  }

  const call = async (fn, uid, data) => handlers[fn](as(uid, data));
  const fails = async (promise, code) =>
    assert.rejects(promise, (e) => e instanceof HttpsError && e.code === code, `ожидалась ошибка ${code}`);

  const createEvent = async (capacity = 10) =>
    (await call("goCreateEvent", "tg_org", {
      title: "Настолки", description: "Играем", category: "Игры",
      date: "2099-01-01", time: "18:00", place: "Парк", capacity,
    })).eventId;

  const ev = (id) => fake.docs.get(`events/${id}`);
  const parts = (id) =>
    [...fake.docs.keys()].filter((p) => p.startsWith(`events/${id}/participants/`)).map((p) => p.split("/").pop()).sort();
  const sendMsg = async (uid, id, text, clientId) => {
    fake.tick(1000);
    return call("goSendEventMessage", uid, { eventId: id, text, clientId });
  };

  return { fake, handlers, call, fails, createEvent, ev, parts, sendMsg };
}

// ---------- сценарии ----------

test("создание события: группа существует, организатор — первый участник", async () => {
  const { createEvent, ev, parts, call } = setup();
  const id = await createEvent();
  assert.equal(ev(id).participantCount, 1);
  assert.deepEqual(ev(id).participantUids, ["tg_org"]);
  assert.equal(ev(id).msgSeq, 0);
  assert.deepEqual(parts(id), ["tg_org"]);

  const group = await call("goGetEventGroup", "tg_org", { eventId: id });
  assert.equal(group.role, "organizer");
  assert.equal(group.members.length, 1);
  assert.equal(group.members[0].role, "organizer");
  assert.deepEqual(group.messages, []);
});

test("вступление: два пользователя, повторное нажатие не создаёт дубликат", async () => {
  const { createEvent, ev, parts, call } = setup();
  const id = await createEvent();

  const first = await call("goJoinEvent", "tg_b", { eventId: id });
  assert.equal(first.joined, true);
  assert.equal(first.participantCount, 2);

  const again = await call("goJoinEvent", "tg_b", { eventId: id });
  assert.equal(again.joined, false);
  assert.equal(again.participantCount, 2);

  await call("goJoinEvent", "tg_c", { eventId: id });
  assert.equal(ev(id).participantCount, 3);
  assert.deepEqual(parts(id), ["tg_b", "tg_c", "tg_org"]);
  assert.deepEqual(ev(id).participantUids.sort(), ["tg_b", "tg_c", "tg_org"]);
});

test("вместимость: параллельные вступления не обходят лимит", async () => {
  const { createEvent, ev, call } = setup();
  const id = await createEvent(3); // организатор + 2 места

  const results = await Promise.allSettled(
    ["tg_b", "tg_c", "tg_d", "tg_e"].map((uid) => call("goJoinEvent", uid, { eventId: id }))
  );

  const ok = results.filter((r) => r.status === "fulfilled");
  const full = results.filter((r) => r.status === "rejected" && r.reason.code === "failed-precondition");
  assert.equal(ok.length, 2, "ровно 2 успешных вступления");
  assert.equal(full.length, 2, "остальные получили «мест нет»");
  assert.equal(ev(id).participantCount, 3);
  assert.equal(ev(id).participantUids.length, 3);
});

test("одновременные дубли одного пользователя дают одно участие", async () => {
  const { createEvent, ev, parts, call } = setup();
  const id = await createEvent();
  await Promise.all(Array.from({ length: 5 }, () => call("goJoinEvent", "tg_b", { eventId: id })));
  assert.equal(ev(id).participantCount, 2);
  assert.deepEqual(parts(id), ["tg_b", "tg_org"]);
});

test("вступление требует анкету и ту же возрастную группу", async () => {
  const { createEvent, call, fails, fake } = setup();
  const id = await createEvent();
  await fails(call("goJoinEvent", "tg_adult", { eventId: id }), "permission-denied");
  await fails(call("goJoinEvent", "tg_noprofile", { eventId: id }), "failed-precondition");
  await fails(call("goJoinEvent", null, { eventId: id }), "unauthenticated");
  await fails(call("goJoinEvent", "tg_b", { eventId: "no/such" }), "invalid-argument");
  await fails(call("goJoinEvent", "tg_b", { eventId: "missing" }), "not-found");
  assert.ok(fake.docs.size > 0);
});

test("чат: обмен сообщениями, роль считается на сервере, свои/чужие", async () => {
  const { createEvent, call, sendMsg } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });

  const m1 = await sendMsg("tg_b", id, "  Привет всем!  ", "client-b-0001");
  assert.equal(m1.message.text, "Привет всем!");
  assert.equal(m1.message.seq, 1);
  assert.equal(m1.message.role, "member");
  assert.equal(m1.message.name, "Боб");

  const m2 = await sendMsg("tg_org", id, "Добро пожаловать", "client-o-0001");
  assert.equal(m2.message.role, "organizer");
  assert.equal(m2.message.seq, 2);

  // Клиент не может подделать роль: любые лишние поля игнорируются.
  const spoof = await call("goSendEventMessage", "tg_b", {
    eventId: id, text: "я админ", clientId: "client-b-0002", role: "organizer", uid: "tg_org", name: "Admin",
  }).catch(() => null);
  if (spoof) {
    assert.equal(spoof.message.role, "member");
    assert.equal(spoof.message.uid, "tg_b");
    assert.equal(spoof.message.name, "Боб");
  }
});

test("повторная отправка (retry) не создаёт дубликат сообщения", async () => {
  const { createEvent, call, sendMsg, ev } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });

  const a = await sendMsg("tg_b", id, "один раз", "client-dup-0001");
  const b = await sendMsg("tg_b", id, "один раз", "client-dup-0001");
  assert.equal(a.message.seq, b.message.seq);
  assert.equal(ev(id).msgSeq, 1);

  const group = await call("goGetEventGroup", "tg_b", { eventId: id });
  assert.equal(group.messages.length, 1);
});

test("антиспам и валидация текста", async () => {
  const { createEvent, call, fails, fake } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });

  fake.tick(1000);
  await call("goSendEventMessage", "tg_b", { eventId: id, text: "раз", clientId: "client-spam-001" });
  await fails(call("goSendEventMessage", "tg_b", { eventId: id, text: "два", clientId: "client-spam-002" }), "resource-exhausted");

  fake.tick(1000);
  await fails(call("goSendEventMessage", "tg_b", { eventId: id, text: "   ", clientId: "client-spam-003" }), "invalid-argument");
  await fails(call("goSendEventMessage", "tg_b", { eventId: id, text: "x".repeat(501), clientId: "client-spam-004" }), "invalid-argument");
  await fails(call("goSendEventMessage", "tg_b", { eventId: id, text: "ok", clientId: "bad id" }), "invalid-argument");
});

test("постраничная история: нет загрузки всего чата, новые сообщения по курсору", async () => {
  const { createEvent, call, sendMsg } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });

  for (let i = 1; i <= 70; i += 1) {
    await sendMsg(i % 2 ? "tg_b" : "tg_org", id, `сообщение ${i}`, `client-p-${String(i).padStart(4, "0")}`);
  }

  const first = await call("goGetEventGroup", "tg_b", { eventId: id, limit: 30 });
  assert.equal(first.messages.length, 30);
  assert.equal(first.messages[0].seq, 41);
  assert.equal(first.messages[29].seq, 70);
  assert.equal(first.hasMore, true);
  assert.equal(first.latestSeq, 70);

  const older = await call("goGetEventMessages", "tg_b", { eventId: id, beforeSeq: 41, limit: 30 });
  assert.equal(older.messages.length, 30);
  assert.equal(older.messages[0].seq, 11);
  assert.equal(older.messages[29].seq, 40);
  assert.equal(older.hasMore, true);

  const oldest = await call("goGetEventMessages", "tg_b", { eventId: id, beforeSeq: 11, limit: 30 });
  assert.equal(oldest.messages.length, 10);
  assert.equal(oldest.hasMore, false);

  const none = await call("goGetEventMessages", "tg_b", { eventId: id, afterSeq: 70 });
  assert.deepEqual(none.messages, []);

  await sendMsg("tg_org", id, "новое", "client-p-9999");
  const fresh = await call("goGetEventMessages", "tg_b", { eventId: id, afterSeq: 70 });
  assert.equal(fresh.messages.length, 1);
  assert.equal(fresh.messages[0].text, "новое");
  assert.equal(fresh.messages[0].role, "organizer");
});

test("неучастник не может читать группу, участников и писать", async () => {
  const { createEvent, call, fails, sendMsg } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  await sendMsg("tg_b", id, "секрет", "client-secret-01");

  await fails(call("goGetEventGroup", "tg_e", { eventId: id }), "permission-denied");
  await fails(call("goGetEventMembers", "tg_e", { eventId: id }), "permission-denied");
  await fails(call("goGetEventMessages", "tg_e", { eventId: id, afterSeq: 0 }), "permission-denied");
  await fails(call("goGetEventMessages", "tg_e", { eventId: id, beforeSeq: 999 }), "permission-denied");
  await fails(call("goSendEventMessage", "tg_e", { eventId: id, text: "я вне группы", clientId: "client-out-0001" }), "permission-denied");
});

test("выход: счётчик -1 ровно один раз, доступ к группе отозван, повтор безопасен", async () => {
  const { createEvent, call, fails, ev, parts, sendMsg } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  await call("goJoinEvent", "tg_c", { eventId: id });
  assert.equal(ev(id).participantCount, 3);

  const left = await call("goLeaveEvent", "tg_b", { eventId: id });
  assert.equal(left.left, true);
  assert.equal(left.participantCount, 2);
  assert.equal(ev(id).participantCount, 2);
  assert.deepEqual(parts(id), ["tg_c", "tg_org"]);

  const again = await call("goLeaveEvent", "tg_b", { eventId: id });
  assert.equal(again.left, false);
  assert.equal(ev(id).participantCount, 2, "повторный выход не уменьшает счётчик");

  // Параллельные выходы одного и того же пользователя тоже не уводят счётчик ниже.
  await Promise.all([call("goLeaveEvent", "tg_c", { eventId: id }), call("goLeaveEvent", "tg_c", { eventId: id })]);
  assert.equal(ev(id).participantCount, 1);

  await fails(call("goGetEventGroup", "tg_b", { eventId: id }), "permission-denied");
  await fails(call("goSendEventMessage", "tg_b", { eventId: id, text: "после выхода", clientId: "client-left-001" }), "permission-denied");

  // Можно вступить снова — без дубликатов.
  await call("goJoinEvent", "tg_b", { eventId: id });
  assert.equal(ev(id).participantCount, 2);
  await sendMsg("tg_b", id, "я вернулся", "client-back-0001");
});

test("организатор не может покинуть своё событие", async () => {
  const { createEvent, call, fails, ev } = setup();
  const id = await createEvent();
  await fails(call("goLeaveEvent", "tg_org", { eventId: id }), "failed-precondition");
  assert.equal(ev(id).participantCount, 1);
  assert.equal(ev(id).status, "published");
});

test("чужой пользователь (даже участник) не может удалить событие", async () => {
  const { createEvent, call, fails, ev } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  await fails(call("goDeleteEvent", "tg_b", { eventId: id }), "permission-denied");
  await fails(call("goDeleteEvent", "tg_e", { eventId: id }), "permission-denied");
  assert.equal(ev(id).status, "published");
});

test("удаление организатором: статус, уведомления, чат и участники вычищены, доступ закрыт", async () => {
  const { createEvent, call, fails, fake, ev, parts, sendMsg } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  await call("goJoinEvent", "tg_c", { eventId: id });
  await sendMsg("tg_b", id, "привет", "client-del-0001");
  await sendMsg("tg_org", id, "привет", "client-del-0002");

  const before = [...fake.docs.keys()].filter((p) => p.startsWith(`events/${id}/`));
  assert.ok(before.length > 0);

  await call("goDeleteEvent", "tg_org", { eventId: id });

  assert.equal(ev(id).status, "deleted");
  assert.equal(ev(id).participantCount, 0);
  assert.deepEqual(ev(id).participantUids, []);
  assert.ok(ev(id).cleanedAt, "метка завершённой очистки");

  const leftovers = [...fake.docs.keys()].filter((p) => p.startsWith(`events/${id}/`));
  assert.deepEqual(leftovers, [], "не осталось ни участников, ни сообщений, ни dedupe-записей");
  assert.deepEqual(parts(id), []);

  const notified = [...fake.docs.entries()]
    .filter(([p, d]) => p.startsWith("notifications/") && d.type === "event_cancelled")
    .map(([, d]) => d.recipientUid).sort();
  assert.deepEqual(notified, ["tg_b", "tg_c"], "уведомлены участники, но не организатор");

  // Никто (включая бывших участников и организатора) больше не получает доступ к группе.
  for (const uid of ["tg_b", "tg_c", "tg_org", "tg_e"]) {
    await fails(call("goGetEventGroup", uid, { eventId: id }), "not-found");
    await fails(call("goGetEventMessages", uid, { eventId: id, afterSeq: 0 }), "not-found");
    await fails(call("goSendEventMessage", uid, { eventId: id, text: "x", clientId: "client-late-0001" }), "not-found");
  }
  await fails(call("goJoinEvent", "tg_d", { eventId: id }), "not-found");

  // Повторное удаление идемпотентно и не шлёт уведомления второй раз.
  await call("goDeleteEvent", "tg_org", { eventId: id });
  const notifiedAgain = [...fake.docs.values()].filter((d) => d.type === "event_cancelled").length;
  assert.equal(notifiedAgain, 2);
});

test("старые события без participantUids: ленивая миграция при вступлении и выходе", async () => {
  const { fake, call, ev, parts } = setup();
  // Событие в старом формате: только participantCount и подколлекция participants.
  fake.docs.set("events/legacy", {
    title: "Старое", description: "d", category: "Игры", date: "2099-01-01", time: "10:00",
    place: "p", capacity: 5, createdBy: "tg_org", participantCount: 7 /* рассинхрон */, status: "published",
  });
  fake.docs.set("events/legacy/participants/tg_org", { joinedAt: { toMillis: () => 1 } });
  fake.docs.set("events/legacy/participants/tg_c", { joinedAt: { toMillis: () => 2 } });

  const rows = await new Promise((r) => r(null));
  assert.equal(rows, null);

  const j = await call("goJoinEvent", "tg_b", { eventId: "legacy" });
  assert.equal(j.participantCount, 3, "счётчик пересчитан по факту, а не слепо +1");
  assert.deepEqual(ev("legacy").participantUids.sort(), ["tg_b", "tg_c", "tg_org"]);
  assert.deepEqual(parts("legacy"), ["tg_b", "tg_c", "tg_org"]);

  const l = await call("goLeaveEvent", "tg_b", { eventId: "legacy" });
  assert.equal(l.participantCount, 2);
});

test("eventRows: список событий без N+1 и корректный joined для обоих форматов", async () => {
  const { fake, handlers, call, createEvent } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  fake.docs.set("events/legacy", { title: "L", createdBy: "tg_org", capacity: 5, participantCount: 1, status: "published" });
  fake.docs.set("events/legacy/participants/tg_b", { joinedAt: { toMillis: () => 1 } });

  const snap = await fake.db.collection("events").where("status", "==", "published").get();
  const forB = await handlers.eventRows(snap.docs, "tg_b");
  const forC = await handlers.eventRows(snap.docs, "tg_c");

  assert.equal(forB.find((e) => e.id === id).joined, true);
  assert.equal(forB.find((e) => e.id === "legacy").joined, true);
  assert.equal(forC.find((e) => e.id === id).joined, false);
  assert.equal(forC.find((e) => e.id === "legacy").joined, false);
});

test("участники: организатор первый, роль только с сервера", async () => {
  const { createEvent, call } = setup();
  const id = await createEvent();
  await call("goJoinEvent", "tg_b", { eventId: id });
  await call("goJoinEvent", "tg_c", { eventId: id });

  const res = await call("goGetEventMembers", "tg_c", { eventId: id });
  assert.deepEqual(res.members.map((m) => [m.uid, m.role]), [
    ["tg_org", "organizer"], ["tg_b", "member"], ["tg_c", "member"],
  ]);
  assert.equal(res.role, "member");
  assert.equal(res.members[0].name, "Организатор");
  assert.ok(!("age" in res.members[0]) && !("username" in res.members[0]), "лишние личные данные не отдаются");
});

// ---------- GO-СБОР / GO-ДРОП / отметка пришедших ----------

const baseEvent = (extra = {}) => ({
  title: "Дроп", description: "Ограниченные места", category: "Спорт",
  date: "1970-01-01", time: "18:00", place: "Набережная", capacity: 3, ...extra,
});

test("тип события: по умолчанию meetup, неизвестный тип отклоняется", async () => {
  const { call, fails, ev, fake } = setup();
  const created = await call("goCreateEvent", "tg_org", baseEvent());
  assert.equal(ev(created.eventId).kind, "meetup");

  const gather = await call("goCreateEvent", "tg_org", baseEvent({ kind: "gather" }));
  assert.equal(ev(gather.eventId).kind, "gather");

  await fails(call("goCreateEvent", "tg_org", baseEvent({ kind: "hack" })), "invalid-argument");
  assert.ok(fake.docs.size > 0);
});

test("дроп: время открытия обязательно, до него вступить нельзя, билеты по порядку", async () => {
  const { call, fails, ev, fake } = setup();

  await fails(call("goCreateEvent", "tg_org", baseEvent({ kind: "drop" })), "invalid-argument");

  const opensAt = fake.now() + 60_000;
  const { eventId } = await call("goCreateEvent", "tg_org", baseEvent({ kind: "drop", dropAt: opensAt }));
  assert.equal(ev(eventId).tickets.tg_org, 1);

  await fails(call("goJoinEvent", "tg_b", { eventId }), "failed-precondition");

  fake.tick(61_000);
  const first = await call("goJoinEvent", "tg_b", { eventId });
  assert.equal(first.ticket, 2);
  const second = await call("goJoinEvent", "tg_c", { eventId });
  assert.equal(second.ticket, 3);

  // Повторное нажатие возвращает тот же билет.
  const again = await call("goJoinEvent", "tg_b", { eventId });
  assert.equal(again.joined, false);
  assert.equal(again.ticket, 2);

  // Лимит мест (организатор + двое) исчерпан.
  await fails(call("goJoinEvent", "tg_d", { eventId }), "failed-precondition");

  // После выхода номер не переиспользуется.
  await call("goLeaveEvent", "tg_b", { eventId });
  assert.equal(ev(eventId).tickets.tg_b, undefined);
  const next = await call("goJoinEvent", "tg_d", { eventId });
  assert.equal(next.ticket, 4);
});

test("отметка пришедших: только организатор, только записанные, штамп один раз", async () => {
  const { call, fails, fake } = setup();
  const { eventId } = await call("goCreateEvent", "tg_org", baseEvent({ kind: "gather" }));
  await call("goJoinEvent", "tg_b", { eventId });

  await fails(call("goCheckInEvent", "tg_b", { eventId, uids: ["tg_c"] }), "permission-denied");
  await fails(call("goCheckInEvent", "tg_org", { eventId, uids: [] }), "invalid-argument");

  const res = await call("goCheckInEvent", "tg_org", { eventId, uids: ["tg_b", "tg_c", "tg_org"] });
  assert.deepEqual(res.attended, ["tg_b"]); // tg_c не записан, организатор не отмечает себя
  assert.deepEqual(res.stamped, ["tg_b"]);
  assert.equal(res.hostStamped, true);
  assert.equal(fake.docs.get(`profiles/tg_b/stamps/${eventId}`).role, "guest");
  assert.equal(fake.docs.get(`profiles/tg_org/stamps/${eventId}`).role, "host");
  assert.equal(fake.docs.get(`profiles/tg_c/stamps/${eventId}`), undefined);

  const notices = [...fake.docs.entries()].filter(
    ([path, d]) => path.startsWith("notifications/") && d.type === "stamp"
  );
  assert.equal(notices.length, 1);

  const again = await call("goCheckInEvent", "tg_org", { eventId, uids: ["tg_b"] });
  assert.deepEqual(again.stamped, []);
  assert.equal(again.hostStamped, false);

  const group = await call("goGetEventGroup", "tg_org", { eventId });
  assert.equal(group.members.find((m) => m.uid === "tg_b").attended, true);
});

test("отметка пришедших: заранее (событие далеко в будущем) нельзя", async () => {
  const { call, fails, createEvent } = setup();
  const id = await createEvent(); // дата 2099
  await call("goJoinEvent", "tg_b", { eventId: id });
  await fails(call("goCheckInEvent", "tg_org", { eventId: id, uids: ["tg_b"] }), "failed-precondition");
});

test("организатор меняет событие без потери группы и сообщений", async()=>{
  const {call,createEvent,sendMsg,ev,parts,fails}=setup();
  const eventId=await createEvent();
  for(const uid of ["tg_b","tg_c"]) await call("goJoinEvent",uid,{eventId});
  await sendMsg("tg_b",eventId,"Привет","message_12345678");
  const coverUrl="https://firebasestorage.googleapis.com/v0/b/demo/o/covers%2Ftg_org%2Fa.jpg?alt=media";
  const data={eventId,previousCover:"",title:"Каток",date:"2099-01-03",time:"19:20",description:"У входа",category:"Спорт",place:"Арена",capacity:3,frame:{zoom:2,x:30,y:0},coverUrl};
  const edit=(patch={},uid="tg_org")=>call("goUpdateEvent",uid,{...data,...patch});
  await fails(edit({},"tg_b"),"permission-denied");
  await fails(edit({capacity:2}),"failed-precondition");
  for(const patch of [{date:"2099-02-31"},{time:"30:05"},{frame:{zoom:8,x:0,y:50}},{coverUrl:coverUrl.replace("tg_org","tg_b")}])await fails(edit(patch),"invalid-argument");
  await edit({createdBy:"tg_b",participantUids:[]});
  assert.equal(ev(eventId).createdBy,"tg_org");
  assert.deepEqual(parts(eventId),["tg_b","tg_c","tg_org"]);
  assert.deepEqual(ev(eventId).frame,data.frame);
  assert.equal(ev(eventId).title,"Каток");
  assert.equal(ev(eventId).msgSeq,1);
  await fails(edit(),"aborted");
  await edit({previousCover:coverUrl,coverUrl:""});
  assert.equal(ev(eventId).frame,null);
});

test("фото: повтор лайка, параллельные реакции, приватность и снятие",async()=>{
  const {fake,fails}=setup();
  const {photoLikes,photoView}=require('../photoLikes');
  const key='profiles/tg_org/posts/p1';
  fake.docs.set(key,{photoUrl:'url'});
  const handler=photoLikes({db:fake.db,requireUser:r=>r.uid,targetUidOf:()=>'tg_org',ageGroup:n=>n<18,HttpsError});
  const like=(uid,liked=true)=>handler({uid,data:{postId:'p1',liked}});
  await Promise.all([like('tg_b'),like('tg_c')]);
  assert.equal((await like('tg_b')).likeCount,2);
  const post=photoView({id:'p1',data:()=>fake.docs.get(key)},'tg_b');
  assert.equal(post.liked,true);
  assert.equal(post.likedBy,undefined);
  await fails(like('tg_adult'),'permission-denied');
  assert.equal((await like('tg_b',false)).likeCount,1);
  fake.docs.delete(key);
  await fails(like('tg_c'),'permission-denied');
});
