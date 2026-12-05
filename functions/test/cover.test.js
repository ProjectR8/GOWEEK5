"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { makeCoverCleaner } = require("../cover");
const { HttpsError } = require("./fakeDb");

const clean = makeCoverCleaner(HttpsError);

const good =
  "https://firebasestorage.googleapis.com/v0/b/proj.firebasestorage.app/o/covers%2Ftg_1%2F1700000000-ab12.jpg?alt=media&token=abc-123";

test("пустая обложка — это «без обложки»", () => {
  assert.equal(clean("", "tg_1"), "");
  assert.equal(clean(undefined, "tg_1"), "");
  assert.equal(clean(null, "tg_1"), "");
});

test("своя ссылка из Storage принимается", () => {
  assert.equal(clean(good, "tg_1"), good);
});

test("чужая папка, чужой сайт и мусор отклоняются", () => {
  assert.throws(() => clean(good, "tg_2"), /обложка/i);
  assert.throws(() => clean("https://evil.example/x.jpg", "tg_1"), /обложка/i);
  assert.throws(() => clean(good.replace("covers%2Ftg_1", "profilePhotos%2Ftg_1"), "tg_1"));
  assert.throws(() => clean("javascript:alert(1)", "tg_1"));
  assert.throws(() => clean(good + "x".repeat(1100), "tg_1"));
});
