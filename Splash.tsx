/**
 * Экран входа: поток частиц навстречу, приветствие по времени суток
 * и «пролёт» внутрь приложения, когда данные загружены.
 */
import { useEffect, useRef, useState } from 'react';
import LogoMark from './LogoMark';
import { play, SPLASH, WAVE } from './haptics';
import './splash.css';

const MIN_MS = 2400; // меньше приветствие не успеть прочитать
const LEAVE_MS = 750;
const COLORS = ['#d7c5ff', '#bba1ff', '#9874f5', '#e5a0d4', '#f2a5a0'];

function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

function userName() {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  return user?.first_name || user?.username || '';
}

export default function Splash({
  error,
  ready,
  onRetry,
  onDone,
}: {
  error: string;
  ready: boolean;
  onRetry: () => void;
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const leavingRef = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const [shown, setShown] = useState(false);
  const leaving = ready && shown;

  useEffect(() => play(SPLASH), []);

  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), MIN_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    leavingRef.current = leaving;
    if (!leaving) return;
    const stop = play(WAVE);
    const timer = window.setTimeout(() => done.current(), LEAVE_MS);
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [leaving]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);

    const reach = Math.hypot(width, height) / 2;
    const count = (navigator.hardwareConcurrency || 4) <= 2 ? 70 : 160;
    const spawn = (z = 1) => ({
      angle: Math.random() * Math.PI * 2,
      dist: 0.08 + Math.random() * 0.9,
      z,
      size: 0.6 + Math.random() * 1.8,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
    const dots = Array.from({ length: count }, () => spawn(Math.random()));

    let speed = 0.12;
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      speed += ((leavingRef.current ? 1.9 : 0.12) - speed) * Math.min(1, dt * 4);
      g.clearRect(0, 0, width, height);
      g.lineCap = 'round';

      for (const dot of dots) {
        const before = dot.z;
        dot.z -= dt * speed;
        if (dot.z <= 0.06) Object.assign(dot, spawn());

        const at = (z: number) => {
          const r = (dot.dist / z) * reach * 0.32;
          return [width / 2 + Math.cos(dot.angle) * r, height * 0.42 + Math.sin(dot.angle) * r];
        };
        const [x, y] = at(dot.z);
        const [px, py] = at(Math.min(1, Math.max(before, dot.z) + speed * 0.04));

        g.globalAlpha = Math.min(1, (1 - dot.z) * 1.4);
        g.strokeStyle = dot.color;
        g.lineWidth = dot.size * (1.4 - dot.z);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(x, y);
        g.stroke();
      }

      frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  const name = userName();

  return (
    <div className={`entry${leaving && !error ? ' is-leaving' : ''}`} role="status" aria-live="polite">
      <div className="entry-glow g1" />
      <div className="entry-glow g2" />
      <div className="entry-glow g3" />
      <canvas ref={canvasRef} className="entry-stars" aria-hidden="true" />

      <div className="entry-center">
        <div className="entry-emblem">
          <i />
          <i />
          <i />
          <LogoMark glow size={104} className="entry-mark" />
        </div>

        <h1>
          <span>{greeting()}{name ? ',' : ''}</span>
          {name && <span className="entry-name">{name}</span>}
        </h1>
      </div>

      {error ? (
        <div className="entry-bottom">
          <p>{error}</p>
          <button className="entry-retry" onClick={onRetry}>
            Повторить
          </button>
        </div>
      ) : (
        <div className="entry-bottom">
          <div className="entry-sky" aria-label="Загрузка">
            <i/><i/><i/>
          </div>
        </div>
      )}
    </div>
  );
}
