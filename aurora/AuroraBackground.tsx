import { memo } from 'react';

/**
 * SOFT AURORA — многослойная световая среда.
 *
 * Слои (снизу вверх):
 *  1. base   — глубокий midnight-indigo, вертикальный градиент
 *  2. bloom  — тёплое персиково-розовое свечение у правого края и фиолетовое у левого
 *  3. wave-a — крупная перетекающая лавандово-розовая лента
 *  4. wave-b — вторая лента, встречная, более насыщенная
 *  5. silk   — тонкие светящиеся линии-складки (как атласная ткань)
 *  6. grain  — деликатный виньеттинг к краям для читаемости
 *
 * Анимируются только transform/opacity (композитор), blur запечён в SVG-фильтрах
 * на малых слоях. На слабых устройствах (.lite) и при reduced-motion движение отключено.
 */
function AuroraBackgroundBase({ tab }: { tab: string }) {
  return (
    <div className={`aurora-bg aurora-tab-${tab}`} aria-hidden="true">
      <div className="aurora-base" />
      <div className="aurora-bloom aurora-bloom-peach" />
      <div className="aurora-bloom aurora-bloom-violet" />
      <div className="aurora-bloom aurora-bloom-rose" />

      <svg
        className="aurora-svg"
        style={{ opacity: 0.55 }}
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <linearGradient id="au-r1" x1="0" y1="0" x2="1" y2="0.6">
            <stop offset="0" stopColor="#5835B8" stopOpacity="0" />
            <stop offset=".25" stopColor="#9874F5" stopOpacity=".85" />
            <stop offset=".6" stopColor="#E5A0D4" stopOpacity=".85" />
            <stop offset="1" stopColor="#F2A5A0" stopOpacity=".7" />
          </linearGradient>
          <linearGradient id="au-r2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#D7C5FF" stopOpacity=".75" />
            <stop offset=".5" stopColor="#9874F5" stopOpacity=".7" />
            <stop offset="1" stopColor="#5835B8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="au-r3" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#20164D" stopOpacity="0" />
            <stop offset=".35" stopColor="#5835B8" stopOpacity=".95" />
            <stop offset=".8" stopColor="#BBA1FF" stopOpacity=".8" />
            <stop offset="1" stopColor="#E5A0D4" stopOpacity=".5" />
          </linearGradient>
          <linearGradient id="au-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#09091B" stopOpacity="0" />
            <stop offset="1" stopColor="#09091B" stopOpacity=".7" />
          </linearGradient>
          <linearGradient id="au-rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#F8F5FF" stopOpacity=".85" />
            <stop offset="1" stopColor="#F2A5A0" stopOpacity="0" />
          </linearGradient>
          <filter id="au-soft" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <filter id="au-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
        </defs>

        {/* нижняя глубокая лента */}
        <g className="au-layer au-layer-c">
          <path d="M-60 640 C 60 520 150 600 240 520 S 400 420 460 470 L 460 900 L -60 900 Z" fill="url(#au-r3)" filter="url(#au-soft)" />
          <path d="M-60 640 C 60 520 150 600 240 520 S 400 420 460 470" fill="none" stroke="url(#au-rim)" strokeWidth="1.6" filter="url(#au-soft)" />
        </g>

        {/* верхняя шёлковая волна: лаванда → розовый → персик */}
        <g className="au-layer au-layer-a">
          <path d="M-60 250 C 30 90 150 80 230 170 S 370 270 460 120 L 460 -60 L -60 -60 Z" fill="url(#au-r1)" filter="url(#au-glow)" opacity=".8" />
          <path d="M-60 250 C 30 90 150 80 230 170 S 370 270 460 120 L 460 -60 L -60 -60 Z" fill="url(#au-r1)" filter="url(#au-soft)" opacity=".75" />
          <path d="M-60 250 C 30 90 150 80 230 170 S 370 270 460 120" fill="none" stroke="url(#au-rim)" strokeWidth="1.8" filter="url(#au-soft)" />
        </g>

        {/* встречная складка */}
        <g className="au-layer au-layer-b">
          <path d="M460 330 C 340 250 280 370 190 400 S 40 360 -60 440 L -60 560 C 60 470 160 520 250 470 S 400 400 460 450 Z" fill="url(#au-r2)" filter="url(#au-soft)" opacity=".85" />
          <path d="M460 330 C 340 250 280 370 190 400 S 40 360 -60 440" fill="none" stroke="url(#au-rim)" strokeWidth="1.4" filter="url(#au-soft)" />
          <path d="M-40 200 C 70 110 170 220 250 140 S 380 90 450 130" fill="none" stroke="url(#au-rim)" strokeWidth=".9" opacity=".7" />
          <path d="M-40 232 C 76 138 176 246 256 168 S 386 118 450 160" fill="none" stroke="url(#au-rim)" strokeWidth=".6" opacity=".5" />
          <path d="M-40 700 C 70 610 170 700 250 620 S 380 560 450 600" fill="none" stroke="url(#au-rim)" strokeWidth=".8" opacity=".55" />
        </g>
      </svg>

      <div className="aurora-vignette" />
    </div>
  );
}

export const AuroraBackground = memo(AuroraBackgroundBase);
