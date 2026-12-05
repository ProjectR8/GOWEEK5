"use strict";

/**
 * Проверка ссылки на обложку события или сообщества.
 *
 * Клиент сам загружает картинку в Firebase Storage (covers/{uid}/...), а функции
 * получают только ссылку. Поэтому ссылку обязательно проверяем: принимаем лишь
 * download-URL из Firebase Storage в папке этого же пользователя. Так в событие
 * нельзя подставить чужой сайт, трекер или картинку из чужой папки.
 */

const MAX_URL_LENGTH = 1000;

const makeCoverCleaner = (HttpsError) => (value, uid) => {
  if (value === undefined || value === null || value === "") return "";

  const url = String(value).trim();

  const pattern = new RegExp(
    `^https://firebasestorage\\.googleapis\\.com/v0/b/[a-z0-9._-]+/o/covers%2F${uid}%2F[A-Za-z0-9._%-]+\\?[A-Za-z0-9=&._%-]+$`
  );

  if (url.length > MAX_URL_LENGTH || !pattern.test(url)) {
    throw new HttpsError("invalid-argument", "Некорректная обложка");
  }

  return url;
};

module.exports = { makeCoverCleaner, MAX_URL_LENGTH };
