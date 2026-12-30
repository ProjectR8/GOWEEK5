import {useWinter, WinterDecor} from './Winter';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {glassMark} from './GlassMark';
import LogoMark from './LogoMark';
import {play} from './haptics';
import './splash.css';

const MIN_MS = 1250;
const LEAVE_MS = 740;
const COLORS = ['#d7c5ff', '#bba1ff', '#9874f5', '#e5a0d4', '#f2a5a0'];
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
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

export default function Splash({
  error,ready,onRetry,onDone
}: {error:string;ready:boolean;onRetry:()=>void;onDone:()=>void}) {
  const {enabled:winter, still}=useWinter();
  const root=useRef<HTMLDivElement>(null);
  const mark=useRef<HTMLDivElement>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const object=useRef<HTMLCanvasElement>(null);
  const plane=useRef<HTMLDivElement>(null);
  const orbit=useRef<HTMLCanvasElement>(null);
  const exitTime=useRef(0);
  const done=useRef(onDone);
  done.current=onDone;
  const [shown,setShown]=useState(false);
  const leaving=ready && shown && !error;

  useEffect(()=>{
    const timer=setTimeout(()=>setShown(true),(reduce()||still)?0:MIN_MS);
    return ()=>clearTimeout(timer);
  },[still]);

  useLayoutEffect(()=>{
    if(!leaving)return;
    const dest=document.querySelector('.app-shell[data-tab=home] .topbar .brand-logo');
    const el=mark.current!;
    const stage=root.current!;
    const quiet=reduce()||still;
    exitTime.current=performance.now();
    const stop=quiet?undefined:play([[80,'soft'],[570,'light']]);
    if(dest && !quiet){
      const a=el.getBoundingClientRect(), b=dest.getBoundingClientRect();
      stage.style.setProperty('--dx',b.left+b.width/2-a.left-a.width/2+'px');
      stage.style.setProperty('--dy',b.top+b.height/2-a.top-a.height/2+'px');
      stage.style.setProperty('--k',String(b.width/a.width));
      stage.dataset.dock='true';
    }
    const timer=setTimeout(()=>done.current(),quiet?0:LEAVE_MS);
    return ()=>{stop?.();clearTimeout(timer);exitTime.current=0;delete stage.dataset.dock;};
  },[leaving,still]);

  useEffect(()=>{
    const canvas=canvasRef.current!, emblem=object.current!, path=orbit.current!;
    const g=canvas.getContext('2d'), front=path.getContext('2d');
    if(!g||!front)return;
    const surface=plane.current!;
    const quiet=reduce()||still;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const shade=g.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'black');shade.addColorStop(.64,'black');shade.addColorStop(1,'transparent');
    let speed=.12, frame=0, start=0,last=0;
    let width=0,height=0,reach=0,size=0,cx=0,cy=0,captionY=0;
    const resize=()=>{
      if (!root.current || !canvas.isConnected) return;
      const r=path.getBoundingClientRect();
      width=canvas.clientWidth; height=canvas.clientHeight;
      reach=Math.hypot(width,height)/2;
      size=r.width;cx=r.left+size/2;cy=r.top+size/2;
      const label=root.current.querySelector('h1')!.getBoundingClientRect();
      captionY=label.top+label.height/2;
      canvas.width=width*ratio;canvas.height=height*ratio;
      path.width=path.height=size*ratio;
      g.setTransform(ratio,0,0,ratio,0,0);
      front.setTransform(ratio,0,0,ratio,0,0);
      const side=emblem.clientWidth;
      emblem.width=emblem.height=Math.round(side*ratio);
      // Match the glass vertex shader's perspective and origin.
      surface.style.setProperty('--lens',side*.849/(2*.19)+'px');
      if(quiet && start)frame=requestAnimationFrame(draw);
    };
    resize();
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);observer.observe(path);
    const count=winter?0:(navigator.hardwareConcurrency||4)<=2?70:160;
    const spawn=(z=1)=>({
      angle:Math.random()*Math.PI*2,
      dist:.08+Math.random()*.9,z,
      size:.6+Math.random()*1.8,color:COLORS[Math.floor(Math.random()*COLORS.length)]
    });
    const dots=Array.from({length:count},()=>spawn(Math.random()));
    let x=0,y=0,tx=0,ty=0;
    const tilt=(e:PointerEvent)=>{
      tx=Math.max(-.95,Math.min(.95,(e.clientX-cx)/size*2.7));
      ty=Math.max(-.7,Math.min(.7,(e.clientY-cy)/size*2));
    };
    const reset=()=>{tx=ty=0;};
    path.addEventListener('pointermove',tilt);
    const nudge=(e:PointerEvent)=>{
      tilt(e);
      if(!quiet && !exitTime.current){x=tx+(tx<0?-.44:.44);y=ty-.14;}
    };
    path.addEventListener('pointerdown',nudge);
    path.addEventListener('pointerleave',reset);
    path.addEventListener('pointerup',reset);
    path.addEventListener('pointercancel',reset);
    let model:ReturnType<typeof glassMark>;
    const draw=(now:number)=>{
      if(!start){
        model=glassMark(emblem);
        last=start=now;
      }
      const dt=Math.min(.05,(now-last)/1000);
      const t=quiet?1.62:(now-start)/1000;
      const out=exitTime.current?Math.min(1,Math.max(0,(now-exitTime.current)/LEAVE_MS)):0;
      last=now;
      x+=(tx-x)*Math.min(1,dt*9); y+=(ty-y)*Math.min(1,dt*9);
      const live=model?.draw(t,x,y,Math.min(1,out*1.6));
      let legible=1;
      if(live){
        // CSS has a downward Y axis. Flip pitch and roll to follow the WebGL mesh.
        const {pitch,yaw,roll}=live;
        surface.style.transform='perspective(var(--lens)) rotateZ('+(-roll)+'rad) rotateY('+yaw+'rad) rotateX('+(-pitch)+'rad)';
        legible=Math.max(0,Math.min(1,(Math.cos(yaw)*Math.cos(pitch)-.38)*3.5));
      }else if(emblem.dataset.live){
        surface.style.transform='none';
      }
      surface.style.opacity=String(legible*Math.max(0,1-out*5));
      if(live && !emblem.dataset.live)emblem.dataset.live='true';
      if(!live && emblem.dataset.live)delete emblem.dataset.live;
      speed+=((out?1.9:.12)-speed)*Math.min(1,dt*4);
      g.clearRect(0,0,width,height);
      g.lineCap='round';
      for(const dot of dots){
        dot.z-=dt*speed;
        if(dot.z<=.06)Object.assign(dot,spawn());
        const a=dot.dist*reach*.32;
        const r=a/dot.z,prev=a/Math.min(1,dot.z+speed*(dt+.04));
        const dx=Math.cos(dot.angle),dy=Math.sin(dot.angle);
        const textDistance=Math.hypot(dx*r/130,(cy+dy*r-captionY)/70);
        const clearText=Math.min(1,.08+Math.max(0,textDistance-.79)*2+out*3);
        g.globalAlpha=Math.min(1,(1-dot.z)*1.4)*clearText;
        g.strokeStyle=dot.color;
        g.lineWidth=dot.size*(1.4-dot.z);
        g.beginPath();g.moveTo(cx+dx*prev,cy+dy*prev);g.lineTo(cx+dx*r,cy+dy*r);g.stroke();
      }
      g.globalAlpha=1;
      front.clearRect(0,0,size,size);
      if(out<.47){
        g.save();front.save();
        g.translate(cx,cy);front.translate(size/2,size/2);
        drawOrbit(g,front,size,t,x,y,Math.max(0,1-out*2.2));
        g.restore();front.restore();
        // Keep stars and the distant arc from shining through the lettering.
        if(surface.childElementCount && size>0){
          g.save();
          g.translate(cx,cy-size*.12);g.scale(size*.235,size*.119);
          g.globalCompositeOperation='destination-out';
          g.globalAlpha=Math.max(0,1-out*3);
          g.fillStyle=shade;g.fillRect(-1,-1,2,2);
          g.restore();
        }
      }
      if(!quiet)frame=requestAnimationFrame(draw);
    };
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);model?.dispose();observer.disconnect();
      path.removeEventListener('pointermove',tilt);path.removeEventListener('pointerdown',nudge);
      path.removeEventListener('pointerleave',reset);path.removeEventListener('pointerup',reset);
      path.removeEventListener('pointercancel',reset);
    };
  },[winter,still]);
  const name=userName();
  return <div ref={root} className={'entry'+(leaving?' is-leaving':'')+(error?' has-error':'')} role="status" aria-live="polite">
    <div className="entry-space"/>
    <WinterDecor scene="entry" paused={leaving||!!error}/>
    <canvas ref={canvasRef} className="entry-stars" aria-hidden/>
    <div className="entry-center">
      <h1 aria-label={greeting()+(name?', '+name:'')}><span>{greeting()}{name?',':''}</span></h1>
      <div className="entry-emblem" aria-hidden>
        <div ref={mark} className="entry-mark">
          <div className="entry-spin">
            <canvas ref={object}/>
            <LogoMark glow size={166}/>
            <div className="entry-plane" ref={plane}>
              {name&&<Signature name={name}/>}
            </div>
          </div>
        </div>
        <canvas ref={orbit} className="entry-orbit"/>
      </div>
    </div>
    {error&&<div className="entry-bottom"><p>{error}</p><button className="entry-retry" onClick={onRetry}>Повторить</button>
    </div>}
  </div>;
}

// The far half of the orbit goes behind the glass on the star canvas.
// The near half passes in front on a small transparent surface.
function drawOrbit(back:CanvasRenderingContext2D,front:CanvasRenderingContext2D,
  size:number,t:number,x:number,y:number,alpha:number){
  const radius=size*.442;
  const tilt=-.36+Math.sin(t*1.22)*.075+x*.18;
  const height=radius*(.29+.065*Math.sin(t*1.47-.95)+y*.22);
  const phase=t*2.54-.68;
  for(const [g,side] of [[back,1],[front,0]] as const){
    g.rotate(tilt);
    g.globalAlpha=alpha*Math.min(1,t*1.95);
    g.beginPath();g.ellipse(0,0,radius,height,0,side*Math.PI,(side+1)*Math.PI);
    const grad=g.createLinearGradient(-radius,0,radius,0);
    grad.addColorStop(0,'#a8cdffbb');grad.addColorStop(.4,'#b897ff35');
    grad.addColorStop(.72,'#e1c4ff55');grad.addColorStop(1,'#ffbabaad');
    g.strokeStyle=grad;g.lineWidth=.85;g.stroke();
  }
  for(const [head,color,scale] of [[phase,'255,183,120',1],[phase+Math.PI,'127,208,255',.64]] as const){
    for(let i=40;i>=0;i--){
      const a=head-i*.032;
      const k=1-i/41;
      const g=Math.sin(a)>0?front:back;
      g.beginPath();g.ellipse(0,0,radius,height,0,a-.034,a);
      g.lineWidth=scale*(.6+1.6*k);
      g.strokeStyle='rgba('+color+','+k*k+')';g.stroke();
    }
    const g=Math.sin(head)>0?front:back;
    g.save();g.translate(radius*Math.cos(head),height*Math.sin(head));
    const s=scale*(.88+.23*Math.sin(head));
    g.scale(s,s);
    const halo=g.createRadialGradient(0,0,0,0,0,24);
    halo.addColorStop(0,'white');halo.addColorStop(.12,'rgb('+color+')');
    halo.addColorStop(.33,'rgba('+color+',.44)');halo.addColorStop(1,'rgba('+color+',0)');
    g.fillStyle=halo;g.fillRect(-24,-24,48,48);
    g.rotate(-tilt+.12*t);
    g.fillStyle='white';g.beginPath();g.moveTo(0,-12);
    for(let i=0;i<4;i++){g.quadraticCurveTo(1, -1,12,0);g.rotate(Math.PI/2);}
    g.fill();g.restore();
  }
}
