"use strict";

/**
 * «Хочу гулять» — быстрый сигнал «я свободен прямо сейчас».
 *
 * Новых коллекций нет: сигнал хранится в самом профиле.
 *   profiles/{uid}.walkUntil — до какого момента (мс) человек хочет гулять, 0/нет — не хочет
 *   profiles/{uid}.walkNote  — необязательная короткая пометка («у набережной, в 19:00»)
 * Отклик создаёт обычное совпадение (matches), поэтому дальше работают уже существующие
 * чаты в Telegram, «Совпадения» и отмена через goUnlike. Люди видят друг друга только внутри
 * своей возрастной группы (подростки отдельно от взрослых).
 */

const WALK_DEFAULT_HOURS = 3;
const WALK_MAX_HOURS = 6;
const WALKERS_MAX = 100;

function createWalkHandlers({
  db,
  FieldValue,
  HttpsError,
  requireUser,
  cleanString,
  ageGroup,
  now = Date.now,
}) {
  const visible = (data) => data && data.isVisible === true;
  const walking = (data) => Number(data?.walkUntil) > now();

  async function goSetWalk(request) {
    const uid = requireUser(request);
    const on = request.data?.on !== false;
    const profileRef = db.collection("profiles").doc(uid);
    const snap = await profileRef.get();

    if (!snap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни свою анкету");
    }

    if (!visible(snap.data())) {
      throw new HttpsError("permission-denied", "Твоя анкета сейчас скрыта");
    }

    if (!on) {
      await profileRef.update({ walkUntil: 0, walkNote: "" });
      return { success: true, on: false, walkUntil: 0 };
    }

    const requested = Math.round(Number(request.data?.hours));
    const hours = Number.isFinite(requested)
      ? Math.min(WALK_MAX_HOURS, Math.max(1, requested))
      : WALK_DEFAULT_HOURS;

    const walkUntil = now() + hours * 3600 * 1000;
    const walkNote = cleanString(request.data?.note, 60);

    await profileRef.update({ walkUntil, walkNote });

    return { success: true, on: true, walkUntil };
  }

  async function goGetWalkers(request) {
    const uid = requireUser(request);

    const [meSnap, walkSnap, matchSnap] = await Promise.all([
      db.collection("profiles").doc(uid).get(),
      db.collection("profiles")
        .where("walkUntil", ">", now())
        .limit(WALKERS_MAX)
        .get(),
      db.collection("matches")
        .where("memberUids", "array-contains", uid)
        .limit(500)
        .get(),
    ]);

    if (!meSnap.exists) {
      return { me: { on: false, walkUntil: 0, note: "" }, walkers: [] };
    }

    const me = meSnap.data();
    const group = ageGroup(me.age);

    const matchedUids = new Set(
      matchSnap.docs.flatMap((doc) =>
        (Array.isArray(doc.data().memberUids) ? doc.data().memberUids : [])
          .filter((memberUid) => memberUid !== uid)
      )
    );

    const walkers = walkSnap.docs
      .filter((doc) => doc.id !== uid)
      .filter((doc) => visible(doc.data()) && ageGroup(doc.data().age) === group)
      .map((doc) => {
        const data = doc.data();
        const matched = matchedUids.has(doc.id);

        return {
          uid: doc.id,
          name: data.name || "",
          age: Number(data.age || 0),
          city: data.city || "",
          photoUrl: data.photoUrl || "",
          note: data.walkNote || "",
          until: Number(data.walkUntil),
          matched,
          // Контакт показываем только после отклика и только если человек не скрыл username.
          username:
            matched && data.showUsername !== false && data.tgUsername
              ? data.tgUsername
              : "",
        };
      })
      .sort((a, b) => {
        const mine = String(me.city || "").trim().toLowerCase();
        const sameA = String(a.city).trim().toLowerCase() === mine ? 0 : 1;
        const sameB = String(b.city).trim().toLowerCase() === mine ? 0 : 1;

        return sameA - sameB || b.until - a.until;
      });

    return {
      me: {
        on: walking(me),
        walkUntil: walking(me) ? Number(me.walkUntil) : 0,
        note: walking(me) ? me.walkNote || "" : "",
      },
      walkers,
    };
  }

  async function goRespondWalk(request) {
    const uid = requireUser(request);
    const targetUid = String(request.data?.targetUid || "").trim();

    if (!targetUid.startsWith("tg_") || targetUid === uid) {
      throw new HttpsError("invalid-argument", "Некорректный получатель");
    }

    const senderRef = db.collection("profiles").doc(uid);
    const targetRef = db.collection("profiles").doc(targetUid);
    const outgoingRef = db.collection("swipes").doc(`${uid}_${targetUid}`);
    const sorted = [uid, targetUid].sort();
    const matchRef = db.collection("matches").doc(`${sorted[0]}_${sorted[1]}`);
    const notifToTarget = db.collection("notifications").doc();
    const notifToSender = db.collection("notifications").doc();

    const result = await db.runTransaction(async (tx) => {
      const [sender, target, outgoing, existingMatch] = await Promise.all([
        tx.get(senderRef),
        tx.get(targetRef),
        tx.get(outgoingRef),
        tx.get(matchRef),
      ]);

      if (!sender.exists) {
        throw new HttpsError("failed-precondition", "Сначала заполни свою анкету");
      }

      if (!visible(sender.data())) {
        throw new HttpsError("permission-denied", "Твоя анкета сейчас скрыта");
      }

      if (!target.exists || !visible(target.data()) || !walking(target.data())) {
        throw new HttpsError("failed-precondition", "Человек уже не ищет компанию для прогулки");
      }

      if (ageGroup(target.data().age) !== ageGroup(sender.data().age)) {
        throw new HttpsError("permission-denied", "Эта анкета недоступна");
      }

      if (existingMatch.exists) {
        return { matched: true, created: false };
      }

      const prev = outgoing.exists ? outgoing.data().direction : null;

      tx.set(outgoingRef, {
        fromUid: uid,
        toUid: targetUid,
        direction: "right",
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (prev !== "right") {
        tx.update(targetRef, {
          swipesTotal: FieldValue.increment(prev ? 0 : 1),
          swipesRight: FieldValue.increment(1),
        });
      }

      tx.set(matchRef, {
        memberUids: sorted,
        source: "walk",
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.set(notifToTarget, {
        recipientUid: targetUid,
        type: "match",
        title: "Откликнулись на «Хочу гулять»",
        text: `${sender.data().name || "Участник GO"} хочет погулять с тобой. Контакт уже в «Совпадениях»`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.set(notifToSender, {
        recipientUid: uid,
        type: "match",
        title: "Вы на связи",
        text: `Договорись о прогулке с ${target.data().name || "участником"}. Встречайтесь в людных местах`,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });

      return { matched: true, created: true };
    });

    return { success: true, ...result };
  }

  return { goSetWalk, goGetWalkers, goRespondWalk };
}

module.exports = { createWalkHandlers, WALK_MAX_HOURS };
