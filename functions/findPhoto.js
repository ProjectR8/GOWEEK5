"use strict";

/**
 * GO FIND: проверка ссылки на фото вещи.
 * Принимаем только ссылку на файл самого автора в папке findPhotos/{uid}/ нашего Storage.
 * Пустое значение — объявление без фото.
 */
function makeFindPhotoCleaner(HttpsError) {
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return function cleanFindPhoto(value, uid) {
    const url = String(value ?? "").trim();

    if (!url) return "";

    const pattern = new RegExp(
      "^https://firebasestorage\\.googleapis\\.com/v0/b/[a-z0-9._-]+/o/" +
        "findPhotos%2F" + escapeRe(uid) + "%2F[A-Za-z0-9._%-]+" +
        "\\?[A-Za-z0-9=&._%-]+$"
    );

    if (url.length > 1000 || !pattern.test(url)) {
      throw new HttpsError("invalid-argument", "Некорректное фото");
    }

    return url;
  };
}

module.exports = { makeFindPhotoCleaner };
