/** «Чаты»: мэтчи с переходом в Telegram, общий чат и чаты событий, где ты участвуешь. */
import { unreadCount } from "./chatRead";
import { eventCover } from "./eventCover";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Globe2, ChevronRight, Send, Search } from 'lucide-react';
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
function Row({item,store,open,eligible,userId,record}:{userId?:string;record:(id:string,time:number)=>void;item?:ChatEvent;store:Store;open:()=>void;eligible:boolean}) {
  const ref=useRef<HTMLButtonElement>(null);
  const id=item?.id??'global';
  const [last,setLast]=useState<ApiGroupMessage|undefined>(()=>store.peek(id));
  const cover=item && eventCover(item);
  const unread=last && userId && last.uid!==userId ? unreadCount(userId,id,last.seq) : 0;
  useEffect(()=>{
    if(!eligible || !item)return;
    const current=store.peek(id);
    if(current){setLast(current);record(id,current.createdAt??0);}
    let stop:(()=>void)|undefined;
    const load=()=>{stop=store.watch(id,message=>{setLast(message);record(id,message?.createdAt??0);});};
    if(!('IntersectionObserver' in window)){load();return ()=>stop?.();}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}
    },{rootMargin:'48px'});
    observer.observe(ref.current!);
    return ()=>{observer.disconnect();stop?.();};
  },[store,id,eligible,record]);
  const hue=[252,190,325,212,159,24][Array.from(id).reduce((a,c)=>a+c.charCodeAt(0),0)%6];
  if(!item) return <button className="inbox-global" onClick={open}>
    <span className="thread-face"><Globe2 size={26}/></span>
    <span className="thread-text"><b>Общий чат</b><small>Участники GO твоего возраста</small></span><ChevronRight size={17}/>
  </button>;
  return <button ref={ref} className="thread" onClick={open}>
    <span className="thread-face" style={item?{background:'linear-gradient(145deg,hsl('+hue+' 62% 65%),hsl('+hue+' 56% 39%))'}:undefined}>
      {cover?<img alt="" loading="lazy" src={cover}/>:item.title.slice(0,1).toUpperCase()}
    </span>
    <span className={unread?"thread-text unread":"thread-text"}><b>{item.title}</b>
      <time>{clock(last?.createdAt)}</time>
      <small>{last?.deleted?'Сообщение удалено':last?<><strong>{last.name}: </strong>{last.text}</>:
        item.participantCount+' '+plural(item.participantCount,['участник','участника','участников'])}</small>
      {unread>0 && <span className="unread-count" aria-label={'Непрочитанных: '+unread}>{unread>99?'99+':unread}</span>}
    </span>
  </button>;
}
export default function ChatsScreen({matchesOnly,userId,events,matches,onClose,onOpenGlobal,onOpenEvent,onOpenPerson,onWrite,store,paused}:{
  matchesOnly?:boolean; userId?:string; paused:boolean; events:ChatEvent[]; matches:ChatMatch[]; onClose:()=>void; onOpenGlobal:()=>void;
  onOpenEvent:(id:string)=>void; onOpenPerson:(uid:string,origin?:HTMLElement|null)=>void;
  onWrite:(username:string)=>void;store:Store;
}) {
  const [query,setQuery]=useState('');
  const [times,setTimes]=useState<Record<string,number>>(()=>Object.fromEntries(events.map(e=>[e.id,store.peek(e.id)?.createdAt??0])));
  const record=useCallback((id:string,time:number)=>{
    setTimes(old=>old[id]===time?old:{...old,[id]:time});
  },[]);
  const q=query.trim().toLowerCase();
  const people=matches.filter(m=>(m.name+' '+(m.username||'')).toLowerCase().includes(q));
  const rows=matchesOnly?[]:events.filter(e=>e.title.toLowerCase().includes(q));
  rows.sort((a,b)=>(times[b.id]||0)-(times[a.id]||0));
  const global=!matchesOnly && 'общий чат глобальный чат'.includes(q);
  return <Subpage title={matchesOnly?'Совпадения':'Чаты'} onClose={onClose} variant={matchesOnly?'inbox matches-only':'inbox'}>
    <label className="inbox-search"><Search size={17}/><input aria-label={matchesOnly?'Поиск совпадений':'Поиск чатов'} type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск"/></label>
    {!!people.length&&<section>{!matchesOnly && <h2>Мэтчи</h2>}<div className="contacts" data-no-back-swipe>
      {people.map((p,i)=><div key={p.uid} className="contact">
        <button aria-label={'Анкета: '+p.name+', '+p.age} onClick={e=>onOpenPerson(p.uid,e.currentTarget)}>
          <span data-tone={i%5}>{p.photoUrl?<img alt="" loading="lazy" src={p.photoUrl}/>:p.initials}</span>
          <b>{p.name}</b></button>
        {p.username&&<button className="contact-write" onClick={()=>onWrite(p.username!)} aria-label={'Написать в Telegram: '+p.name}><Send size={12}/></button>}
      </div>)}
    </div></section>}
    {global&&<Row record={record} store={store} open={onOpenGlobal} eligible={!paused}/>}
    {!!rows.length&&<h2>События</h2>}
    {rows.map(item=><Row userId={userId} record={record} key={item.id} item={item} store={store} eligible={!paused} open={()=>onOpenEvent(item.id)}/>)}
    {matchesOnly&&!q&&!people.length&&<p className="muted">Здесь появятся люди, с которыми у тебя взаимная симпатия.</p>}
    {!matchesOnly&&!q&&!events.length&&<p className="muted">Здесь появятся чаты событий, в которых ты участвуешь.</p>}
    {q&&!rows.length&&!people.length&&!global&&<p className="muted">Ничего не найдено</p>}
  </Subpage>;
}
