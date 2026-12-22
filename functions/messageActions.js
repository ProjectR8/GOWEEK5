"use strict";

const messageRef = (room, seq) => room.collection("messages").doc(String(seq).padStart(10, "0"));

async function replyFields(tx, room, seq, HttpsError) {
  if (seq == null) return {};
  if (!Number.isSafeInteger(seq) || seq < 1) throw new HttpsError("invalid-argument", "Некорректный ответ");
  const source = await tx.get(messageRef(room, seq));
  if (!source.exists || source.data().deleted) throw new HttpsError("failed-precondition", "Сообщение уже удалено");
  // Never save a second copy of the quoted text.
  return { replyTo: seq };
}

function messageFields(data) {
  return {
    ...(data.replyTo && { replyTo: data.replyTo }),
    ...(data.revision && { revision: data.revision }),
    ...(data.deleted ? { deleted: true } : data.edited ? { edited: true } : {}),
  };
}

// A separate cursor lets edits reach readers even when msgSeq hasn't moved.
// A quiet poll needs only the existing room read.
async function updates(room, meta, cursor, serialize) {
  const revision = meta.revision || 0;
  const state = { revision, pinnedSeq: meta.pinnedSeq || 0 };
  if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor >= revision) return state;
  const page = await room.collection("messages").where("revision", ">", cursor)
    .orderBy("revision").limit(50).get();
  const changes = page.docs.map(doc => serialize(doc.data(), meta));
  if (changes.length === 50) state.revision = changes[49].revision;
  return { ...state, changes, moreChanges: state.revision < revision };
}

function createMutation({ db, HttpsError, requireUser, access, cleanMessageText, publicMessage, eventRoom }) {
  return async request => {
    const uid = requireUser(request);
    const { seq, action, text, expectedRevision } = request.data || {};
    if (!Number.isSafeInteger(seq) || seq < 1 || !["edit","delete","pin","unpin"].includes(action)) {
      throw new HttpsError("invalid-argument", "Некорректное действие");
    }
    return db.runTransaction(async tx => {
      const { room, meta } = await access(tx, uid, request);
      const ref = messageRef(room, seq);
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data().deleted) throw new HttpsError("failed-precondition", "Сообщение удалено");
      const original = snap.data();
      let pinnedSeq = meta.pinnedSeq || 0;
      if (action === "pin" || action === "unpin") {
        if (!eventRoom || meta.createdBy !== uid) throw new HttpsError("permission-denied", "Только организатор");
        if (action === "unpin" && pinnedSeq !== seq) throw new HttpsError("aborted", "Закрепление изменилось");
        pinnedSeq = action === "pin" ? seq : 0;
        tx.update(room, { pinnedSeq });
        return { pinnedSeq };
      }
      if (original.uid !== uid) throw new HttpsError("permission-denied", "Это чужое сообщение");
      if (action === "edit" && expectedRevision !== (original.revision || 0)) {
        throw new HttpsError("aborted", "Сообщение уже изменено");
      }
      const revision = (meta.revision || 0) + 1;
      const patch = action === "delete"
        ? { text: "", deleted: true, replyTo: null, revision }
        : { text: cleanMessageText(text), edited: true, revision };
      if (patch.deleted && pinnedSeq === seq) pinnedSeq = 0;
      tx.update(ref, patch);
      tx.update(room, { revision, pinnedSeq });
      if (eventRoom && original.clientId) {
        // Older event sends cached a full message for retries. Drop that stale copy.
        tx.set(room.collection("msgDedupe").doc(uid + "_" + original.clientId), { seq });
      }
      return { pinnedSeq, message: publicMessage({ ...original, ...patch }, meta) };
    });
  };
}

module.exports = { createMutation, updates, messageFields, replyFields };
