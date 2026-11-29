"use strict";

/**
 * Пуши в Telegram: каждое новое уведомление (совпадение, штамп, отклик на прогулку)
 * дополнительно уходит человеку сообщением от бота с кнопкой «Открыть GOWEEK».
 *
 * Ограничение Telegram: бот может писать только тем, кто уже запускал бота
 * (нажал Start или открыл Mini App через него). Остальным Telegram вернёт 403 —
 * это не ошибка, пуш просто не доставляется, а уведомление остаётся внутри приложения.
 * Человек может отключить пуши: profiles/{uid}.pushEnabled === false.
 */

const TELEGRAM_API = "https://api.telegram.org";

function chatIdOf(uid) {
  const match = /^tg_(\d{1,20})$/.exec(String(uid || ""));

  return match ? match[1] : null;
}

function messageText(notification) {
  const title = String(notification.title || "").trim();
  const text = String(notification.text || "").trim();

  return [title, text].filter(Boolean).join("\n").slice(0, 1000);
}

function createPushHandlers({
  db,
  HttpsError,
  requireUser,
  getToken,
  appUrl,
  fetchImpl = (...args) => fetch(...args),
  log = () => undefined,
}) {
  // Возвращает true, если Telegram принял сообщение. Никогда не бросает исключений:
  // сбой пуша не должен ломать ни обработку триггера, ни повторные попытки.
  async function handleNotification(notification) {
    try {
      if (!notification || notification.read === true) return false;

      const chatId = chatIdOf(notification.recipientUid);
      const text = notification.title || notification.text ? messageText(notification) : "";

      if (!chatId || !text) return false;

      const profileSnap = await db
        .collection("profiles")
        .doc(notification.recipientUid)
        .get();

      if (profileSnap.exists && profileSnap.data().pushEnabled === false) {
        return false;
      }

      const token = String(getToken() || "").trim();

      if (!token) return false;

      const response = await fetchImpl(`${TELEGRAM_API}/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: [[{ text: "Открыть GOWEEK", web_app: { url: appUrl } }]],
          },
        }),
      });

      if (!response.ok) {
        // 403 — человек не запускал бота или заблокировал его: это нормально.
        log(`push skipped: telegram answered ${response.status}`);
        return false;
      }

      return true;
    } catch (error) {
      log(`push failed: ${error && error.message}`);
      return false;
    }
  }

  async function goSetPush(request) {
    const uid = requireUser(request);
    const enabled = request.data?.enabled !== false;
    const ref = db.collection("profiles").doc(uid);
    const snap = await ref.get();

    if (!snap.exists) {
      throw new HttpsError("failed-precondition", "Сначала заполни свою анкету");
    }

    await ref.update({ pushEnabled: enabled });

    return { success: true, enabled };
  }

  return { handleNotification, goSetPush };
}

module.exports = { createPushHandlers, chatIdOf, messageText };
