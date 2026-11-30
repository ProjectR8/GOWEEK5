"use strict";

/**
 * Администрирование GO-PRIME из Google Cloud Shell (права берутся из окружения проекта).
 *
 *   cd ~/GOWEEK5/functions && npm install
 *   node scripts/primeAdmin.js backfill-founders      # выдать номера уже зарегистрированным по порядку регистрации
 *   node scripts/primeAdmin.js status                 # сколько мест занято
 *   node scripts/primeAdmin.js grant tg_123456 30     # выдать/продлить Prime на 30 дней (источник: admin)
 *   node scripts/primeAdmin.js revoke tg_123456       # отменить подписку (status: cancelled)
 *   node scripts/primeAdmin.js poll "Заголовок" "Вариант 1|Вариант 2|Вариант 3" [описание]
 *   node scripts/primeAdmin.js close-poll <pollId>
 *   node scripts/primeAdmin.js sweep                  # перевести просроченные подписки в expired
 *
 * Номера Основателей выдаёт тот же транзакционный код, что и приложение,
 * поэтому скрипт можно запускать повторно — дублей и лишних номеров не будет.
 */

const admin = require("firebase-admin");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { createPrimeHandlers } = require("../goPrime");
const { FOUNDERS } = require("../primeConfig");

// Должно совпадать с DB_ID в index.js.
const DB_ID = "goweek55";

class HttpsError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

admin.initializeApp();

const db = getFirestore(admin.app(), DB_ID);
db.settings({ ignoreUndefinedProperties: true });

const prime = createPrimeHandlers({
  db,
  FieldValue,
  HttpsError,
  requireUser: (request) => request.auth.uid,
  cleanString: (value, max) => String(value ?? "").trim().slice(0, max),
  ageGroup: (age) => (Number(age) < 18 ? 0 : 1),
  toPublic: (id) => ({ uid: id }),
  isOwnProfileStorageUrl: () => false,
  storageApi: { getMetadata: async () => ({}), remove: async () => undefined },
});

async function backfillFounders() {
  const snap = await db.collection("profiles").where("isVisible", "==", true).get();

  // Порядок — по дате создания аккаунта в Firebase Auth, чтобы 001 получил самый ранний.
  const rows = [];

  for (const doc of snap.docs) {
    let created = 0;

    try {
      const user = await admin.auth().getUser(doc.id);
      created = Date.parse(user.metadata.creationTime) || 0;
    } catch (_) {
      created = Number.MAX_SAFE_INTEGER;
    }

    rows.push({ uid: doc.id, name: doc.data().name || "", created });
  }

  rows.sort((a, b) => a.created - b.created);

  for (const row of rows) {
    const result = await prime.claimFounder(row.uid);

    if (result.granted) console.log(`№${String(result.number).padStart(3, "0")}  ${row.uid}  ${row.name}`);
    else if (result.already) console.log(`уже есть №${result.number}  ${row.uid}`);
    else console.log(`пропуск (${result.reason})  ${row.uid}`);

    if (result.reason === "full") break;
  }
}

async function status() {
  const counter = await db.collection("founderMeta").doc("counter").get();
  const taken = counter.exists ? Number(counter.data().count) || 0 : 0;

  console.log(`FOUNDERS: занято ${taken} из ${FOUNDERS.max}`);

  const active = await db.collection("subscriptions").where("status", "==", "active").get();

  console.log(`Активных подписок: ${active.size}`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  switch (command) {
    case "backfill-founders":
      await backfillFounders();
      break;

    case "status":
      await status();
      break;

    case "grant": {
      const [uid, days] = args;
      const result = await prime.grantSubscription({ uid, days: Number(days), source: "admin", plan: "manual", reason: "admin script" });

      console.log("Prime до", new Date(result.endsAtMs).toISOString());
      break;
    }

    case "revoke":
      await prime.cancelSubscription(args[0], "admin script");
      console.log("Подписка отменена");
      break;

    case "poll": {
      const [title, options, description = ""] = args;
      const list = String(options || "").split("|").map((text) => text.trim()).filter(Boolean);

      if (!title || list.length < 2) throw new Error('Нужно: poll "Заголовок" "Вариант 1|Вариант 2"');

      const ref = db.collection("polls").doc();

      await ref.set({
        title,
        description,
        status: "open",
        options: list.map((text, i) => ({ id: `o${i + 1}`, text })),
        counts: {},
        createdAtMs: Date.now(),
      });

      console.log("Создано голосование", ref.id);
      break;
    }

    case "close-poll":
      await db.collection("polls").doc(args[0]).set({ status: "closed" }, { merge: true });
      console.log("Голосование закрыто");
      break;

    case "sweep":
      console.log(await prime.sweepExpired());
      break;

    default:
      console.log("Команды: backfill-founders | status | grant <uid> <days> | revoke <uid> | poll | close-poll | sweep");
  }
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
