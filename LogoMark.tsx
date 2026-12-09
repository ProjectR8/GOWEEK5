/**
 * Логотип GO. Файл лежит в public/ (прозрачный PNG), путь учитывает base для GitHub Pages.
 */
export default function LogoMark({
  size = 40,
  className = '',
  glow = false,
}: {
  size?: number;
  className?: string;
  /** Фиолетовый светящийся вариант — для экранов входа. В интерфейсе — белый. */
  glow?: boolean;
}) {
  return (
    <img
      className={`logo-mark ${className}`.trim()}
      src={`${import.meta.env.BASE_URL}${glow ? 'logo-glow' : 'logo'}.png`}
      width={size}
      height={size}
      alt=""
      draggable={false}
    />
  );
}
