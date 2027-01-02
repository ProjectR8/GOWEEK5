import { avatarTone } from './avatarTone';
/** Окно взаимной симпатии: кто это, его username и переход в Telegram. */
import { useEffect } from 'react';
import { Send } from 'lucide-react';
import { play, success, WAVE } from './haptics';
import './match.css';

type Side = { uid:string; name: string; photoUrl?: string };

function Face({ person, side }: { person: Side; side: 'left' | 'right' }) {
  return (
    <span style={avatarTone(person.uid, person.photoUrl)} className={`mp-face mp-${side}`}>
      {person.photoUrl ? <img src={person.photoUrl} alt="" /> : <b style={avatarTone(person.uid)}>{person.name.slice(0, 1).toUpperCase()}</b>}
    </span>
  );
}

export default function MatchPopup({
  me,
  person,
  onWrite,
  onClose,
}: {
  me: Side;
  person: Side & { username?: string };
  onWrite: (username: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    success();
    return play(WAVE);
  }, []);

  return (
    <div className="mp" role="dialog" aria-modal="true" aria-label="Взаимная симпатия">
      <div className="mp-sparks" aria-hidden="true">
        {Array.from({ length: 26 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37) % 100}%`,
              animationDelay: `${(i % 9) * 0.28}s`,
              animationDuration: `${2.6 + (i % 5) * 0.45}s`,
            }}
          />
        ))}
      </div>

      <div className="mp-faces">
        <Face person={me} side="left" />
        <Face person={person} side="right" />
      </div>

      <h1>Это мэтч!</h1>
      <p>{person.name} тоже хочет познакомиться с тобой</p>
      <b className="mp-user">{person.username ? `@${person.username}` : 'Username в Telegram скрыт'}</b>

      <div className="mp-actions">
        {person.username && (
          <button className="mp-write" onClick={() => onWrite(person.username || '')}>
            <Send size={17} />
            Написать в Telegram
          </button>
        )}
        <button className="mp-later" onClick={onClose}>
          {person.username ? 'Позже' : 'Закрыть'}
        </button>
      </div>
    </div>
  );
}
