"use strict";

/**
 * GO FIND — поиск потерянных и найденных вещей.
 *
 * Полностью отдельная коллекция, ничего из GOWEEK не меняется:
 *   findPosts/{id}        — объявление
 *   findReports/{uid_id}  — жалобы (одна от человека на объявление)
 *
 * Объявление хранит только то, что человек сам написал, имя из анкеты (оно и так
 * видно всем в GOWEEK) и uid автора. Telegram автора НЕ хранится в объявлении:
 * он подтягивается из анкеты в момент открытия страницы и только если автор
 * включил «Показывать мой Telegram» и у него не скрыт username.
 *
 * Группы 13–17 и 18+ не пересекаются: объявления видны только своей группе.
 */

const { makeFindPhotoCleaner } = require("./findPhoto");

const KINDS = ["lost", "found"];
const CATEGORIES = [
  "Телефон и гаджеты",
  "Документы и карты",
  "Ключи",
  "Сумки и рюкзаки",
  "Одежда",
  "Украшения",
  "Питомцы",
  "Другое",
];
const CLOSE_REASONS = ["resolved", "other"];

const SCAN_LIMIT = 300; // сколько последних объявлений просматриваем за запрос
const PAGE_SIZE = 20;
const MAX_OPEN_PER_USER = 10;
const REPORTS_TO_HIDE = 3;
const DAY_MS = 24 * 3600 * 1000;
const MAX_PAST_DAYS = 365;

function createFindHandlers({
  db,
  FieldValue,
  HttpsError,
  requireUser,
  cleanString,
  ageGroup,
  now = Date.now,
}) {
  const col = () => db.collection("findPosts");
  const cleanFindPhoto = makeFindPhotoCleaner(HttpsError);

  const idOf = (request) => {
    const id = cleanString(request.data?.id, 100);

    if (!id || id.includes("/")) {
      throw new HttpsError("invalid-argument", "Не указано объявление");
    }

    return id;
  };

  // Дата в формате ГГГГ-ММ-ДД: не из будущего и не старше года.
  function cleanDate(value) {
    const text = cleanString(value, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      throw new HttpsError("invalid-argument", "Укажи дату");
    }

    const ms = Date.parse(`${text}T12:00:00Z`);

    if (!Number.isFinite(ms)) {
      throw new HttpsError("invalid-argument", "Укажи дату");
    }

    if (ms > now() + DAY_MS) {
      throw new HttpsError("invalid-argument", "Дата не может быть в будущем");
    }

    if (ms < now() - MAX_PAST_DAYS * DAY_MS) {
      throw new HttpsError("invalid-argument", "Слишком давняя дата");
    }

    return text;
  }

  async function loadMe(uid) {
    const snap = await db.collection("profiles").doc(uid).get();

    if (!snap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни анкету");
    }

    return snap.data();
  }

  // Публичный вид: без uid автора и без контактов.
  const publicPost = (id, data, uid) => ({
    id,
    kind: data.kind,
    title: data.title || "",
    description: data.description || "",
    category: data.category || "Другое",
    city: data.city || "",
    place: data.place || "",
    date: data.date || "",
    photoUrl: data.photoUrl || "",
    authorName: data.authorName || "",
    status: data.status || "open",
    mine: data.authorUid === uid,
    createdAt: Number(data.createdMs) || 0,
  });

  const visibleTo = (data, group, uid) =>
    data.authorUid === uid ||
    (data.ageGroup === group && data.status === "open");

  // ---------- создать ----------
  async function goFindCreate(request) {
    const uid = requireUser(request);
    const data = request.data || {};

    const kind = String(data.kind || "");

    if (!KINDS.includes(kind)) {
      throw new HttpsError("invalid-argument", "Выбери: потерял или нашёл");
    }

    const title = cleanString(data.title, 70);
    const description = cleanString(data.description, 600);
    const place = cleanString(data.place, 100);
    const category = CATEGORIES.includes(data.category) ? data.category : "Другое";

    if (title.length < 2) {
      throw new HttpsError("invalid-argument", "Напиши, что за вещь");
    }

    if (place.length < 2) {
      throw new HttpsError("invalid-argument", "Укажи примерное место");
    }

    const me = await loadMe(uid);
    const city = cleanString(data.city, 60) || cleanString(me.city, 60);

    if (!city) {
      throw new HttpsError("invalid-argument", "Укажи город");
    }

    const date = cleanDate(data.date);
    const photoUrl = cleanFindPhoto(data.photoUrl, uid);

    const open = await col()
      .where("authorUid", "==", uid)
      .limit(100)
      .get();

    const openCount = open.docs.filter((d) => d.data().status === "open").length;

    if (openCount >= MAX_OPEN_PER_USER) {
      throw new HttpsError(
        "resource-exhausted",
        "Уже опубликовано 10 объявлений. Закрой старые, чтобы добавить новое"
      );
    }

    const ref = col().doc();

    await ref.set({
      kind,
      title,
      description,
      category,
      city,
      place,
      date,
      ...(photoUrl ? { photoUrl } : {}),
      authorUid: uid,
      authorName: cleanString(me.name, 40),
      ageGroup: ageGroup(me.age),
      showContact: data.showContact !== false,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
      createdMs: now(),
    });

    return { success: true, id: ref.id };
  }

  // ---------- лента ----------
  async function goFindList(request) {
    const uid = requireUser(request);
    const data = request.data || {};

    const me = await loadMe(uid);
    const group = ageGroup(me.age);

    const kind = KINDS.includes(data.kind) ? data.kind : "";
    const category = CATEGORIES.includes(data.category) ? data.category : "";
    const city = cleanString(data.city, 60).toLowerCase();
    const q = cleanString(data.q, 60).toLowerCase();
    const mine = data.mine === true;
    const before = Number(data.before) || 0;

    // Мои объявления (в том числе закрытые).
    if (mine) {
      const snap = await col().where("authorUid", "==", uid).limit(100).get();

      const items = snap.docs
        .map((d) => publicPost(d.id, d.data(), uid))
        .sort((a, b) => b.createdAt - a.createdAt);

      return { items, hasMore: false };
    }

    let query = col().orderBy("createdMs", "desc");

    if (before > 0) query = query.where("createdMs", "<", before);

    const snap = await query.limit(SCAN_LIMIT).get();

    const matched = [];

    for (const d of snap.docs) {
      const item = d.data();

      if (item.status !== "open" || item.ageGroup !== group) continue;
      if (kind && item.kind !== kind) continue;
      if (category && item.category !== category) continue;
      if (city && String(item.city || "").toLowerCase() !== city) continue;

      if (q) {
        const hay = `${item.title} ${item.description} ${item.place} ${item.category}`.toLowerCase();

        if (!hay.includes(q)) continue;
      }

      matched.push(publicPost(d.id, item, uid));
    }

    const items = matched.slice(0, PAGE_SIZE);
    const lastScanned = snap.docs.length
      ? Number(snap.docs[snap.docs.length - 1].data().createdMs) || 0
      : 0;

    return {
      items,
      // Курсор: если страница заполнена — после последнего показанного, иначе после последнего просмотренного.
      next: items.length === PAGE_SIZE
        ? items[items.length - 1].createdAt
        : lastScanned,
      hasMore: items.length === PAGE_SIZE || snap.docs.length === SCAN_LIMIT,
    };
  }

  // ---------- одно объявление ----------
  async function goFindGet(request) {
    const uid = requireUser(request);
    const id = idOf(request);

    const [snap, me] = await Promise.all([col().doc(id).get(), loadMe(uid)]);

    if (!snap.exists || !visibleTo(snap.data(), ageGroup(me.age), uid)) {
      throw new HttpsError("not-found", "Объявление не найдено или уже закрыто");
    }

    const post = snap.data();
    const result = publicPost(id, post, uid);

    // Контакт автора — только если он сам это включил и username не скрыт.
    let contact = "";

    if (post.authorUid !== uid && post.showContact !== false) {
      const author = await db.collection("profiles").doc(post.authorUid).get();

      if (
        author.exists &&
        author.data().showUsername !== false &&
        author.data().tgUsername
      ) {
        contact = cleanString(author.data().tgUsername, 64);
      }
    }

    return { post: result, contact };
  }

  // ---------- закрыть ----------
  async function goFindClose(request) {
    const uid = requireUser(request);
    const id = idOf(request);
    const reason = CLOSE_REASONS.includes(request.data?.reason)
      ? request.data.reason
      : "resolved";

    const ref = col().doc(id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().authorUid !== uid) {
      throw new HttpsError("permission-denied", "Это не твоё объявление");
    }

    if (snap.data().status === "open") {
      await ref.set(
        {
          status: "closed",
          closedReason: reason,
          closedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    return { success: true };
  }

  // ---------- удалить ----------
  async function goFindDelete(request) {
    const uid = requireUser(request);
    const id = idOf(request);

    const ref = col().doc(id);
    const snap = await ref.get();

    if (!snap.exists || snap.data().authorUid !== uid) {
      throw new HttpsError("permission-denied", "Это не твоё объявление");
    }

    const photoUrl = snap.data().photoUrl || "";

    await ref.delete();

    return { success: true, photoUrl };
  }

  // ---------- пожаловаться ----------
  async function goFindReport(request) {
    const uid = requireUser(request);
    const id = idOf(request);

    const ref = col().doc(id);
    const snap = await ref.get();

    const reporter=await loadMe(uid);
    if (!snap.exists || snap.data().authorUid === uid || !visibleTo(snap.data(),ageGroup(reporter.age),uid)) {
      throw new HttpsError("invalid-argument", "Нельзя пожаловаться на это объявление");
    }

    await db.collection("findReports").doc(`${uid}_${id}`).set({
      fromUid: uid,
      postId: id,closed:false,
      createdAt: FieldValue.serverTimestamp(),
    });

    const count = (
      await db.collection("findReports").where("postId", "==", id).where("closed","==",false).count().get()
    ).data().count;

    // Несколько жалоб от разных людей — объявление скрывается до проверки.
    if (count >= REPORTS_TO_HIDE && snap.data().status === "open") {
      await db.runTransaction(async tx=>{
        const current=await tx.get(ref);
        if(current.data()?.status==="open")tx.update(ref,{status:"hidden"});
      });
    }

    return { success: true };
  }

  return {
    goFindCreate,
    goFindList,
    goFindGet,
    goFindClose,
    goFindDelete,
    goFindReport,
  };
}

module.exports = { createFindHandlers, FIND_CATEGORIES: CATEGORIES };
