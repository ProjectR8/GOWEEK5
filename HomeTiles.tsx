/**
 * Миниатюры для двух главных кнопок под колесом: «Хочу гулять» и «Глобальный чат».
 * Лёгкая анимация: переливающийся блик идёт по силуэту, детали чуть «дышат».
 * Только transform/opacity; при reduced-motion и в lite-режиме всё стоит на месте.
 */

const PEOPLE = (
  <>
    <circle cx="41" cy="17" r="7" />
    <path d="M28 47C28 38 33 33 41 33C49 33 54 38 54 47Z" />
    <circle cx="22" cy="28" r="7.5" />
    <path d="M7 58C7 47 13 42 22 42C31 42 37 47 37 58Z" />
  </>
);

export function WalkArt() {
  return (
    <svg className="quick-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="wk-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e6dbff" />
          <stop offset="1" stopColor="#9d86f5" />
        </linearGradient>
        <linearGradient id="wk-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="wk-clip">{PEOPLE}</clipPath>
      </defs>

      <g fill="url(#wk-fill)">{PEOPLE}</g>

      <g clipPath="url(#wk-clip)">
        <rect className="qa-shine" x="-30" y="0" width="22" height="64" fill="url(#wk-shine)" transform="skewX(-18)" />
      </g>

      <g className="wk-pin">
        <path
          d="M49 37a8 8 0 0 1 8 8c0 6-8 14-8 14s-8-8-8-14a8 8 0 0 1 8-8z"
          fill="#8b5cf6"
          stroke="#1a1245"
          strokeWidth="2.4"
        />
        <circle cx="49" cy="45" r="2.8" fill="#1a1245" />
      </g>

      <g stroke="#c9b8ff" strokeWidth="2.6" strokeLinecap="round">
        <path className="qa-spark s1" d="M6 14l4 3" />
        <path className="qa-spark s2" d="M15 6l2 5" />
      </g>
    </svg>
  );
}

export function ChatArt() {
  return (
    <svg className="quick-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ct-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e6dbff" />
          <stop offset="1" stopColor="#9d86f5" />
        </linearGradient>
      </defs>

      <g fill="none" stroke="url(#ct-fill)" strokeWidth="3" strokeLinecap="round">
        <circle cx="28" cy="30" r="20" />
        <ellipse className="ct-meridian" cx="28" cy="30" rx="9" ry="20" />
        <path d="M8 30H48" />
        <path d="M12 19Q28 24 44 19" />
        <path d="M12 41Q28 36 44 41" />
      </g>

      <g className="ct-bubble">
        <path
          d="M42 36H52a8 8 0 0 1 8 8V47a8 8 0 0 1-8 8H50L55 61L44 55H42a8 8 0 0 1-8-8V44a8 8 0 0 1 8-8Z"
          fill="#8b5cf6"
          stroke="#1a1245"
          strokeWidth="2.4"
        />
        <g fill="#fff">
          <circle className="ct-dot d1" cx="41" cy="45.5" r="2" />
          <circle className="ct-dot d2" cx="47" cy="45.5" r="2" />
          <circle className="ct-dot d3" cx="53" cy="45.5" r="2" />
        </g>
      </g>
    </svg>
  );
}
