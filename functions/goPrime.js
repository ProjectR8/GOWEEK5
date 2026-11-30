"use strict";

/**
 * GO-PRIME: подписка, права доступа, оформление, баннеры, Spotlight, статистика,
 * закладки, FOUNDERS и голосования, подготовка оплаты Telegram Stars.
 *
 * Источник истины — только сервер. Клиент ничего не «включает»: он лишь показывает то,
 * что вернули функции, а каждая платная операция заново проверяет подписку здесь.
 *
 * Схема Firestore (все коллекции закрыты от клиента, пишет только Admin SDK):
 *   subscriptions/{uid}            — { status: active|expired|cancelled, plan, source, startedAtMs,
 *                                      endsAtMs, pendingExpiryMs|null, updatedAtMs }
 *   founders/{uid}                 — { number, grantedAtMs }
 *   founderNumbers/{001..100}      — { uid }       (второй замок: номер нельзя выдать дважды)
 *   founderMeta/counter            — { count }     (атомарный счётчик выданных номеров)
 *   profileStats/{uid}/days/{YYYY-MM-DD}  — { impressions, opens, likes, matches }
 *   profileStats/{uid}/seen/{day_viewer_kind} — дедупликация зрителей, живёт 3 суток (TTL по expireAt)
 *   spotlights/{uid}/runs/{id}     — { startedAtMs, untilMs }
 *   polls/{id}, polls/{id}/votes/{uid} — голосования Основателей
 *   payments/{telegramChargeId}    — обработанные платежи (идемпотентность)
 *   primeLogs/{id}                 — журнал операций
 *   profiles/{uid}.primeUntil      — копия endsAtMs для быстрых списков (значок)
 *   profiles/{uid}.founderNo       — номер Основателя
 *   profiles/{uid}.prime           — выбранное оформление
 *   profiles/{uid}.primeFilters    — сохранённые фильтры поиска
 *   profiles/{uid}.spotlightUntil  — конец активного Spotlight
 *   profiles/{uid}/saved/{target}  — сохранённые анкеты
 */

const {
  DAY_MS,
  LIMITS,
  PLANS,
  FOUNDERS,
  SPOTLIGHT,
  BANNER,
  STATS,
  FILTERS,
  COLLECTIONS,
  DEFAULT_STYLE,
  limitsFor,
  canUseItem,
} = require("./primeConfig");

const padNumber = (n) => String(n).padStart(3, "0");

const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

const asMs = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value.toMillis === "function") return value.toMillis();

  return 0;
};

/**
 * Публичный вид оформления профиля. Чистая функция: используется и в pub(), и в ответах.
 * Платные элементы показываются только при действующей подписке, статус Основателя —
 * навсегда.
 */
function primeView(data, nowMs = Date.now()) {
  const d = data || {};
  const active = asMs(d.primeUntil) > nowMs;
  const founderNo = Number(d.founderNo) || 0;
  const sel = d.prime && typeof d.prime === "object" ? d.prime : {};

  const view = {
    active,
    founderNo,
    theme: DEFAULT_STYLE.theme,
    frame: founderNo ? "founder" : DEFAULT_STYLE.frame,
    decor: DEFAULT_STYLE.decor,
    banner: null,
    spotlight: false,
  };

  if (!active) return view;

  const ctx = { active, founder: founderNo > 0 };

  if (canUseItem("themes", sel.theme, ctx)) view.theme = sel.theme;
  if (canUseItem("frames", sel.frame, ctx)) view.frame = sel.frame;
  else if (!founderNo) view.frame = "prime";
  if (canUseItem("decor", sel.decor, ctx)) view.decor = sel.decor;

  if (sel.bannerType === "preset" && canUseItem("banners", sel.bannerPreset, ctx)) {
    view.banner = { type: "preset", preset: sel.bannerPreset, url: "" };
  } else if (sel.bannerType === "custom" && typeof sel.bannerUrl === "string" && sel.bannerUrl) {
    view.banner = { type: "custom", preset: "", url: sel.bannerUrl };
  }

  view.spotlight = asMs(d.spotlightUntil) > nowMs;

  return view;
}

function createPrimeHandlers({
  db,
  FieldValue,
  HttpsError,
  requireUser,
  cleanString,
  ageGroup,
  toPublic,
  isOwnProfileStorageUrl,
  storageApi, // { getMetadata(bucket, path), remove(bucket, path) }
  allowedBuckets = [],
  telegram = null, // { createInvoiceLink, answerPreCheckoutQuery }
  paymentsEnabled = () => false,
  now = Date.now,
}) {
  const subRef = (uid) => db.collection("subscriptions").doc(uid);
  const profileRef = (uid) => db.collection("profiles").doc(uid);
  const founderRef = (uid) => db.collection("founders").doc(uid);
  const counterRef = () => db.collection("founderMeta").doc("counter");

  const needPrime = (message = "Эта возможность доступна в GO-PRIME") =>
    new HttpsError("permission-denied", message, { reason: "prime_required" });

  // ---------- журнал ----------
  const logInTx = (tx, uid, type, meta = {}) =>
    tx.set(db.collection("primeLogs").doc(), { uid, type, meta, atMs: now() });

  async function log(uid, type, meta = {}) {
    try {
      await db.collection("primeLogs").doc().set({ uid, type, meta, atMs: now() });
    } catch (error) {
      console.error("primeLogs write failed:", error);
    }
  }

  // ---------- права ----------
  function entitlementOf(snap) {
    if (!snap || !snap.exists) {
      return { active: false, status: "none", sub: null };
    }

    const sub = snap.data();
    const endsAtMs = asMs(sub.endsAtMs);
    const live = sub.status === "active" && endsAtMs > now();

    return {
      active: live,
      // active с прошедшей датой — уже expired, даже если ночная проверка ещё не отработала.
      status: sub.status === "active" && !live ? "expired" : sub.status || "none",
      sub,
    };
  }

  async function getEntitlement(uid) {
    return entitlementOf(await subRef(uid).get());
  }

  async function requirePrime(uid, message) {
    const ent = await getEntitlement(uid);

    if (!ent.active) throw needPrime(message);

    return ent;
  }

  // Лимиты текущего тарифа пользователя — для проверок в других функциях (фото и т.д.).
  async function limitsOfUser(uid) {
    const ent = await getEntitlement(uid);

    return { active: ent.active, limits: limitsFor(ent.active) };
  }

  // ---------- выдача и отмена подписки ----------
  // Вызывать внутри транзакции после чтения subSnap и profileSnap.
  function applyGrant(tx, { uid, subSnap, profileSnap, days, source, plan }) {
    const ent = entitlementOf(subSnap);
    const nowMs = now();
    const base = Math.max(nowMs, ent.active ? asMs(ent.sub.endsAtMs) : 0);
    const endsAtMs = base + days * DAY_MS;

    tx.set(
      subRef(uid),
      {
        uid,
        status: "active",
        plan,
        source,
        startedAtMs: ent.active ? asMs(ent.sub.startedAtMs) || nowMs : nowMs,
        endsAtMs,
        pendingExpiryMs: endsAtMs,
        updatedAtMs: nowMs,
      },
      { merge: true }
    );

    // Копия для списков: только если анкета есть, чтобы не создать «пустую» анкету.
    if (profileSnap && profileSnap.exists) {
      tx.set(profileRef(uid), { primeUntil: endsAtMs }, { merge: true });
    }

    return endsAtMs;
  }

  async function grantSubscription({ uid, days, source, plan = "manual", reason = "" }) {
    if (!Number.isFinite(days) || days <= 0 || days > 3660) {
      throw new HttpsError("invalid-argument", "Некорректный срок");
    }

    return db.runTransaction(async (tx) => {
      const [subSnap, profileSnap] = await Promise.all([
        tx.get(subRef(uid)),
        tx.get(profileRef(uid)),
      ]);

      if (!profileSnap.exists) {
        throw new HttpsError("failed-precondition", "Сначала нужно создать анкету");
      }

      const endsAtMs = applyGrant(tx, { uid, subSnap, profileSnap, days, source, plan });

      logInTx(tx, uid, "grant", { days, source, plan, reason, endsAtMs });

      return { endsAtMs };
    });
  }

  async function cancelSubscription(uid, reason = "") {
    await db.runTransaction(async (tx) => {
      const [subSnap, profileSnap] = await Promise.all([
        tx.get(subRef(uid)),
        tx.get(profileRef(uid)),
      ]);

      if (!subSnap.exists) return;

      const nowMs = now();

      tx.set(
        subRef(uid),
        { status: "cancelled", endsAtMs: nowMs, pendingExpiryMs: null, cancelledAtMs: nowMs, updatedAtMs: nowMs },
        { merge: true }
      );

      if (profileSnap.exists) {
        tx.set(profileRef(uid), { primeUntil: nowMs, spotlightUntil: 0 }, { merge: true });
      }

      logInTx(tx, uid, "cancel", { reason });
    });

    return { success: true };
  }

  // Ночная проверка: переводит просроченные подписки в expired.
  async function sweepExpired() {
    const snap = await db
      .collection("subscriptions")
      .where("pendingExpiryMs", "<", now())
      .limit(400)
      .get();

    let count = 0;

    for (const doc of snap.docs) {
      const sub = doc.data();

      if (sub.status !== "active" || asMs(sub.endsAtMs) > now()) {
        // Хвост от продления: снимаем метку, чтобы запись больше не попадала в выборку.
        await doc.ref.set({ pendingExpiryMs: null }, { merge: true });
        continue;
      }

      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(doc.ref);

        if (!fresh.exists) return;

        const data = fresh.data();

        if (data.status !== "active" || asMs(data.endsAtMs) > now()) return;

        tx.set(doc.ref, { status: "expired", pendingExpiryMs: null, updatedAtMs: now() }, { merge: true });
        tx.set(profileRef(doc.id), { spotlightUntil: 0 }, { merge: true });
        logInTx(tx, doc.id, "expired", { endsAtMs: asMs(data.endsAtMs) });
      });

      count += 1;
    }

    return { expired: count };
  }

  // ---------- FOUNDERS ----------
  /**
   * Атомарно выдаёт следующий номер. Повторный вызов возвращает уже выданный номер.
   * Защита от гонок: транзакция читает счётчик и founders/{uid}; номер дополнительно
   * закрепляется документом founderNumbers/{NNN}, который транзакция создаёт только если
   * его ещё нет.
   */
  async function claimFounder(uid) {
    return db.runTransaction(async (tx) => {
      const [fSnap, counterSnap, profileSnap, subSnap] = await Promise.all([
        tx.get(founderRef(uid)),
        tx.get(counterRef()),
        tx.get(profileRef(uid)),
        tx.get(subRef(uid)),
      ]);

      if (fSnap.exists) {
        return { granted: false, already: true, number: fSnap.data().number };
      }

      if (!profileSnap.exists || profileSnap.data().isVisible === false) {
        return { granted: false, reason: "not_eligible" };
      }

      const profile = profileSnap.data();

      if (!profile.name || !Number.isInteger(Number(profile.age))) {
        return { granted: false, reason: "not_eligible" };
      }

      const count = counterSnap.exists ? Number(counterSnap.data().count) || 0 : 0;

      if (count >= FOUNDERS.max) {
        return { granted: false, reason: "full" };
      }

      const number = count + 1;
      const numberRef = db.collection("founderNumbers").doc(padNumber(number));
      const numberSnap = await tx.get(numberRef);

      if (numberSnap.exists) {
        // Счётчик и реестр разошлись — не выдаём ничего, пусть разберётся администратор.
        throw new HttpsError("aborted", "Номер уже занят, попробуй ещё раз");
      }

      const nowMs = now();

      tx.set(counterRef(), { count: number, updatedAtMs: nowMs }, { merge: true });
      tx.set(numberRef, { uid, grantedAtMs: nowMs });
      tx.set(founderRef(uid), { uid, number, grantedAtMs: nowMs });
      tx.set(profileRef(uid), { founderNo: number }, { merge: true });

      const endsAtMs = applyGrant(tx, {
        uid,
        subSnap,
        profileSnap,
        days: FOUNDERS.freeDays,
        source: "founder",
        plan: "founder",
      });

      logInTx(tx, uid, "founder_granted", { number, endsAtMs });

      return { granted: true, number, endsAtMs };
    }, { maxAttempts: 10 });
  }

  async function goClaimFounder(request) {
    const uid = requireUser(request);
    const result = await claimFounder(uid);

    return { success: true, ...result, max: FOUNDERS.max };
  }

  // ---------- состояние для клиента ----------
  async function repairProfileCopies(uid, profile, ent, founder) {
    // Копии в анкете могли потеряться, если анкету удалили и создали заново.
    const patch = {};
    const wantUntil = ent.sub ? asMs(ent.sub.endsAtMs) : 0;

    if (ent.sub && ent.status !== "none" && asMs(profile.primeUntil) !== wantUntil) {
      patch.primeUntil = wantUntil;
    }

    if (founder && Number(profile.founderNo) !== founder.number) {
      patch.founderNo = founder.number;
    }

    if (Object.keys(patch).length) {
      await profileRef(uid).set(patch, { merge: true });
    }
  }

  async function spotlightInfo(uid, active, profile) {
    const limit = limitsFor(active).spotlightPerWeek;
    const since = now() - SPOTLIGHT.windowDays * DAY_MS;

    const runsSnap = await db
      .collection("spotlights")
      .doc(uid)
      .collection("runs")
      .where("startedAtMs", ">", since)
      .get();

    const runs = runsSnap.docs.map((doc) => asMs(doc.data().startedAtMs)).sort((a, b) => a - b);
    const until = asMs(profile && profile.spotlightUntil);

    return {
      perWeek: limit,
      used: runs.length,
      activeUntil: until > now() ? until : 0,
      nextAvailableAt: runs.length >= limit && runs.length ? runs[0] + SPOTLIGHT.windowDays * DAY_MS : 0,
      durationMinutes: SPOTLIGHT.durationMinutes,
    };
  }

  async function goGetPrimeState(request) {
    const uid = requireUser(request);

    const [subSnap, profSnap, fSnap, counterSnap] = await Promise.all([
      subRef(uid).get(),
      profileRef(uid).get(),
      founderRef(uid).get(),
      counterRef().get(),
    ]);

    const ent = entitlementOf(subSnap);
    const profile = profSnap.exists ? profSnap.data() : null;
    const founder = fSnap.exists ? fSnap.data() : null;
    const taken = counterSnap.exists ? Number(counterSnap.data().count) || 0 : 0;

    if (profile) {
      try {
        await repairProfileCopies(uid, profile, ent, founder);
      } catch (error) {
        console.error("prime repair failed:", error);
      }
    }

    const [photosSnap, savedSnap, spotlight] = profile
      ? await Promise.all([
          profileRef(uid).collection("posts").count().get(),
          profileRef(uid).collection("saved").count().get(),
          spotlightInfo(uid, ent.active, profile),
        ])
      : [null, null, null];

    const endsAtMs = ent.sub ? asMs(ent.sub.endsAtMs) : 0;

    return {
      nowMs: now(),
      tier: ent.active ? "prime" : "free",
      subscription: {
        status: ent.status, // none | active | expired | cancelled
        plan: ent.sub ? ent.sub.plan || "" : "",
        source: ent.sub ? ent.sub.source || "" : "",
        startedAtMs: ent.sub ? asMs(ent.sub.startedAtMs) : 0,
        endsAtMs,
        daysLeft: ent.active ? Math.max(0, Math.ceil((endsAtMs - now()) / DAY_MS)) : 0,
      },
      limits: limitsFor(ent.active),
      allLimits: LIMITS,
      plans: Object.values(PLANS),
      paymentsEnabled: Boolean(paymentsEnabled()),
      usage: {
        photos: photosSnap ? Number(photosSnap.data().count) || 0 : 0,
        saved: savedSnap ? Number(savedSnap.data().count) || 0 : 0,
        spotlight: spotlight || {
          perWeek: limitsFor(ent.active).spotlightPerWeek,
          used: 0,
          activeUntil: 0,
          nextAvailableAt: 0,
          durationMinutes: SPOTLIGHT.durationMinutes,
        },
      },
      founder: {
        number: founder ? founder.number : 0,
        max: FOUNDERS.max,
        taken,
        spotsLeft: Math.max(0, FOUNDERS.max - taken),
        freeDays: FOUNDERS.freeDays,
        claimable: !founder && Boolean(profile) && taken < FOUNDERS.max,
      },
      style: { ...DEFAULT_STYLE, ...((profile && profile.prime) || {}) },
      filters: ent.active && profile && profile.primeFilters ? profile.primeFilters : null,
      collections: COLLECTIONS,
      view: primeView(profile || {}, now()),
    };
  }

  // ---------- оформление ----------
  async function goSetPrimeStyle(request) {
    const uid = requireUser(request);
    const data = request.data || {};

    const [ent, fSnap, profSnap] = await Promise.all([
      getEntitlement(uid),
      founderRef(uid).get(),
      profileRef(uid).get(),
    ]);

    if (!profSnap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни анкету");
    }

    const ctx = { active: ent.active, founder: fSnap.exists };
    const current = (profSnap.data().prime && typeof profSnap.data().prime === "object")
      ? profSnap.data().prime
      : {};
    const next = {};

    const pick = (kind, key, value) => {
      const id = cleanString(value, 40);

      if (!canUseItem(kind, id, ctx)) {
        // Бесплатный пользователь может только вернуть стандартное оформление.
        throw needPrime("Это оформление доступно в GO-PRIME");
      }

      next[key] = id;
    };

    if (data.theme !== undefined) pick("themes", "theme", data.theme);
    if (data.frame !== undefined) pick("frames", "frame", data.frame);
    if (data.decor !== undefined) pick("decor", "decor", data.decor);

    let removeFile = null;

    if (data.bannerType !== undefined) {
      const type = cleanString(data.bannerType, 10);

      if (type === "none") {
        next.bannerType = "none";
        next.bannerPreset = "";

        if (current.bannerType === "custom" && current.bannerPath) {
          removeFile = current.bannerPath;
        }

        next.bannerUrl = "";
        next.bannerPath = "";
      } else if (type === "preset") {
        if (!ent.active) throw needPrime("Баннеры доступны в GO-PRIME");

        const preset = cleanString(data.bannerPreset, 40);

        if (!canUseItem("banners", preset, ctx)) {
          throw new HttpsError("invalid-argument", "Неизвестный баннер");
        }

        next.bannerType = "preset";
        next.bannerPreset = preset;

        if (current.bannerType === "custom" && current.bannerPath) {
          removeFile = current.bannerPath;
        }

        next.bannerUrl = "";
        next.bannerPath = "";
      } else {
        throw new HttpsError("invalid-argument", "Свой баннер загружается отдельно");
      }
    }

    if (!Object.keys(next).length) {
      throw new HttpsError("invalid-argument", "Нечего сохранять");
    }

    await profileRef(uid).set({ prime: next }, { merge: true });

    if (removeFile) await removeStored(removeFile);

    await log(uid, "style", { keys: Object.keys(next) });

    const updated = { ...(profSnap.data()), prime: { ...current, ...next } };

    return { success: true, view: primeView(updated, now()) };
  }

  // ---------- баннер ----------
  // Достаём бакет и путь объекта из ссылки Firebase Storage.
  function parseStorageUrl(url) {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);

    if (!match) return null;

    return { bucket: match[1], path: decodeURIComponent(match[2]) };
  }

  async function removeStored(location) {
    // location хранится как "bucket|path".
    const [bucket, ...rest] = String(location).split("|");
    const path = rest.join("|");

    if (!bucket || !path) return;

    try {
      await storageApi.remove(bucket, path);
    } catch (error) {
      console.error("banner cleanup failed:", error);
    }
  }

  async function goSetBanner(request) {
    const uid = requireUser(request);
    const ent = await requirePrime(uid, "Свой баннер доступен в GO-PRIME");
    const url = cleanString(request.data?.url, 1500);

    if (!url || !isOwnProfileStorageUrl(url, uid)) {
      throw new HttpsError("invalid-argument", "Некорректная ссылка на баннер");
    }

    const loc = parseStorageUrl(url);

    if (
      !loc ||
      !loc.path.startsWith(`profilePhotos/${uid}/banners/`) ||
      (allowedBuckets.length && !allowedBuckets.includes(loc.bucket))
    ) {
      throw new HttpsError("invalid-argument", "Баннер нужно загружать через приложение");
    }

    const profSnap = await profileRef(uid).get();

    if (!profSnap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни анкету");
    }

    let meta;

    try {
      meta = await storageApi.getMetadata(loc.bucket, loc.path);
    } catch (_) {
      throw new HttpsError("failed-precondition", "Файл баннера не найден. Загрузи его ещё раз");
    }

    if (!BANNER.contentTypes.includes(meta.contentType) || meta.size > BANNER.maxBytes) {
      try { await storageApi.remove(loc.bucket, loc.path); } catch (_) { /* уже удалён */ }

      throw new HttpsError(
        "invalid-argument",
        `Баннер должен быть JPEG или WebP до ${Math.round(BANNER.maxBytes / 1024 / 1024)} МБ`
      );
    }

    const current = (profSnap.data().prime && typeof profSnap.data().prime === "object")
      ? profSnap.data().prime
      : {};

    const stored = `${loc.bucket}|${loc.path}`;

    await profileRef(uid).set(
      {
        prime: {
          bannerType: "custom",
          bannerUrl: url,
          bannerPath: stored,
          bannerPreset: "",
        },
      },
      { merge: true }
    );

    // Старый файл больше не нужен — удаляем, если это не тот же самый.
    if (current.bannerType === "custom" && current.bannerPath && current.bannerPath !== stored) {
      await removeStored(current.bannerPath);
    }

    await log(uid, "banner_set", { path: loc.path });

    const updated = { ...profSnap.data(), prime: { ...current, bannerType: "custom", bannerUrl: url } };

    return { success: true, view: primeView({ ...updated, primeUntil: ent.sub.endsAtMs }, now()) };
  }

  // ---------- фильтры ----------
  async function goSavePrimeFilters(request) {
    const uid = requireUser(request);

    await requirePrime(uid, "Расширенные фильтры доступны в GO-PRIME");

    const data = request.data || {};

    const interests = Array.isArray(data.interests)
      ? [...new Set(
          data.interests
            .filter((i) => typeof i === "string")
            .map((i) => cleanString(i, 30))
            .filter(Boolean)
        )].slice(0, FILTERS.maxInterests)
      : [];

    const minMatch = Math.min(
      FILTERS.maxMinMatch,
      Math.max(0, Math.round(Number(data.minMatch) || 0))
    );

    const filters = {
      interests,
      mode: data.mode === "all" ? "all" : "any",
      minMatch,
      walking: data.walking === true,
      fresh: data.fresh === true,
      hasPhoto: data.hasPhoto === true,
    };

    await profileRef(uid).set({ primeFilters: filters }, { merge: true });

    return { success: true, filters };
  }

  // ---------- Spotlight ----------
  async function goActivateSpotlight(request) {
    const uid = requireUser(request);
    const ent = await requirePrime(uid, "Spotlight доступен в GO-PRIME");
    const limit = limitsFor(ent.active).spotlightPerWeek;

    if (!limit) throw needPrime("Spotlight доступен в GO-PRIME");

    const runsRef = db.collection("spotlights").doc(uid).collection("runs");

    const result = await db.runTransaction(async (tx) => {
      const [profSnap, runsSnap] = await Promise.all([
        tx.get(profileRef(uid)),
        tx.get(runsRef.where("startedAtMs", ">", now() - SPOTLIGHT.windowDays * DAY_MS)),
      ]);

      if (!profSnap.exists || profSnap.data().isVisible !== true) {
        throw new HttpsError("failed-precondition", "Анкета должна быть опубликована");
      }

      const until = asMs(profSnap.data().spotlightUntil);

      if (until > now()) {
        throw new HttpsError("already-exists", "Spotlight уже активен", { untilMs: until });
      }

      const starts = runsSnap.docs.map((doc) => asMs(doc.data().startedAtMs)).sort((a, b) => a - b);

      if (starts.length >= limit) {
        throw new HttpsError(
          "resource-exhausted",
          "Лимит Spotlight на этой неделе исчерпан",
          { nextAvailableAt: starts[0] + SPOTLIGHT.windowDays * DAY_MS }
        );
      }

      const nowMs = now();
      const untilMs = nowMs + SPOTLIGHT.durationMinutes * 60 * 1000;

      tx.set(runsRef.doc(), { startedAtMs: nowMs, untilMs });
      tx.set(profileRef(uid), { spotlightUntil: untilMs }, { merge: true });
      logInTx(tx, uid, "spotlight", { untilMs });

      return { untilMs };
    });

    return { success: true, ...result };
  }

  // ---------- статистика ----------
  const statsDay = (uid, ms) =>
    db.collection("profileStats").doc(uid).collection("days").doc(dayKey(ms));

  // Увеличивает дневной счётчик не чаще одного раза в сутки на пару (зритель, анкета, вид).
  async function countOnce(targetUid, viewerUid, kind, field) {
    const nowMs = now();
    const day = dayKey(nowMs);

    const seenRef = db
      .collection("profileStats")
      .doc(targetUid)
      .collection("seen")
      .doc(`${day}_${viewerUid}_${kind}`);

    try {
      await seenRef.create({
        atMs: nowMs,
        // Включи TTL-политику Firestore на поле expireAt для коллекции seen.
        expireAt: new Date(nowMs + STATS.seenTtlDays * DAY_MS),
      });
    } catch (error) {
      if (error && (error.code === 6 || error.code === "already-exists" || /ALREADY_EXISTS/.test(String(error.message)))) {
        return false;
      }

      throw error;
    }

    await statsDay(targetUid, nowMs).set(
      { day, [field]: FieldValue.increment(1) },
      { merge: true }
    );

    return true;
  }

  // Открытие анкеты: вызывается из goGetPosts / goGetUserProfile. Ошибки не мешают ответу.
  async function trackOpen(viewerUid, targetUid) {
    if (viewerUid === targetUid) return;

    try {
      await countOnce(targetUid, viewerUid, "o", "opens");
    } catch (error) {
      console.error("trackOpen failed:", error);
    }
  }

  // Новая симпатия / взаимность: вызывается внутри транзакции goSwipe.
  function trackLikeInTx(tx, targetUid, { like = false, match = false } = {}) {
    const patch = { day: dayKey(now()) };

    if (like) patch.likes = FieldValue.increment(1);
    if (match) patch.matches = FieldValue.increment(1);

    if (!like && !match) return;

    tx.set(statsDay(targetUid, now()), patch, { merge: true });
  }

  async function goTrackImpressions(request) {
    const uid = requireUser(request);

    const uids = Array.isArray(request.data?.uids)
      ? [...new Set(request.data.uids.filter((u) => typeof u === "string" && u.startsWith("tg_") && u !== uid))]
          .slice(0, STATS.trackBatchMax)
      : [];

    if (!uids.length) return { success: true, counted: 0 };

    const [meSnap, targets] = await Promise.all([
      profileRef(uid).get(),
      db.getAll(...uids.map((id) => profileRef(id))),
    ]);

    if (!meSnap.exists) return { success: true, counted: 0 };

    const group = ageGroup(meSnap.data().age);
    let counted = 0;

    for (const snap of targets) {
      if (!snap.exists || snap.data().isVisible !== true) continue;
      if (ageGroup(snap.data().age) !== group) continue;

      try {
        if (await countOnce(snap.id, uid, "i", "impressions")) counted += 1;
      } catch (error) {
        console.error("trackImpressions failed:", error);
      }
    }

    return { success: true, counted };
  }

  async function goGetInsights(request) {
    const uid = requireUser(request);
    const ent = await requirePrime(uid, "Подробная статистика доступна в GO-PRIME");

    if (!limitsFor(ent.active).insights) throw needPrime();

    const days = Number(request.data?.days) === 30 ? 30 : 7;
    const nowMs = now();

    // Текущий период и предыдущий такой же длины — для сравнения.
    const keys = [];

    for (let i = days * 2 - 1; i >= 0; i -= 1) keys.push(dayKey(nowMs - i * DAY_MS));

    const snaps = await db.getAll(
      ...keys.map((key) => db.collection("profileStats").doc(uid).collection("days").doc(key))
    );

    const rows = snaps.map((snap, index) => {
      const d = snap.exists ? snap.data() : {};

      return {
        day: keys[index],
        impressions: Number(d.impressions) || 0,
        opens: Number(d.opens) || 0,
        likes: Number(d.likes) || 0,
        matches: Number(d.matches) || 0,
      };
    });

    const sum = (list) =>
      list.reduce(
        (acc, row) => ({
          impressions: acc.impressions + row.impressions,
          opens: acc.opens + row.opens,
          likes: acc.likes + row.likes,
          matches: acc.matches + row.matches,
        }),
        { impressions: 0, opens: 0, likes: 0, matches: 0 }
      );

    const series = rows.slice(days);
    const previous = rows.slice(0, days);

    return {
      days,
      series,
      totals: sum(series),
      previousTotals: sum(previous),
      // Личности смотревших не собираются и не отдаются — только агрегаты.
      note: "Показаны только количества, без имён тех, кто смотрел профиль.",
    };
  }

  // ---------- сохранённые анкеты ----------
  async function goToggleSaved(request) {
    const uid = requireUser(request);
    const targetUid = cleanString(request.data?.targetUid, 100);

    if (!targetUid.startsWith("tg_") || targetUid === uid) {
      throw new HttpsError("invalid-argument", "Некорректный пользователь");
    }

    const ref = profileRef(uid).collection("saved").doc(targetUid);

    const [existing, meSnap, targetSnap, ent] = await Promise.all([
      ref.get(),
      profileRef(uid).get(),
      profileRef(targetUid).get(),
      getEntitlement(uid),
    ]);

    const limit = limitsFor(ent.active).savedProfiles;

    if (existing.exists) {
      await ref.delete();
      const count = await profileRef(uid).collection("saved").count().get();

      return { success: true, saved: false, count: Number(count.data().count) || 0, limit };
    }

    if (!meSnap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни анкету");
    }

    if (
      !targetSnap.exists ||
      targetSnap.data().isVisible !== true ||
      ageGroup(targetSnap.data().age) !== ageGroup(meSnap.data().age)
    ) {
      throw new HttpsError("not-found", "Анкета недоступна");
    }

    const countSnap = await profileRef(uid).collection("saved").count().get();
    const count = Number(countSnap.data().count) || 0;

    if (limit !== null && count >= limit) {
      throw new HttpsError(
        "resource-exhausted",
        ent.active
          ? `Можно сохранить до ${limit} анкет`
          : `Можно сохранить до ${limit} анкет. В GO-PRIME — до ${LIMITS.prime.savedProfiles}`,
        { reason: "saved_limit", limit, prime: ent.active }
      );
    }

    await ref.set({ savedAtMs: now() });

    return { success: true, saved: true, count: count + 1, limit };
  }

  async function goGetSaved(request) {
    const uid = requireUser(request);

    const [meSnap, savedSnap, ent] = await Promise.all([
      profileRef(uid).get(),
      profileRef(uid).collection("saved").orderBy("savedAtMs", "desc").limit(LIMITS.prime.savedProfiles).get(),
      getEntitlement(uid),
    ]);

    const limit = limitsFor(ent.active).savedProfiles;
    const uids = savedSnap.docs.map((doc) => doc.id);

    if (!meSnap.exists || !uids.length) {
      return { people: [], uids, limit };
    }

    const snaps = await db.getAll(...uids.map((id) => profileRef(id)));
    const group = ageGroup(meSnap.data().age);

    const people = snaps
      .filter((snap) => snap.exists && snap.data().isVisible === true && ageGroup(snap.data().age) === group)
      .map((snap) => toPublic(snap.id, snap.data(), false));

    return { people, uids, limit };
  }

  // ---------- голосования Основателей ----------
  async function goGetPolls(request) {
    const uid = requireUser(request);
    const fSnap = await founderRef(uid).get();

    if (!fSnap.exists) return { founder: false, polls: [] };

    const pollsSnap = await db.collection("polls").where("status", "==", "open").limit(20).get();
    const polls = [];

    for (const doc of pollsSnap.docs) {
      const poll = doc.data();
      const voteSnap = await doc.ref.collection("votes").doc(uid).get();
      const voted = voteSnap.exists ? voteSnap.data().option : "";
      const counts = poll.counts && typeof poll.counts === "object" ? poll.counts : {};

      polls.push({
        id: doc.id,
        title: cleanString(poll.title, 120),
        description: cleanString(poll.description, 400),
        options: (Array.isArray(poll.options) ? poll.options : []).map((o) => ({
          id: String(o.id),
          text: cleanString(o.text, 80),
          // Результаты видны после собственного голоса.
          votes: voted ? Number(counts[o.id]) || 0 : null,
        })),
        voted,
        endsAtMs: asMs(poll.endsAtMs),
      });
    }

    return { founder: true, polls };
  }

  async function goVotePoll(request) {
    const uid = requireUser(request);
    const pollId = cleanString(request.data?.pollId, 100);
    const optionId = cleanString(request.data?.optionId, 40);

    if (!pollId || !optionId) throw new HttpsError("invalid-argument", "Не указан вариант");

    const fSnap = await founderRef(uid).get();

    if (!fSnap.exists) {
      throw new HttpsError("permission-denied", "Голосовать могут только Основатели");
    }

    const pollRef = db.collection("polls").doc(pollId);
    const voteRef = pollRef.collection("votes").doc(uid);

    await db.runTransaction(async (tx) => {
      const [pollSnap, voteSnap] = await Promise.all([tx.get(pollRef), tx.get(voteRef)]);

      if (!pollSnap.exists || pollSnap.data().status !== "open") {
        throw new HttpsError("not-found", "Голосование закрыто");
      }

      const poll = pollSnap.data();

      if (asMs(poll.endsAtMs) && asMs(poll.endsAtMs) < now()) {
        throw new HttpsError("failed-precondition", "Голосование завершено");
      }

      if (!(poll.options || []).some((o) => String(o.id) === optionId)) {
        throw new HttpsError("invalid-argument", "Нет такого варианта");
      }

      if (voteSnap.exists) {
        throw new HttpsError("already-exists", "Ты уже проголосовал");
      }

      tx.set(voteRef, { option: optionId, atMs: now() });
      tx.set(pollRef, { counts: { [optionId]: FieldValue.increment(1) } }, { merge: true });
    });

    await log(uid, "vote", { pollId, optionId });

    return { success: true };
  }

  // ---------- оплата Telegram Stars ----------
  async function goCreatePrimeInvoice(request) {
    const uid = requireUser(request);
    const plan = PLANS[cleanString(request.data?.plan, 20)];

    if (!plan) throw new HttpsError("invalid-argument", "Неизвестный тариф");

    if (!paymentsEnabled() || !telegram) {
      throw new HttpsError(
        "failed-precondition",
        "Оплата GO-PRIME пока не подключена",
        { reason: "payments_disabled" }
      );
    }

    const profSnap = await profileRef(uid).get();

    if (!profSnap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни анкету");
    }

    const link = await telegram.createInvoiceLink({
      title: `GO-PRIME · ${plan.title}`,
      description: "Расширенные возможности GOWEEK: баннеры, оформление, фильтры, статистика и Spotlight.",
      payload: `prime:${plan.id}:${uid}`,
      currency: "XTR",
      prices: [{ label: `GO-PRIME ${plan.title}`, amount: plan.stars }],
    });

    await log(uid, "invoice", { plan: plan.id });

    return { success: true, link };
  }

  const parsePayload = (payload) => {
    const match = /^prime:([a-z]+):(tg_\d+)$/.exec(String(payload || ""));

    if (!match || !PLANS[match[1]]) return null;

    return { plan: PLANS[match[1]], uid: match[2] };
  };

  /**
   * Обработка webhook-обновления Telegram. Подпись webhook проверяет обёртка в index.js.
   * Подписка выдаётся ТОЛЬКО после successful_payment, и один платёж применяется один раз
   * (документ payments/{charge_id} создаётся в той же транзакции, что и продление).
   */
  async function handleTelegramUpdate(update) {
    const pre = update && update.pre_checkout_query;

    if (pre) {
      const parsed = parsePayload(pre.invoice_payload);

      const ok =
        Boolean(parsed) &&
        pre.currency === "XTR" &&
        Number(pre.total_amount) === parsed.plan.stars &&
        parsed.uid === `tg_${pre.from && pre.from.id}`;

      if (telegram) {
        await telegram.answerPreCheckoutQuery(pre.id, ok, ok ? undefined : "Не удалось проверить платёж");
      }

      return { type: "pre_checkout", ok };
    }

    const payment = update && update.message && update.message.successful_payment;

    if (!payment) return { type: "ignored" };

    const chargeId = cleanString(payment.telegram_payment_charge_id, 200);

    if (!chargeId) return { type: "ignored" };

    const parsed = parsePayload(payment.invoice_payload);
    const fromUid = `tg_${update.message.from && update.message.from.id}`;
    const payRef = db.collection("payments").doc(chargeId);

    return db.runTransaction(async (tx) => {
      const paySnap = await tx.get(payRef);

      if (paySnap.exists) return { type: "payment", duplicate: true };

      const valid =
        Boolean(parsed) &&
        payment.currency === "XTR" &&
        Number(payment.total_amount) === parsed.plan.stars &&
        parsed.uid === fromUid;

      if (!valid) {
        tx.set(payRef, { status: "rejected", atMs: now(), payload: cleanString(payment.invoice_payload, 128) });
        logInTx(tx, fromUid, "payment_rejected", { chargeId });

        return { type: "payment", applied: false };
      }

      const [subSnap, profileSnap] = await Promise.all([tx.get(subRef(parsed.uid)), tx.get(profileRef(parsed.uid))]);

      applyGrant(tx, {
        uid: parsed.uid,
        subSnap,
        profileSnap,
        days: parsed.plan.days,
        source: "telegram_stars",
        plan: parsed.plan.id,
      });

      tx.set(payRef, {
        status: "applied",
        uid: parsed.uid,
        plan: parsed.plan.id,
        stars: parsed.plan.stars,
        atMs: now(),
      });

      logInTx(tx, parsed.uid, "payment_applied", { chargeId, plan: parsed.plan.id });

      return { type: "payment", applied: true };
    });
  }

  // При удалении анкеты убираем баннер и статистику. Подписка и номер Основателя остаются:
  // это оплаченные/выданные права аккаунта, их нельзя «обнулить» удалением анкеты.
  async function cleanupForDeletedProfile(uid, profileData) {
    const sel = profileData && profileData.prime;

    if (sel && sel.bannerType === "custom" && sel.bannerPath) {
      await removeStored(sel.bannerPath);
    }

    await db.recursiveDelete(db.collection("profileStats").doc(uid));
    await db.recursiveDelete(db.collection("spotlights").doc(uid));
  }

  // Ограничение на количество фото в анкете: вызывается из goCreatePhotoPost.
  async function assertPhotoSlot(uid) {
    const [{ active, limits }, countSnap] = await Promise.all([
      limitsOfUser(uid),
      profileRef(uid).collection("posts").count().get(),
    ]);

    const count = Number(countSnap.data().count) || 0;

    if (limits.photos !== null && count >= limits.photos) {
      throw new HttpsError(
        "resource-exhausted",
        active
          ? `В анкете может быть до ${limits.photos} фото`
          : `В анкете может быть до ${limits.photos} фото. В GO-PRIME — до ${LIMITS.prime.photos}`,
        { reason: "photo_limit", limit: limits.photos, prime: active }
      );
    }
  }

  return {
    // callable
    goGetPrimeState,
    goClaimFounder,
    goSetPrimeStyle,
    goSetBanner,
    goSavePrimeFilters,
    goActivateSpotlight,
    goTrackImpressions,
    goGetInsights,
    goToggleSaved,
    goGetSaved,
    goGetPolls,
    goVotePoll,
    goCreatePrimeInvoice,
    // для других модулей и скриптов
    handleTelegramUpdate,
    sweepExpired,
    claimFounder,
    grantSubscription,
    cancelSubscription,
    getEntitlement,
    requirePrime,
    assertPhotoSlot,
    cleanupForDeletedProfile,
    trackOpen,
    trackLikeInTx,
  };
}

module.exports = { createPrimeHandlers, primeView, dayKey };
