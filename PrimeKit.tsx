import type { CSSProperties, ReactNode } from 'react';
import { Lock } from 'lucide-react';
import type { PrimeBanner } from './goApi';
import { BANNERS, founderLabel } from './primeConfig';

type BadgeSource = { active: boolean; founderNo: number } | undefined | null;

// Shared transparent render for profile badges and GO-PRIME.
export function PrimeMark({ size = 12 }: { size?: number }) {
  return (
    <img className="prime-mark" width={size} height={size} alt="" draggable={false}
      src={import.meta.env.BASE_URL + 'winter/prism.webp'} />
  );
}

/**
 * Значок рядом с именем. compact — только знак (для списков и карточек),
 * иначе со словом. Основатель получает отдельный значок с номером, он остаётся навсегда.
 */
export function PrimeBadge({
  prime,
  compact = false,
}: {
  prime: BadgeSource;
  compact?: boolean;
}) {
  if (!prime || (!prime.active && !prime.founderNo)) return null;

  return (
    <span className="prime-badges">
      {prime.active && (
        <span
          className={`pbadge pbadge-prime${compact ? ' compact' : ''}`}
          role="img"
          aria-label="GO-PRIME"
          title="GO-PRIME"
        >
          <PrimeMark size={compact ? 15 : 17} />
          {!compact && <b>PRIME</b>}
        </span>
      )}

      {prime.founderNo > 0 && (
        <span
          className={`pbadge pbadge-founder${compact ? ' compact' : ''}`}
          role="img"
          aria-label={`FOUNDING MEMBER №${founderLabel(prime.founderNo)}`}
          title={`FOUNDING MEMBER №${founderLabel(prime.founderNo)}`}
        >
          <PrimeMark size={compact ? 11 : 12} />
          <b>{compact ? founderLabel(prime.founderNo) : `FOUNDER ${founderLabel(prime.founderNo)}`}</b>
        </span>
      )}
    </span>
  );
}

// Класс рамки для аватара или карточки. Применяется вместе с основными классами элемента.
export function frameClass(prime: { frame: string } | undefined | null) {
  return prime && prime.frame && prime.frame !== 'none'
    ? ` pframe pframe-${prime.frame}`
    : '';
}

// Баннер профиля. Картинка грузится лениво и только когда баннер реально показывается.
export function ProfileBanner({
  banner,
  decor = 'none',
  children,
}: {
  banner: PrimeBanner | null;
  decor?: string;
  children?: ReactNode;
}) {
  if (!banner) return null;

  const style: CSSProperties | undefined =
    banner.type === 'preset' && BANNERS[banner.preset]
      ? { background: BANNERS[banner.preset].css }
      : undefined;

  return (
    <div className="pbanner" style={style}>
      {banner.type === 'custom' && banner.url && (
        <img src={banner.url} alt="" loading="lazy" decoding="async" draggable={false} />
      )}

      {decor !== 'none' && <i className={`pdecor pdecor-${decor}`} aria-hidden="true" />}

      <span className="pbanner-shine" aria-hidden="true" />

      {children}
    </div>
  );
}

/**
 * Мягкая подсказка вместо блокировки: объясняет преимущество и ведёт на страницу GO-PRIME.
 * Не закрывает экран и не прерывает текущее действие.
 */
export function PrimeHint({
  title,
  text,
  onOpenPrime,
}: {
  title: string;
  text: string;
  onOpenPrime: () => void;
}) {
  return (
    <div className="prime-hint" role="note">
      <span className="prime-hint-icon">
        <Lock size={14} />
      </span>

      <span className="prime-hint-text">
        <b>{title}</b>
        <small>{text}</small>
      </span>

      <button type="button" className="prime-hint-link" onClick={onOpenPrime}>
        Что такое GO-PRIME
      </button>
    </div>
  );
}

/**
 * Единый компонент проверки доступа к функциям PRIME.
 * Если подписка активна — показывает содержимое, иначе — аккуратное объяснение.
 * Это только оформление интерфейса: сервер проверяет подписку независимо.
 */
export function PrimeGate({
  active,
  title,
  text,
  onOpenPrime,
  children,
}: {
  active: boolean;
  title: string;
  text: string;
  onOpenPrime: () => void;
  children: ReactNode;
}) {
  if (active) return <>{children}</>;

  return <PrimeHint title={title} text={text} onOpenPrime={onOpenPrime} />;
}

// Имя с возрастом и значком — одинаково выглядит в карточках, списках и профиле.
export function NameLine({
  name,
  age,
  prime,
  compact = false,
}: {
  name: string;
  age?: number;
  prime: BadgeSource;
  compact?: boolean;
}) {
  return (
    <span className="name-line">
      <span className="name-line-text">
        {name}
        {age ? `, ${age}` : ''}
      </span>
      <PrimeBadge prime={prime} compact={compact} />
    </span>
  );
}

// Знак основателя: корона. Рисуется в SVG.
function FounderMark({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 19H5Z" fill="currentColor" />
      <rect x="5" y="20" width="14" height="2" rx="1" fill="currentColor" opacity=".7" />
    </svg>
  );
}

// Фирменный знак: огранённый кристалл. Рисуется в SVG, без внешних картинок.
export function ProfilePrimeMark({ size = 12 }: { size?: number }) {
  return (
    <svg
      className="prime-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 2 21 9 12 22 3 9Z" fill="currentColor" opacity=".92" />
      <path d="M3 9h18M12 2 8 9l4 13 4-13-4-7" fill="none" stroke="rgba(10,6,19,.55)" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Имя в шапке профиля: значок основателя слева, значок PRIME справа,
 * имя остаётся по центру и не сдвигается. Только знаки, без текста; по нажатию — подсказка.
 */
export function ProfileNameLine({
  name,
  age,
  prime,
  onHint,
}: {
  name: string;
  age?: number;
  prime: { active: boolean; founderNo: number } | undefined | null;
  onHint?: (text: string) => void;
}) {
  const founder = Boolean(prime && prime.founderNo > 0);
  const active = Boolean(prime && prime.active);
  const founderText = founder ? `FOUNDING MEMBER №${founderLabel(prime!.founderNo)}` : '';

  return (
    <span className="pf-nameline">
      <span className="pf-medal-slot">
        {founder && (
          <button
            type="button"
            className="pf-medal pf-medal-founder"
            aria-label={founderText}
            title={founderText}
            onClick={() => onHint?.(founderText)}
          >
            <FounderMark />
          </button>
        )}
      </span>
      <span className={name.length > 18 ? 'pf-nameline-text long' : 'pf-nameline-text'}>
        <bdi>{name}</bdi>{age ? `,\u00a0${age}` : ''}
      </span>
      <span className="pf-medal-slot">
        {active && (
          <button
            type="button"
            className="pf-medal pf-medal-prime"
            aria-label="GO-PRIME"
            title="GO-PRIME"
            onClick={() => onHint?.('GO-PRIME активен')}
          >
            <ProfilePrimeMark size={14} />
          </button>
        )}
      </span>
    </span>
  );
}
