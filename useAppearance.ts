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

const defaultPalette: Palette = 'graphite';

function read(key: string): Palette {
  try {
    const value = localStorage.getItem(key);
    return palettes.find(p => p.id === value)?.id ?? defaultPalette;
  } catch {
    return defaultPalette;
  }
}

function readGlass(key: string) {
  try {
    return localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

export function useAppearance(prime: boolean) {
  const account = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  const key = 'go:appearance:v1:' + (account ?? 'device');
  const glassKey = 'go:liquid-glass:v1:' + (account ?? 'device');
  const [material, setMaterial] = useState(() => ({
    key: glassKey, enabled: readGlass(glassKey), temporary: false,
  }));
  const glass = material.key === glassKey ? material.enabled : readGlass(glassKey);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-flat', !glass);
    return () => root.removeAttribute('data-flat');
  }, [glass]);

  function toggleGlass() {
    let saved = true;
    try {
      localStorage.setItem(glassKey, glass ? 'off' : 'on');
    } catch { saved = false; }
    setMaterial({ key: glassKey, enabled: !glass, temporary: !saved });
  }

  const [choice, setChoice] = useState(() => ({ key, id: read(key) }));
  const [temporary, setTemporary] = useState(false);
  const preferred = choice.key === key ? choice.id : read(key);
  // Only the authenticated profile grants access. Never overwrite the
  // preference while waiting for the initial profile or a renewal.
  const current = preferred === 'onyx' && !prime ? defaultPalette : preferred;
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
  return { current, prime, choose, temporary, glass, toggleGlass,
    glassTemporary: material.key === glassKey && material.temporary };
}

export type Appearance = ReturnType<typeof useAppearance>;
