import { APP_LINKS } from './links';

/**
 * Ссылки-приглашения: https://t.me/бот/приложение?startapp=e_<id>
 *   e_ — событие, c_ — клуб, u_ — профиль.
 * Telegram передаёт значение в start_param при открытии мини-приложения.
 */
export type ShareKind = 'event' | 'club' | 'user';

const PREFIX: Record<ShareKind, string> = { event: 'e_', club: 'c_', user: 'u_' };
const validId = (kind:ShareKind,id:string) => kind==='user'
  ? /^tg_[1-9]\d{0,15}$/.test(id)
  : /^[A-Za-z0-9_-]{1,64}$/.test(id)&&!/^__.*__$/.test(id);

export function buildShareLink(kind: ShareKind, id: string): string | null {
  const base = APP_LINKS.miniApp.trim().replace(/\/+$/, '');
  if (!base || !validId(kind,id)) return null;
  return `${base}?startapp=${PREFIX[kind]}${id}`;
}

export type DeepLink = { kind: ShareKind; id: string } | null;

export function readStartParam(): DeepLink {
  let raw = '';

  try {
    const tg = (window as unknown as {
      Telegram?: { WebApp?: { initDataUnsafe?: { start_param?: string } } };
    }).Telegram?.WebApp;
    raw = tg?.initDataUnsafe?.start_param || '';

    if (!raw) {
      const params = new URLSearchParams([window.location.search.slice(1),window.location.hash.slice(1)].filter(Boolean).join('&'));
      raw = params.get('tgWebAppStartParam') || params.get('startapp') || '';
    }
  } catch {
    return null;
  }

  for (const kind of Object.keys(PREFIX) as ShareKind[]) {
    if (raw.startsWith(PREFIX[kind])) {
      const id = raw.slice(PREFIX[kind].length);
      if (validId(kind,id)) return { kind, id };
    }
  }

  return null;
}

export type ShareResult = 'shared' | 'copied' | 'unset' | 'cancelled';

/** Открывает выбор чата в Telegram; вне Telegram — системное окно или копирование. */
export async function shareLink(kind: ShareKind, id: string, text: string): Promise<ShareResult> {
  const link = buildShareLink(kind, id);
  if (!link) return 'unset';

  const tg = (window as unknown as {
    Telegram?: { WebApp?: { openTelegramLink?: (url: string) => void } };
  }).Telegram?.WebApp;

  try {
    if (tg?.openTelegramLink && (tg as {initData?:string}).initData) {
      tg.openTelegramLink(
        `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`
      );
      return 'shared';
    }

    if (navigator.share) {
      await navigator.share({ text, url: link });
      return 'shared';
    }

    await navigator.clipboard.writeText(`${text}\n${link}`);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}
