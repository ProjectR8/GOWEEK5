import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useWinter, WinterDecor } from './Winter';
import LogoMark from './LogoMark';
import './splash.css';

const EXIT_MS = 220;

function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

function userName() {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const handle = user?.username?.trim().replace(/^@+/, '');
  return handle ? '@' + handle : user?.first_name?.trim() || '';
}

type Props = {
  error: string;
  ready: boolean;
  signedIn: boolean;
  onRetry: () => void;
  onDone: () => void;
};

export default function Splash({ error, ready, signedIn, onRetry, onDone }: Props) {
  const { enabled, still } = useWinter();
  const [unavailable, setUnavailable] = useState(false);
  const scene = enabled && !unavailable;
  const leaving = ready && !error;
  const done = useRef(onDone);
  done.current = onDone;

  // The destination is already mounted. Never defer the fade to play an intro.
  useEffect(() => {
    if (!leaving) return;
    if (still) { done.current(); return; }
    // A suspended WebView can cancel the CSS animation without firing animationend.
    const timer = window.setTimeout(() => done.current(), EXIT_MS + 250);
    return () => window.clearTimeout(timer);
  }, [leaving, still]);

  const name = userName();
  const message = signedIn ? 'Загружаем встречи' : 'Входим через Telegram';
  return (
    <div className={'entry' + (leaving ? ' is-leaving' : '')} data-plain={!scene || undefined}
      style={{ '--exit-time': EXIT_MS + 'ms' } as React.CSSProperties}
      onAnimationEnd={event => {
        if (leaving && event.target === event.currentTarget) done.current();
      }}>
      {scene && <img className="entry-scene" src={import.meta.env.BASE_URL + 'winter/park.webp'}
        alt="" fetchPriority="high" draggable={false} onError={() => setUnavailable(true)} />}
      <WinterDecor scene="entry" paused={!!error} />
      <div className="entry-layout">
        <div className="entry-emblem"><LogoMark size={39} />GO.WEEK</div>
        {error ? (
          <section className="entry-bottom entry-error">
            <h1 role="alert">{error}</h1>
            <button type="button" className="entry-retry" onClick={onRetry}>
              Повторить <ArrowRight size={19} aria-hidden="true" />
            </button>
          </section>
        ) : (
          <section className="entry-bottom">
            <h1>
              {greeting()}{name && ','}
              {name && <bdi className="entry-name" dir="auto" title={name}
                style={{ '--length': Math.max(1, Array.from(name).length) } as React.CSSProperties}>{name}</bdi>}
            </h1>
            <div className="entry-status" role="status">
              <span className="entry-meter" aria-hidden="true" />
              {message}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
