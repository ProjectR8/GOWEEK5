/** Крупный значок категории для обложки без фото (viewBox обложки 400×300). */
export function EventIcon({ category, dark }: { category: string; dark: string }) {
  const line = { fill: 'none', stroke: '#fff', strokeWidth: 13, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

  const shape = category.includes('муз') ? (
    <>
      <rect x="120" y="60" width="60" height="105" rx="30" />
      <path {...line} d="M98 128c0 70 104 70 104 0M150 182v38M118 222h64" />
    </>
  ) : category.includes('спорт') ? (
    <>
      <circle cx="150" cy="140" r="66" />
      <path fill={dark} d="M150 112l27 20-10 32h-34l-10-32z" />
      <path stroke={dark} strokeWidth="5" d="M150 112V75M177 132l36-12M167 164l22 31M133 164l-22 31M123 132l-36-12" />
    </>
  ) : category.includes('игр') ? (
    <>
      <g transform="rotate(-14 105 120)">
        <rect x="60" y="75" width="90" height="90" rx="22" />
        <g fill={dark}><circle cx="84" cy="99" r="8" /><circle cx="105" cy="120" r="8" /><circle cx="126" cy="141" r="8" /></g>
      </g>
      <g transform="rotate(18 205 165)" opacity=".75">
        <rect x="170" y="130" width="72" height="72" rx="18" />
        <g fill={dark}><circle cx="190" cy="150" r="7" /><circle cx="222" cy="182" r="7" /></g>
      </g>
    </>
  ) : category.includes('тех') ? (
    <>
      <rect x="55" y="80" width="190" height="130" rx="18" opacity=".18" />
      <path {...line} d="M115 115l-32 30 32 30M185 115l32 30-32 30M165 105l-30 80" />
    </>
  ) : category.includes('твор') || category.includes('фото') || category.includes('арт') ? (
    <>
      <rect x="65" y="100" width="170" height="115" rx="24" />
      <path d="M115 100l12-22h46l12 22z" />
      <circle cx="150" cy="157" r="40" fill={dark} />
      <circle cx="150" cy="157" r="24" opacity=".6" />
    </>
  ) : (
    <path d="M150 55l24 55 60 6-45 40 13 59-52-30-52 30 13-59-45-40 60-6z" />
  );

  return (
    <g className="event-art-icon" fill="#fff" fillOpacity=".92" transform="translate(50 -12)">
      {shape}
    </g>
  );
}
