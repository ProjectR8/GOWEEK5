import { useLayoutEffect, useState } from 'react';

// Private UI preference. The public PrimeView.theme controls a different
// thing (a profile cover) and must never be overwritten by this picker.
export const palettes = [
  { id: 'aurora', title: 'Аврора', chrome: '#0a0613' },
  { id: 'graphite', title: 'Графит', chrome: '#141518' },
  { id: 'lagoon', title: 'Лагуна', chrome: '#041c30' },
  { id: 'sunset', title: 'Закат', chrome: '#2a101c' },
  { id: 'pine', title: 'Хвоя', chrome: '#0b2623' },
  { id: 'onyx', title: 'Оникс', chrome: '#100e0c' },
] as const;
export type Palette = (typeof palettes)[number]['id'];

function read(key: string): Palette {
  try {
    const value = localStorage.getItem(key);
    return palettes.find(p => p.id === value)?.id ?? 'aurora';
  } catch {
    return 'aurora';
  }
}

export function useAppearance(prime: boolean) {
  const account = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  const key = 'go:appearance:v1:' + (account ?? 'device');
  const [choice, setChoice] = useState(() => ({ key, id: read(key) }));
  const [temporary, setTemporary] = useState(false);
  const preferred = choice.key === key ? choice.id : read(key);
  // Only the authenticated profile grants access. Never overwrite the
  // preference while waiting for the initial profile or a renewal.
  const current = preferred === 'onyx' && !prime ? 'aurora' : preferred;
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.palette = current;
    const color = palettes.find(p => p.id === current)!.chrome;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    const tg = window.Telegram?.WebApp;
    try { tg?.setHeaderColor?.(color); } catch { /* Older clients only accept named colors. */ }
    try { tg?.setBackgroundColor?.(color); } catch { /* Optional Telegram chrome. */ }
  }, [current]);

  function choose(id: Palette) {
    if (id === 'onyx' && !prime) return;
    setChoice({ key, id });
    try {
      localStorage.setItem(key, id);
      setTemporary(false);
    } catch { setTemporary(true); }
  }
  return { current, prime, choose, temporary };
}

export type Appearance = ReturnType<typeof useAppearance>;
