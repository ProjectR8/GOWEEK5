/** Значок категории для обложки без фото (viewBox обложки 400×300). */
import { Code, Dices, Dumbbell, Mic, Palette, UsersRound } from 'lucide-react';

export function EventIcon({ category }: { category: string; dark: string }) {
  const Icon = category.includes('муз')
    ? Mic
    : category.includes('спорт')
      ? Dumbbell
      : category.includes('игр')
        ? Dices
        : category.includes('тех')
          ? Code
          : category.includes('твор') || category.includes('фото') || category.includes('арт')
            ? Palette
            : UsersRound;

  return (
    <g className="event-art-icon">
      <Icon x={140} y={70} size={120} color="#fff" strokeWidth={1.4} />
    </g>
  );
}
