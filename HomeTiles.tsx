/** Значки двух главных кнопок под колесом: «Хочу гулять» и «Глобальный чат». */
import { Footprints, MessageCircle } from 'lucide-react';

export function WalkArt() {
  return (
    <span className="quick-art" aria-hidden="true">
      <Footprints size={20} />
    </span>
  );
}

export function ChatArt() {
  return (
    <span className="quick-art" aria-hidden="true">
      <MessageCircle size={20} />
    </span>
  );
}
