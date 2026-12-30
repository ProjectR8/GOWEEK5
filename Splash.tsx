import {useWinter, WinterDecor} from './Winter';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {glassMark} from './GlassMark';
import LogoMark from './LogoMark';
import {play} from './haptics';
import './splash.css';

const MIN_MS = 1250;
const LEAVE_MS = 680;
const MAX_TILT = 8 * Math.PI / 180;
function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Доброе утро';
  if (hour >= 12 && hour < 18) return 'Добрый день';
  if (hour >= 18 && hour < 23) return 'Добрый вечер';
  return 'Доброй ночи';
}

function userName() {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const handle=user?.username?.trim().replace(/^@/,'');
  return handle?'@'+handle:user?.first_name?.trim()||'';
}

// Keep short names on one line. Long Telegram handles wrap inside the arch.
function Signature({name}:{name:string}){
  const box=useRef<HTMLSpanElement>(null);
  const label=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
    const area=box.current!, text=label.current!;
    const fit=()=>{
      const k=Math.min(1,area.clientWidth/text.offsetWidth,area.clientHeight/text.offsetHeight);
      text.style.transform='scale('+k+')';
    };
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(area);observer.observe(text);
    return ()=>observer.disconnect();
  },[name]);
  const chars=typeof Intl.Segmenter==='function'
    ? Array.from(new Intl.Segmenter().segment(name),item=>item.segment)
    : Array.from(name);
  const cut=chars.length>14?Math.ceil(chars.length/2):chars.length;
  return <span className="entry-inscription" ref={box}>
    <span ref={label} className="entry-name" dir="auto">
      {chars.slice(0,cut).join('')}{chars.length>cut&&<><br/>{chars.slice(cut).join('')}</>}
    </span>
  </span>;
}

// Exact critically damped response. A new touch only updates the target:
// position and velocity stay continuous, even on a 30 Hz display.
function axis() {
  let position = 0, velocity = 0;
  return {
    get value() { return position; },
    step(target: number, dt: number) {
      const rate = 24;
      const offset = position - target;
      const slope = velocity + rate * offset;
      const decay = Math.exp(-rate * dt);
      position = target + (offset + slope * dt) * decay;
      velocity = (velocity - rate * slope * dt) * decay;
      if (Math.abs(position - target) < .001 && Math.abs(velocity) < .02) {
        position = target;
        velocity = 0;
        return false;
      }
      return true;
    },
  };
}

function attachMark(hit: HTMLElement, face: HTMLElement, canvas: HTMLCanvasElement) {
  const x = axis(), y = axis(), pressure = axis();
  let pointer: number | null = null;
  let aimX = 0, aimY = 0, releaseAt = 0;
  let frame = 0, last = 0;
  let accent = 0xffffff;
  let model: ReturnType<typeof glassMark>;
  let initialized = false;

  function wake() {
    if (frame || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    frame = 0;
    if (document.hidden) return;
    if (!initialized) {
      initialized = true;
      model = glassMark(canvas);
    }
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000));
    last = now;
    const pressed = pointer !== null || now < releaseAt;
    const dx = x.step(pressed ? aimX : 0, dt);
    const dy = y.step(pressed ? aimY : 0, dt);
    const dz = pressure.step(pressed ? 1 : 0, dt);
    // At most eight degrees of tilt. The label shares the gentle compression
    // but remains parallel to the screen, including at the edges of the mark.
    const live = model?.draw(y.value * MAX_TILT, x.value * MAX_TILT, accent);
    canvas.toggleAttribute('data-live', !!live);
    face.style.transform = pressure.value ? 'scale(' + (1 - .047 * pressure.value) + ')' : '';
    if (dx || dy || dz || now < releaseAt) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const side = Math.max(1, Math.round(hit.clientWidth * Math.min(devicePixelRatio || 1, 2)));
    if (canvas.width !== side || canvas.height !== side) {
      canvas.width = canvas.height = side;
      wake();
    }
  }
  function palette() {
    const hex = getComputedStyle(hit).getPropertyValue('--ui-accent').trim();
    accent = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0xffffff;
    wake();
  }
  function point(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const rect = hit.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width * 2 - 1;
    const v = (event.clientY - rect.top) / rect.height * 2 - 1;
    const radius = Math.max(.80, Math.hypot(u, v));
    aimX = u / radius;
    aimY = v / radius;
    wake();
  }
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || pointer !== null) return;
    try { hit.setPointerCapture(event.pointerId); }
    catch { return; } // The pointer may already be gone in a busy webview.
    pointer = event.pointerId;
    // Keep a very short tap visible without restarting the motion on each tap.
    releaseAt = performance.now() + 100;
    point(event);
  }
  function up(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (event.type !== 'pointerup') releaseAt = 0;
    wake();
  }
  function settle() {
    pointer = null;
    releaseAt = 0;
    wake();
  }
  function fallback() {
    canvas.removeAttribute('data-live');
    model = undefined;
  }
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(hit);
  const themeObserver = new MutationObserver(palette);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette'] });
  resize();
  palette();
  canvas.addEventListener('webglcontextlost', fallback);
  hit.addEventListener('pointerdown', down);
  hit.addEventListener('pointermove', point);
  hit.addEventListener('pointerup', up);
  hit.addEventListener('pointercancel', up);
  hit.addEventListener('lostpointercapture', up);
  window.addEventListener('blur', settle);
  document.addEventListener('visibilitychange', settle);

  return { settle, dispose() {
    cancelAnimationFrame(frame);
    sizeObserver.disconnect();
    themeObserver.disconnect();
    canvas.removeEventListener('webglcontextlost', fallback);
    hit.removeEventListener('pointerdown', down);
    hit.removeEventListener('pointermove', point);
    hit.removeEventListener('pointerup', up);
    hit.removeEventListener('pointercancel', up);
    hit.removeEventListener('lostpointercapture', up);
    window.removeEventListener('blur', settle);
    document.removeEventListener('visibilitychange', settle);
    face.style.transform = '';
    model?.dispose();
  } };
}

export default function Splash({
  error, ready, onRetry, onDone, glass
}: {error:string; ready:boolean; onRetry:()=>void; onDone:()=>void; glass:boolean}) {
  const { still } = useWinter();
  const root = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useRef<ReturnType<typeof attachMark> | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const [shown, setShown] = useState(false);
  const leaving = ready && shown && !error;
  const interactive = glass && !still;

  useEffect(() => {
    const timer = setTimeout(() => setShown(true), still ? 0 : MIN_MS);
    return () => clearTimeout(timer);
  }, [still]);

  useEffect(() => {
    if (!interactive) return;
    const effect = attachMark(hit.current!, face.current!, canvas.current!);
    motion.current = effect;
    return () => {
      motion.current = null;
      effect.dispose();
    };
  }, [interactive]);

  useLayoutEffect(() => {
    if (!leaving) return;
    motion.current?.settle();
    const dest = document.querySelector('.app-shell[data-tab=home] .topbar .brand-logo');
    const stage = root.current!;
    if (dest && !still) {
      const a = mark.current!.getBoundingClientRect(), b = dest.getBoundingClientRect();
      stage.style.setProperty('--dx', b.left+b.width/2-a.left-a.width/2+'px');
      stage.style.setProperty('--dy', b.top+b.height/2-a.top-a.height/2+'px');
      stage.style.setProperty('--k', String(b.width/a.width));
      stage.dataset.dock='true';
    }
    const stop = dest && !still ? play([[LEAVE_MS - 85,'soft']]) : undefined;
    const timer = setTimeout(() => done.current(), still ? 0 : LEAVE_MS);
    return () => {
      stop?.();
      clearTimeout(timer);
      delete stage.dataset.dock;
    };
  }, [leaving, still]);

  const name = userName();
  const hello = greeting();
  return <div ref={root} className={'entry'+(leaving?' is-leaving':'')+(error?' has-error':'')}
    style={{'--flight': LEAVE_MS+'ms'} as React.CSSProperties} role="status" aria-live="polite">
    <div className="entry-space"/>
    <WinterDecor scene="entry" paused={leaving || !!error}/>
    <div className="entry-center">
      <h1 aria-label={hello+(name?', '+name:'')}><span>{hello}{name?',':''}</span></h1>
      <div ref={hit} className="entry-emblem" aria-hidden="true">
        <div ref={mark} className="entry-mark">
          <div className="entry-reveal">
            <div className="entry-face" ref={face}>
              {interactive && <canvas ref={canvas}/>}
              <LogoMark size={192}/>
              {name && <Signature name={name}/>}
            </div>
          </div>
        </div>
      </div>
    </div>
    {error && <div className="entry-bottom">
      <p>{error}</p>
      <button className="entry-retry" onClick={onRetry}>Повторить</button>
    </div>}
  </div>;
}
