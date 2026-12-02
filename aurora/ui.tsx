import type { ButtonHTMLAttributes, ReactNode } from 'react';

type GlassIconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Обязателен: у иконки нет текста. */
  label: string;
  children: ReactNode;
  tone?: 'frost' | 'crystal' | 'dark';
  size?: 'sm' | 'md';
  dot?: boolean;
};

/**
 * Компактная стеклянная кнопка-иконка. Визуально 36–40px,
 * интерактивная область — 44×44 (через ::after в aurora/controls.css).
 */
export function GlassIconButton({
  label,
  children,
  tone = 'frost',
  size = 'md',
  dot,
  className = '',
  type = 'button',
  ...rest
}: GlassIconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={`g-icon g-${tone} g-${size} ${className}`.trim()}
      {...rest}
    >
      {children}
      {dot && <i className="g-icon-dot" />}
    </button>
  );
}

/** Подпись раздела: заголовок + необязательное компактное действие справа. */
export function SectionHead({
  title,
  action,
}: {
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="au-head">
      <h2>{title}</h2>
      {action}
    </div>
  );
}
