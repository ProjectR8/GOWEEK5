import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { deleteObject, getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';

/**
 * GO FIND — клиентский слой. Ничего не делит с остальным API GOWEEK:
 * свои функции (goFind*), своя коллекция на сервере и своя папка в Storage (findPhotos/).
 */

export type FindKind = 'lost' | 'found';
export type FindStatus = 'open' | 'closed' | 'hidden';

export type FindPost = {
  id: string;
  kind: FindKind;
  title: string;
  description: string;
  category: string;
  city: string;
  place: string;
  /** ГГГГ-ММ-ДД */
  date: string;
  photoUrl: string;
  authorName: string;
  status: FindStatus;
  mine: boolean;
  createdAt: number;
};

export const FIND_CATEGORIES = [
  'Телефон и гаджеты',
  'Документы и карты',
  'Ключи',
  'Сумки и рюкзаки',
  'Одежда',
  'Украшения',
  'Питомцы',
  'Другое',
] as const;

export type FindCategory = (typeof FIND_CATEGORIES)[number];

const call = <I, O>(name: string) => (data: I) =>
  httpsCallable<I, O>(getFunctions(getApp(), 'europe-west1'), name)(data).then(
    (result) => result.data
  );

export type FindListParams = {
  kind?: FindKind;
  category?: string;
  q?: string;
  city?: string;
  mine?: boolean;
  before?: number;
};

export const findList = call<
  FindListParams,
  { items: FindPost[]; next?: number; hasMore: boolean }
>('goFindList');

export const findGet = call<{ id: string }, { post: FindPost; contact: string }>('goFindGet');

export type FindCreateInput = {
  kind: FindKind;
  title: string;
  description: string;
  category: string;
  city: string;
  place: string;
  date: string;
  photoUrl?: string;
  showContact: boolean;
};

export const findCreate = call<FindCreateInput, { success: boolean; id: string }>('goFindCreate');

export const findClose = call<{ id: string; reason: 'resolved' | 'other' }, { success: boolean }>(
  'goFindClose'
);

export const findDelete = call<{ id: string }, { success: boolean; photoUrl: string }>(
  'goFindDelete'
);

export const findReport = call<{ id: string }, { success: boolean }>('goFindReport');

// ---------- фото ----------

/** Квадратная вещь на фото: обрезаем по центру до 4:3 и сжимаем — лента остаётся лёгкой. */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Нужен файл-картинка');
  if (file.size > 25 * 1024 * 1024) throw new Error('Файл слишком большой, выбери до 25 МБ');

  let bmp: ImageBitmap;

  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('Не удалось открыть фото. Попробуй JPG или PNG');
  }

  const WIDTH = 1200;
  const ratio = 4 / 3;
  let sw = bmp.width;
  let sh = bmp.height;

  if (sw / sh > ratio) sw = Math.round(sh * ratio);
  else sh = Math.round(sw / ratio);

  const sx = Math.round((bmp.width - sw) / 2);
  const sy = Math.round((bmp.height - sh) / 2);
  const k = Math.min(1, WIDTH / sw);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * k);
  canvas.height = Math.round(sh * k);
  canvas.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bmp.close?.();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85)
  );

  if (!blob) throw new Error('Не удалось подготовить фото');

  return blob;
}

export async function uploadFindPhoto(uid: string, blob: Blob): Promise<string> {
  if (!storage) throw new Error('Хранилище недоступно');

  const imageRef = storageRef(
    storage,
    `findPhotos/${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  );

  const uploaded = await uploadBytes(imageRef, blob, { contentType: 'image/jpeg' });

  return getDownloadURL(uploaded.ref);
}

/** Удаляем файл, который больше не нужен. Не получилось — не страшно. */
export async function dropFindPhoto(url?: string) {
  if (!url || !storage) return;

  try {
    await deleteObject(storageRef(storage, url));
  } catch {
    // файл уже удалён
  }
}

// ---------- мелочи ----------

export const todayIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');

  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function formatFindDate(iso: string) {
  const today = todayIso();

  if (iso === today) return 'Сегодня';

  const y = new Date();
  y.setDate(y.getDate() - 1);
  const p = (n: number) => String(n).padStart(2, '0');

  if (iso === `${y.getFullYear()}-${p(y.getMonth() + 1)}-${p(y.getDate())}`) return 'Вчера';

  const date = new Date(`${iso}T12:00:00`);

  if (Number.isNaN(date.getTime())) return iso;

  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
}
