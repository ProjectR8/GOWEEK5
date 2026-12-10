/** Меню «три точки»: закрывается по тапу в любое место и анимировано в обе стороны. */
import { useEffect, useState, type ReactNode } from 'react';

export function PopMenu({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 180);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open && !mounted) return null;

  return (
    <>
      <div className={`pop-backdrop${open ? '' : ' closing'}`} onClick={onClose} onTouchMove={onClose} aria-hidden="true" />
      <div className={`ep-menu pop-menu${open ? '' : ' closing'}`}>{children}</div>
    </>
  );
}
