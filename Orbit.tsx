import { avatarTone } from './avatarTone';
import {useEffect,useState} from 'react';
import {Clock3,ChevronRight,Footprints,UsersRound,MapPin,Check} from 'lucide-react';
import {goGetWalkers,type ApiWalker} from './goApi';
import {useEventMembers,type MemberStore} from './EventAttendance';

type Face={uid:string;photoUrl?:string;name:string};
function Faces({people}:{people:Face[]}) {
  return <span className="orbit-faces" aria-hidden>{people.slice(0,3).map(p=>
    <span key={p.uid} style={avatarTone(p.uid,p.photoUrl)}>{p.name.charAt(0)}{p.photoUrl&&<img alt="" src={p.photoUrl}
      onError={e=>{e.currentTarget.hidden=true;}}/>}</span>)}</span>;
}

export function WalkPreview({city,paused,open}:{city?:string;paused:boolean;open:()=>void}) {
  const [list,setList]=useState<ApiWalker[]>();
  useEffect(()=>{
    if(paused)return;
    let active=true, busy=false;
    const refresh=async()=>{
      if(document.hidden||busy)return;
      busy=true;
      try {
        const {walkers}=await goGetWalkers();
        if(active)setList(walkers.filter(w=>w.until>Date.now()&&(!city||w.city.trim().toLowerCase()===city.trim().toLowerCase())));
      }catch{if(active)setList(undefined);}
      finally{busy=false;}
    };
    const timer=setTimeout(refresh,140);
    const interval=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;clearTimeout(timer);clearInterval(interval);document.removeEventListener('visibilitychange',refresh);};
  },[city,paused]);
  const n=list?.length||0;
  return <button type="button" className="orbit-live" onClick={open}
    aria-label={n ? undefined : 'Кто хочет гулять'+(city?' · '+city:'')}>
    {list&&n>0?<><Faces people={list}/><i/>{n} {n%10===1 && n%100!==11?'хочет':'хотят'} гулять</>:<>{city || <><Footprints size={20}/>{list?'Позвать на прогулку':'Кто хочет гулять?'}</>}</>}
    <ChevronRight size={19}/>
  </button>;
}

type EventInfo={id:string;title:string;joined:boolean;participantCount:number;capacity:number;place:string;date:string;time:string};
const dateFormat=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'});
export function OrbitInfo({item,today,store,near}:{item:EventInfo;today:string;store:MemberStore;near:boolean}){
  // Mount the images while a card is still one swipe away.
  const members=useEventMembers(store,near&&item.joined?item.id:undefined,item.participantCount);
  const label=item.date===today?'Сегодня':/^\d{4}-\d{2}-\d{2}$/.test(item.date)
    ?dateFormat.format(new Date(item.date+'T12:00:00')).replace('.',''):item.date;
  return <>
    <span className="orbit-date"><Clock3 size={16}/>{[label==='Сегодня'&&item.time?null:label,item.time].filter(Boolean).join(', ')}</span>
    <span className="wheel-body">
      <span className="wheel-title">{item.title}</span>
      {item.place&&<span className="wheel-meta"><MapPin size={16}/><span>{item.place}</span></span>}
      <span className="orbit-count">
        {members.length?<Faces people={members}/>:<UsersRound size={17}/>}
        {item.participantCount} из {item.capacity}
        {item.joined&&<Check size={16} aria-label="Ты участвуешь"/>}
      </span>
    </span>
  </>;
}

export function useEventBookmarks(uid?:string) {
  const key='go:events:saved:'+(uid||'guest');
  const [snapshot,setSnapshot]=useState<{key:string;ids:string[]}>();
  useEffect(()=>{
    try{
      const data:unknown=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(data))setSnapshot({key,ids:data.filter(x=>typeof x==='string')});
    }catch{ /* Storage can be unavailable in an embedded browser. */ }
  },[key]);
  const ids=snapshot?.key===key?snapshot.ids:[];
  function toggle(id:string){
    const next=ids.includes(id)?ids.filter(x=>x!==id):[id,...ids].slice(0,200);
    setSnapshot({key,ids:next});
    try{localStorage.setItem(key,JSON.stringify(next));return true;}catch{return false;}
  }
  return {ids,toggle};
}

const periods = {all:'Все',today:'Сегодня',tomorrow:'Завтра',weekend:'Выходные'};
export type HomePeriod = keyof typeof periods;

export function datesForPeriod(period: HomePeriod,today: string) {
  // Local calendar arithmetic also works on New Year's Eve and across DST changes.
  if (period === 'all') return null;
  const local = new Date(today+'T12:00:00');
  const day = local.getDay();
  function after(days:number){
    const d = new Date(local);
    d.setDate(d.getDate()+days);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  if(period==='today') return [today];
  if(period==='tomorrow') return [after(1)];
  return day===0?[today]:[after(6-day),after(7-day)];
}

export function HomeDays({period,change}:{period:HomePeriod;change:(day:HomePeriod)=>void}){
  return <div className="home-days" role="group" aria-label="Когда встречаемся">
    {(Object.keys(periods) as HomePeriod[]).map(day=>
      <button key={day} type="button" aria-pressed={day===period} onClick={()=>change(day)}>
        {periods[day]}
      </button>)}
  </div>;
}
