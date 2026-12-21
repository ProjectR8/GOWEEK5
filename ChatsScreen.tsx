/** «Чаты»: мэтчи с переходом в Telegram, общий чат и чаты событий, где ты участвуешь. */
import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Search } from 'lucide-react';
import type { ApiGroupMessage } from './goApi';


type ChatEvent = { id: string; title: string; date: string; time: string; coverUrl?: string; participantCount: number };
type ChatMatch = { uid: string; name: string; age: number; photoUrl?: string; username?: string; initials: string };
import Subpage from './Subpage';
import type { makePreviews } from './previewCache';
import { plural } from './format';
type Store=ReturnType<typeof makePreviews>;
function clock(ms:number|null|undefined) {
  if(!ms)return '';
  const d=new Date(ms);
  return d.toDateString()===new Date().toDateString()
    ?d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
    :d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
}
function Row({item,store,open,eligible}:{item?:ChatEvent;store:Store;open:()=>void;eligible:boolean}) {
  const ref=useRef<HTMLButtonElement>(null);
  const [last,setLast]=useState<ApiGroupMessage>();
  const id=item?.id??'global';
  const warm=()=>{void import('./GroupScreen').catch(()=>{});};
  useEffect(()=>{
    if(!eligible)return;
    let stop:(()=>void)|undefined;
    const load=()=>{stop=store.watch(id,setLast);};
    if(!('IntersectionObserver' in window)){load();return ()=>stop?.();}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}
    },{rootMargin:'48px'});
    observer.observe(ref.current!);
    return ()=>{observer.disconnect();stop?.();};
  },[store,id,eligible]);
  const hue=[252,190,325,212,159,24][Array.from(id).reduce((a,c)=>a+c.charCodeAt(0),0)%6];
  return <button ref={ref} onPointerDown={warm} className="thread" onClick={()=>{store.reset(id);open();}}>
    <span className="thread-face" style={item?{background:'linear-gradient(145deg,hsl('+hue+' 62% 65%),hsl('+hue+' 56% 39%))'}:undefined}>
      {!item?<MessageCircle size={23}/>:item.coverUrl?<img alt="" loading="lazy" src={item.coverUrl}/>:item.title.slice(0,1).toUpperCase()}
    </span>
    <span className="thread-text"><b>{item?.title??'Глобальный чат'}</b>
      <time>{clock(last?.createdAt)}</time>
      <small>{last?<><strong>{last.name}: </strong>{last.text}</>:item?
        item.participantCount+' '+plural(item.participantCount,['участник','участника','участников']):'Все участники GO твоего возраста'}</small>
    </span>
  </button>;
}
export default function ChatsScreen({events,matches,onClose,onOpenGlobal,onOpenEvent,onOpenPerson,onWrite,store,paused}:{
  paused:boolean; events:ChatEvent[]; matches:ChatMatch[]; onClose:()=>void; onOpenGlobal:()=>void;
  onOpenEvent:(id:string)=>void; onOpenPerson:(uid:string,origin?:HTMLElement|null)=>void;
  onWrite:(username:string)=>void;store:Store;
}) {
  const [query,setQuery]=useState('');
  const q=query.trim().toLowerCase();
  const people=matches.filter(m=>(m.name+' '+(m.username||'')).toLowerCase().includes(q));
  const rows=events.filter(e=>e.title.toLowerCase().includes(q));
  const global='глобальный чат'.includes(q);
  return <Subpage title="Чаты" onClose={onClose} variant="inbox">
    <label className="inbox-search"><Search size={17}/><input aria-label="Поиск чатов" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по чатам и мэтчам"/></label>
    {!!people.length&&<section><h2>Мэтчи</h2><div className="contacts" data-no-back-swipe>
      {people.map((p,i)=><div key={p.uid} className="contact">
        <button aria-label={'Анкета: '+p.name+', '+p.age} onClick={e=>onOpenPerson(p.uid,e.currentTarget)}>
          <span data-tone={i%5}>{p.photoUrl?<img alt="" loading="lazy" src={p.photoUrl}/>:p.initials}</span>
          <b>{p.name}</b></button>
        {p.username&&<button className="contact-write" onClick={()=>onWrite(p.username!)} aria-label={'Написать в Telegram: '+p.name}><Send size={12}/></button>}
      </div>)}
    </div></section>}
    {global&&<Row store={store} open={onOpenGlobal} eligible={!paused}/>}
    {!!rows.length&&<h2>События</h2>}
    {rows.map(item=><Row key={item.id} item={item} store={store} eligible={!paused&&events.indexOf(item)<12} open={()=>onOpenEvent(item.id)}/>)}
    {!q&&!events.length&&<p className="muted">Здесь появятся чаты событий, в которых ты участвуешь.</p>}
    {q&&!rows.length&&!people.length&&!global&&<p className="muted">Ничего не найдено</p>}
  </Subpage>;
}
