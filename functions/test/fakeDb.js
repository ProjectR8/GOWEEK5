"use strict";

// ---------- in-memory Firestore ----------

class Ts {
  constructor(ms) { this.ms = ms; }
  toMillis() { return this.ms; }
}

const SERVER_TS = { __serverTs: true };
const FieldValue = {
  serverTimestamp: () => SERVER_TS,
  increment: (n) => ({ __inc: n }),
};

// Глубокое слияние для set(..., { merge: true }): поддерживает вложенные объекты и increment.
const mergeDeep = (current, patch, now) => {
  const out = { ...(current || {}) };

  for (const [key, value] of Object.entries(patch)) {
    if (value && value.__inc !== undefined) {
      out[key] = Number(out[key] || 0) + value.__inc;
    } else if (
      value && typeof value === "object" && !Array.isArray(value) &&
      !(value instanceof Ts) && value !== SERVER_TS
    ) {
      out[key] = mergeDeep(out[key] && typeof out[key] === "object" ? out[key] : {}, value, now);
    } else {
      out[key] = resolve(value, now);
    }
  }

  return out;
};

const resolve = (value, now) => {
  if (value === SERVER_TS) return new Ts(now);
  if (Array.isArray(value)) return value.map((v) => resolve(v, now));
  if (value && typeof value === "object" && !(value instanceof Ts)) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, resolve(v, now)])
    );
  }
  return value;
};

// structuredClone теряет прототип Ts (toMillis), поэтому копируем вручную.
const clone = (v) => {
  if (v instanceof Ts) return new Ts(v.ms);
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)]));
  }
  return v;
};

function createFakeDb() {
  const docs = new Map();      // path -> data
  const versions = new Map();  // path -> number
  let clock = 1_000_000;
  let auto = 0;

  const now = () => { clock += 1; return clock; };
  const bump = (path) => versions.set(path, (versions.get(path) || 0) + 1);
  const version = (path) => versions.get(path) || 0;

  const snapOf = (path) => ({
    id: path.split("/").pop(),
    exists: docs.has(path),
    ref: docRef(path),
    data: () => clone(docs.get(path)),
  });

  const writeSet = (path, data, opts) => {
    const resolved = resolve(data, clock);
    docs.set(
      path,
      opts && opts.merge ? mergeDeep(docs.get(path), data, clock) : resolved
    );
    bump(path);
  };
  const writeUpdate = (path, data) => {
    if (!docs.has(path)) throw new Error(`NOT_FOUND: ${path}`);
    const current = docs.get(path);
    const next = { ...current };
    for (const [key, value] of Object.entries(data)) {
      next[key] = value && value.__inc !== undefined
        ? Number(current[key] || 0) + value.__inc
        : resolve(value, clock);
    }
    docs.set(path, next);
    bump(path);
  };
  const writeDelete = (path) => { docs.delete(path); bump(path); };

  function matchesQuery(path, parent, q) {
    const prefix = `${parent}/`;
    if (!path.startsWith(prefix) || path.slice(prefix.length).includes("/")) return false;
    const data = docs.get(path);
    return q.filters.every(([f, op, v]) => {
      const x = data[f];
      if (op === "==") return x === v;
      if (op === ">") return typeof x === typeof v && x > v;
      if (op === "<") return typeof x === typeof v && x < v;
      if (op === "array-contains") return Array.isArray(x) && x.includes(v);
      throw new Error(`op ${op}`);
    });
  }

  function runQuery(q) {
    let rows = [...docs.keys()].filter((p) => matchesQuery(p, q.parent, q));
    for (const [f, dir] of [...q.orders].reverse()) {
      rows.sort((a, b) => {
        const x = docs.get(a)[f], y = docs.get(b)[f];
        return (x < y ? -1 : x > y ? 1 : 0) * (dir === "desc" ? -1 : 1);
      });
    }
    if (q.max != null) rows = rows.slice(0, q.max);
    return rows;
  }

  function makeQuery(parent, state = { filters: [], orders: [], max: null }) {
    const q = { parent, ...state };
    return {
      __query: q,
      where: (f, op, v) => makeQuery(parent, { ...state, filters: [...state.filters, [f, op, v]] }),
      orderBy: (f, dir = "asc") => makeQuery(parent, { ...state, orders: [...state.orders, [f, dir]] }),
      limit: (n) => makeQuery(parent, { ...state, max: n }),
      get: async () => {
        const paths = runQuery(q);
        return { docs: paths.map(snapOf), size: paths.length };
      },
      count: () => ({ get: async () => ({ data: () => ({ count: runQuery(q).length }) }) }),
    };
  }

  function collectionRef(path) {
    const query = makeQuery(path);
    return {
      ...query,
      path,
      doc: (id) => docRef(`${path}/${id || `auto${++auto}`}`),
    };
  }

  function docRef(path) {
    return {
      path,
      id: path.split("/").pop(),
      collection: (name) => collectionRef(`${path}/${name}`),
      get: async () => snapOf(path),
      create: async (data) => {
        if (docs.has(path)) {
          const e = new Error(`ALREADY_EXISTS: ${path}`);
          e.code = 6;
          throw e;
        }
        now();
        writeSet(path, data);
      },
      set: async (data, opts) => { now(); writeSet(path, data, opts); },
      update: async (data) => { now(); writeUpdate(path, data); },
      delete: async () => { now(); writeDelete(path); },
    };
  }

  const db = {
    collection: (name) => collectionRef(name),
    getAll: async (...refs) => refs.map((r) => snapOf(r.path)),
    batch() {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push(() => writeSet(ref.path, data, opts)),
        update: (ref, data) => ops.push(() => writeUpdate(ref.path, data)),
        delete: (ref) => ops.push(() => writeDelete(ref.path)),
        commit: async () => { now(); ops.forEach((op) => op()); },
      };
    },
    async recursiveDelete(ref) {
      const prefix = `${ref.path}/`;
      for (const path of [...docs.keys()]) {
        if (path.startsWith(prefix) || path === ref.path) writeDelete(path);
      }
    },
    // Оптимистичные транзакции: если за время работы изменился прочитанный документ — повтор.
    async runTransaction(fn) {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const reads = new Map();
        const writes = [];
        let wrote = false;

        const tx = {
          get: async (target) => {
            if (wrote) throw new Error("reads after writes in transaction");
            await Promise.resolve(); // отдаём управление: даём конкурентным транзакциям вклиниться
            if (target.__query) {
              const paths = runQuery(target.__query);
              paths.forEach((p) => reads.set(p, version(p)));
              reads.set(`${target.__query.parent}/*`, paths.length);
              return { docs: paths.map(snapOf) };
            }
            reads.set(target.path, version(target.path));
            return snapOf(target.path);
          },
          set: (ref, data, opts) => { wrote = true; writes.push(() => writeSet(ref.path, data, opts)); },
          update: (ref, data) => { wrote = true; writes.push(() => writeUpdate(ref.path, data)); },
          delete: (ref) => { wrote = true; writes.push(() => writeDelete(ref.path)); },
        };

        const result = await fn(tx);

        const conflict = [...reads.entries()].some(
          ([p, v]) => !p.endsWith("/*") && version(p) !== v
        );
        if (conflict) continue;

        now();
        writes.forEach((w) => w());
        return result;
      }
      throw new Error("transaction aborted: too much contention");
    },
  };

  return { db, docs, now: () => clock, tick: (ms) => { clock += ms; }, setClock: (v) => { clock = v; } };
}

class HttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}


module.exports = { Ts, FieldValue, createFakeDb, HttpsError };
