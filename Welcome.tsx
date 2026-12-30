import {WinterDecor} from './Winter';
import {useEffect, useLayoutEffect, useRef, useState, type RefObject} from 'react';
import {ArrowRight, Cake, Check, ChevronLeft, Compass, Drama, Dumbbell, Film, Footprints,
  Gamepad2, Headphones, MapPin, MessageCircle, Music2, Palette, Plus, Search, UserRound, X} from 'lucide-react';
import {createArt} from './WelcomeArt';
import {success, tap, tick} from './haptics';
import LogoMark from './LogoMark';
import './welcome.css';
import { ThemePicker } from './ThemePicker';
import type { Appearance } from './useAppearance';

const topics = [
  ['Музыка', Music2], ['Кино', Film], ['Игры', Gamepad2], ['Прогулки', Footprints],
  ['Спорт', Dumbbell], ['Арт', Palette], ['Театр', Drama], ['Поездки', Compass],
] as const;
const titles=['Давай знакомиться','Твой город','Что тебе нравится?','Твоя анкета'];
const prompts=['Как тебя представить в GO.WEEK?', 'Где будем искать компанию для встреч?',
  'Выбирай до 10 интересов или добавь свой.', 'Проверь данные перед публикацией.'];
const fallback=[MessageCircle,MapPin,Headphones];
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
type Profile={name:string;age:number;city:string;interests:string[];bio:string};
type Props={
  appearance: Appearance;
  name:string;
  cities:string[];
  back:RefObject<(()=>void)|null>;
  postpone:()=>void;
  save:(profile:Profile)=>Promise<unknown>;
  reload:()=>Promise<boolean|undefined>;
};

// Draw only while visible. One context stays alive across the three turns.
function Sculpture({step}:{step:number}){
  const element=useRef<HTMLCanvasElement>(null);
  const target=useRef(step);
  const redraw=useRef<()=>void>(null);
  useLayoutEffect(()=>{target.current=step;redraw.current?.();},[step]);
  useEffect(()=>{
    const canvas=element.current!;
    const quiet=matchMedia('(prefers-reduced-motion: reduce)');
    let model:ReturnType<typeof createArt>;
    let frame=0,visible=false,start=0,last=0,x=0,y=0,tx=0,ty=0;
    let active=target.current,enter=0,dir=1;
    const schedule=()=>{
      if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);
    };
    function draw(now:number){
      frame=0;
      if(!visible||document.hidden)return;
      if(!model){
        model=createArt(canvas);
        if(!model)return;
        start=last=now;
      }
      const dt=Math.min(.05,(now-last)/1000);
      last=now;
      if(active!==target.current){
        dir=Math.sign(target.current-active);
        active=target.current;
        enter=now;
      }
      const t=quiet.matches ? .73 : (now-start)/1000;
      x+=(tx-x)*dt*9;y+=(ty-y)*dt*9;
      const turn=quiet.matches?0:dir*Math.pow(Math.max(0,1-(now-(enter||start))/680),3);
      if(!model.draw(active,t,quiet.matches?0:x,quiet.matches?0:y,turn)){
        delete canvas.dataset.ready;
        return;
      }
      if(!canvas.dataset.ready)canvas.dataset.ready='true';
      if(!quiet.matches)schedule();
    }
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();});
    observer.observe(canvas);
    const tilt=(e:PointerEvent)=>{
      if(quiet.matches)return;
      const rect=canvas.getBoundingClientRect();
      tx=(e.clientX-rect.left)/rect.width-.5;
      ty=(e.clientY-rect.top)/rect.height-.5;
      if(e.type==='pointerdown'){x+=tx<0?-.3:.3;y-=.18;}
    };
    const reset=()=>{tx=ty=0;};
    const lost=(e:Event)=>{e.preventDefault();delete canvas.dataset.ready;};
    const restore=()=>{model=undefined;schedule();};
    canvas.addEventListener('webglcontextlost',lost);
    canvas.addEventListener('webglcontextrestored',restore);
    canvas.addEventListener('pointermove',tilt);
    canvas.addEventListener('pointerdown',tilt);
    canvas.addEventListener('pointerleave',reset);
    canvas.addEventListener('pointerup',reset);
    canvas.addEventListener('pointercancel',reset);
    document.addEventListener('visibilitychange',schedule);
    quiet.addEventListener('change',schedule);
    redraw.current=schedule;
    return ()=>{
      cancelAnimationFrame(frame);observer.disconnect();model?.dispose();
      document.removeEventListener('visibilitychange',schedule);
      quiet.removeEventListener('change',schedule);
      redraw.current=null;
      canvas.removeEventListener('webglcontextlost',lost);
      canvas.removeEventListener('webglcontextrestored',restore);
      canvas.removeEventListener('pointermove',tilt);
      canvas.removeEventListener('pointerdown',tilt);
      canvas.removeEventListener('pointerleave',reset);
      canvas.removeEventListener('pointerup',reset);
      canvas.removeEventListener('pointercancel',reset);
    };
  },[]);
  const Icon=fallback[step];
  return <div className="welcome-model" aria-hidden="true">
    <canvas ref={element} width="448" height="448" />
    <Icon size={106} strokeWidth={1.45}/>
  </div>;
}

function Sky(){
  return <div className="welcome-sky" aria-hidden="true">
    <svg viewBox="0 0 400 320" width="100%" height="100%">
      {Array.from({length:62},(_,i)=>
        <circle key={i} cx={(i*137.5)%400} cy={(i*i*31+29)%320} r={i%8===0?1.15:.66}
          fill={i%3===0?'#ffced2':'#dfd9ff'} opacity={.21+i%5*.14}/>)}
    </svg>
    <div className="welcome-ring"><i/><i/></div>
    <b/><b/><b/><b/>
  </div>;
}

function Pass({name,age,city,interests}:Profile){
  return <div className="welcome-pass">
    <div className="welcome-ticket">
      <svg className="welcome-seal" viewBox="-50 -50 100 100" aria-hidden="true">
        {Array.from({length:24},(_,i)=><ellipse key={i} rx="29" ry="47" transform={'rotate('+i*7.5+')'}/>)}
      </svg>
      <div className="welcome-imprint"><LogoMark size={24}/> GO.WEEK</div>
      <strong dir="auto">{name}, {age}</strong>
      {city&&<span><MapPin size={14}/>{city}</span>}
      <div className="welcome-tags">{interests.slice(0,3).map(t=><span key={t}>{t}</span>)}
        {interests.length>3&&<span>+{interests.length-3}</span>}</div>
    </div>
  </div>;
}

export default function Welcome({appearance,name:initialName,cities,back,postpone,save,reload}:Props){
  const [name,setName]=useState(initialName.slice(0,40));
  const [age,setAge]=useState('');
  const [city,setCity]=useState('');
  const [interests,setInterests]=useState<string[]>([]);
  const [custom,setCustom]=useState<string|null>(null);
  const [bio,setBio]=useState('');
  const [step,setStep]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [saved,setSaved]=useState(false);
  const locked=useRef(false);
  const root=useRef<HTMLFormElement>(null);
  const page=useRef<HTMLDivElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const fade=useRef<Animation|null>(null);
  const profile={name:name.trim(),age:Number(age),city:city.trim(),bio:bio.trim(),interests};
  const query=profile.city.toLocaleLowerCase('ru');
  const suggestions=query?cities.filter(c=>c.toLocaleLowerCase('ru').startsWith(query)).slice(0,4)
    :['Оренбург','Самара','Москва'];
  const selectedCity=cities.find(c=>c.toLocaleLowerCase('ru')===query);
  if(selectedCity)profile.city=selectedCity;

  useLayoutEffect(()=>{
    const view=window.visualViewport;
    if(!view)return;
    const adapt=()=>{
      const el=root.current!;
      el.style.height=view.height+'px';
      el.style.top=view.offsetTop+'px';
      el.classList.toggle('is-short',view.height<535);
    };
    adapt();
    view.addEventListener('resize',adapt);view.addEventListener('scroll',adapt);
    return ()=>{view.removeEventListener('resize',adapt);view.removeEventListener('scroll',adapt);};
  },[]);

  const move=(to:number)=>{
    if(locked.current||saved)return;
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    setError('');setCustom(null);
    const el=root.current!;
    el.dataset.direction=to>step?'next':'back';
    tap('soft');
    if(reduced()||!page.current?.animate){setStep(to);return;}
    locked.current=true;
    const direction=to>step?-1:1;
    const art=stage.current!.lastElementChild!;
    fade.current=art.animate([
      {opacity:1,transform:'none'},
      {opacity:0,transform:'perspective(680px) translate3d('+direction*31+'%,0,-160px) rotateY('+direction*55+'deg)'}
    ],{duration:170,easing:'ease-in',fill:'forwards'});
    const exit=page.current.animate([
      {transform:'perspective(700px) translateZ(0)',opacity:1},
      {transform:'perspective(700px) translate3d('+direction*22+'%,0,-80px) rotateY('+direction*21+'deg)',opacity:0}
    ],{duration:170,easing:'cubic-bezier(.45,0,.8,.55)',fill:'forwards'});
    exit.onfinish=()=>{
      if(!root.current)return;
      setStep(to);
    };
  };
  useLayoutEffect(()=>{
    if(fade.current){
      fade.current.cancel();fade.current=null;locked.current=false;
      stage.current!.lastElementChild!.animate([{opacity:0},{opacity:1}],{duration:195});
    }
    page.current!.parentElement!.scrollTop=0;
    if(step>0)root.current!.focus({preventScroll:true});
  },[step]);
  const previous=()=>{
    if(locked.current||saved)return;
    if(custom!==null){setCustom(null);setError('');return;}
    if(step)move(step-1);
    else postpone();
  };
  useLayoutEffect(()=>{back.current=previous;return ()=>{back.current=null;};});

  function toggle(topic:string){
    setError('');
    if(interests.includes(topic))setInterests(interests.filter(t=>t!==topic));
    else if(interests.length===10){setError('Уже выбрано 10 интересов. Убери один, чтобы добавить новый.');return;}
    else setInterests([...interests,topic]);
    tick();
  }
  function addTopic(){
    const value=custom?.trim();
    if(value&&!interests.some(t=>t.toLowerCase()===value.toLowerCase())){
      const match=topics.find(([t])=>t.toLowerCase()===value.toLowerCase());
      toggle(match?.[0]??value);
    }
    setCustom(null);
  }
  async function advance(){
    if(locked.current)return;
    if(step===0){
      if(!profile.name){setError('Введи имя или ник.');root.current?.querySelector('input')?.focus();return;}
      if(!/^\d{2}$/.test(age)||profile.age<13){setError('Укажи возраст от 13 до 99 лет.');root.current?.querySelector<HTMLInputElement>('[name=age]')?.focus();return;}
    }
    if(custom!==null){addTopic();return;}
    if(step<3){move(step+1);return;}
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    locked.current=true;setBusy(true);setError('');
    let written=saved;
    try{
      if(!written){
        await save(profile);
        written=true;setSaved(true);
      }
      if(!await reload())throw Error();
      success();
    }catch{
      setError(written?'Анкета сохранена. Не удалось обновить ленту.':'Не удалось сохранить анкету. Проверь связь и попробуй ещё раз.');
    }finally{
      locked.current=false;setBusy(false);
    }
  }

  const PlainIcon = fallback[step];
  return <form ref={root} className="welcome" aria-label={titles[step]} tabIndex={-1} data-step={step} data-no-tab-swipe
    onSubmit={e=>{e.preventDefault();void advance();}} onInput={()=>setError('')}>
    <header>
      {step>0?<button type="button" className="welcome-back" aria-label="Назад" onClick={previous} disabled={busy||saved}><ChevronLeft/></button>
        :<LogoMark size={30}/>}
      <div className="welcome-progress" role="progressbar" aria-label="Создание анкеты" aria-valuenow={step+1} aria-valuemax={4}>
        {titles.map((title,i)=><i key={title} className={i<=step?'done':''}/>)}
      </div>
      {step===0?<button type="button" onClick={previous}>Позже</button>:<span>{step+1} / 4</span>}
    </header>
    <div className="welcome-scroll">
      <div ref={stage} className="welcome-stage">
        <Sky/>
        <WinterDecor scene="indoor"/>
        {step===3 ? <Pass {...profile}/> : appearance.glass ? <Sculpture step={step}/> :
          <div className="welcome-model" aria-hidden><PlainIcon size={106} strokeWidth={1.45}/></div>}
      </div>
      <div className="welcome-page" key={step} ref={page}>
        <h1 tabIndex={-1}>{titles[step]}</h1>
        <p>{prompts[step]}</p>
        {step===0&&<div className="welcome-fields">
          <label><UserRound/><span>Имя или ник<input aria-label="Имя или ник" autoComplete="nickname" value={name}
            maxLength={40} onChange={e=>setName(e.target.value)} placeholder="Твоё имя" enterKeyHint="next"
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();root.current?.querySelector<HTMLInputElement>('[name=age]')?.focus();}}}/></span></label>
          <label><Cake/><span>Возраст<input aria-label="Возраст" name="age" inputMode="numeric" autoComplete="off" value={age}
            onChange={e=>setAge(e.target.value)} placeholder="От 13 лет" enterKeyHint="next"/></span></label>
        </div>}
        {step===1&&<>
          <div className="welcome-fields"><label><Search/><input aria-label="Город" value={city} placeholder="Введи название города"
            maxLength={60} autoComplete="address-level2" enterKeyHint="done" onChange={e=>setCity(e.target.value)}/>
            {city&&<button type="button" aria-label="Очистить" onClick={()=>setCity('')}><X size={18}/></button>}</label></div>
          <div className="welcome-choices">{suggestions.map(c=>
            <button type="button" key={c} aria-pressed={selectedCity===c} onClick={()=>{tick();setCity(c);}}>
              {selectedCity===c?<Check/>:<MapPin/>}{c}</button>)}</div>
          {query&&!suggestions.length&&<small>Сохраним город так, как ты написал.</small>}
        </>}
        {step===2&&<>
          <div className="welcome-choices">
            {topics.map(([title,Icon])=><button type="button" aria-pressed={interests.includes(title)} key={title}
              onClick={()=>toggle(title)}><Icon/>{title}</button>)}
            {interests.filter(t=>!topics.some(([n])=>n===t)).map(t=>
              <button type="button" key={t} aria-pressed="true" onClick={()=>toggle(t)}>{t}<X/></button>)}
            {custom===null&&interests.length<10&&<button type="button" onClick={()=>setCustom('')}><Plus/>Своё</button>}
          </div>
          {custom!==null&&<div className="welcome-fields"><label><input autoFocus aria-label="Свой интерес" maxLength={30}
            placeholder="Свой интерес" value={custom} onChange={e=>setCustom(e.target.value)}/>
            <button type="button" aria-label="Отменить" onClick={()=>setCustom(null)}><X/></button></label></div>}
        </>}
        {step===3&&<>
          <ThemePicker appearance={appearance} compact/>
          <div className="welcome-fields">
            <label><span>О себе · по желанию<textarea rows={2} placeholder="Например, ищу компанию на каток" value={bio}
              onChange={e=>setBio(e.target.value)} maxLength={300} disabled={saved||busy}/></span></label>
          </div>
        </>}
      </div>
    </div>
    <footer>
      {error&&<div role="alert">{error}</div>}
      <button className="welcome-next" type="submit" disabled={busy} aria-busy={busy}>
        {busy?'Подожди…':saved?'Обновить ленту':step===3?'Создать анкету':custom!==null?'Добавить':
          (step===1&&!profile.city)||(step===2&&!interests.length)?'Пропустить':'Дальше'}
        {!busy&&(step===3?<Check/>:<ArrowRight/>)}
      </button>
    </footer>
  </form>;
}
