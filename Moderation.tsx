import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {UsersRound,CalendarDays,Flag,ShieldCheck,RefreshCw,Search,ChevronRight,History,PackageSearch,Layers3,ScanFace,Inbox,Check} from 'lucide-react';
import {goModerate,type ModRow} from './goApi';
import Subpage from './Subpage';
import {Sheet} from './Actions';
import './moderation.css';

const titles:Record<string,string>={stats:'Модерация',profiles:'Пользователи',events:'События',clubs:'Сообщества',
  photos:'Публикации',findPosts:'Объявления',reports:'Жалобы на профили',contentReports:'Жалобы на контент',
  findReports:'Жалобы GO FIND',staff:'Модераторы',audit:'Журнал действий',messages:'Сообщение'};
const labels:Record<string,string>={hide:'Скрыть',restore:'Вернуть',block:'Заблокировать',unblock:'Разблокировать',
  mute:'Запретить писать',unmute:'Разрешить писать',grant:'Назначить модератором',revoke:'Снять права',
  resolve:'Закрыть жалобу',reopen:'Открыть заново',removeMessage:'Удалить сообщение'};
const queues=['contentReports','reports','findReports'];
const icon:Record<string,typeof Flag>={profiles:UsersRound,events:CalendarDays,clubs:Layers3,findPosts:PackageSearch,
  reports:ScanFace,contentReports:Flag,findReports:Inbox,staff:ShieldCheck,audit:History};
const stamp=(t:number)=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const number=(n?:number)=>n?.toLocaleString('ru-RU')??'—';
type Route={tab:string;parent?:string;focus?:string};
type Props={level:'moderator'|'owner';close:()=>void;revoked:()=>void;back:RefObject<(()=>boolean)|null>};
const permittedPhoto=(url:string)=>/^https:\/\/(firebasestorage\.googleapis\.com|t\.me|cdn\d*\.cdn-telegram\.org)\//.test(url);
export default function Moderation({level,close,back,revoked}:Props){
  const [history,setHistory]=useState<Route[]>([{tab:'stats'}]);
  const route=history[history.length-1],{tab,parent,focus}=route;
  const [stats,setStats]=useState<Record<string,number>>({});
  const [rows,setRows]=useState<ModRow[]>([]);
  const [next,setNext]=useState<string|null>();
  const [filter,setFilter]=useState('Все');
  const [search,query]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [choice,choose]=useState<{row:ModRow;action:string}>();
  const [saving,setSaving]=useState(false);
  const [reason,setReason]=useState('');
  const [issue,setIssue]=useState('');
  const [pic,preview]=useState('');
  const counter=useRef(0);
  const owner=level==='owner',queue=queues.includes(tab),user=tab==='profiles';
  const move=(tab:string,focus?:string,parent?:string)=>setHistory(h=>[...h,{tab,focus,parent}]);
  const pop=()=>{if(history.length>1)setHistory(h=>h.slice(0,-1));else close();};
  useLayoutEffect(()=>{back.current=()=>{pop();return true;};return ()=>{back.current=null;};});
  const denied=(e:unknown)=>String((e as {code?:string})?.code).endsWith('permission-denied');
  async function load(cursor?:string){
    const serial=++counter.current;
    setBusy(true);setError('');
    try{
      const data=await goModerate(tab==='stats'?{op:'stats'}:{op:'list',...route,cursor});
      if(serial!==counter.current)return;
      if(data.level!==level)return revoked();
      if(data.stats)setStats(data.stats);
      setRows(old=>cursor?[...old,...(data.rows||[])]:data.rows||[]);
      setNext(data.next);
    }catch(e){
      if(serial!==counter.current)return;
      if(denied(e))return revoked();
      setError('Не удалось загрузить данные. Попробуй обновить.');
    }finally{if(serial===counter.current)setBusy(false);}
  }
  useLayoutEffect(()=>{
    query('');setFilter('Все');setRows([]);setNext(null);void load();
    return ()=>{++counter.current;};
  },[route]);
  useEffect(()=>{
    function refresh(){if(!document.hidden&&!choice&&!saving)void load();}
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[route,choice,saving]);
  async function change(){
    if(!choice||saving||reason.trim().length<3)return;
    const {row,action}=choice;
    setSaving(true);setIssue('');
    try{
      await goModerate({op:'change',tab,parent,id:row.id,version:row.version,action,reason:reason.trim()});
      choose(undefined);await load();
    }catch(e){
      setIssue(denied(e)?'Нет прав на это действие. Обнови список.':'Запись изменилась или действие недоступно. Обнови список.');
      if(denied(e))void load();
    }finally{setSaving(false);}
  }
  const filters=queue?['Все','Новые','Закрытые']:user?['Все','Видимые','Скрытые','Блокировка','Мут']:['Все','Видимые','Скрытые'];
  const needle=search.trim().toLowerCase();
  const shown=rows.filter(r=>[r.title,r.body,r.uid,r.subject,r.id,r.target].join(' ').toLowerCase().includes(needle)&&
    (filter==='Все'||(filter==='Новые'&&!r.closed)||(filter==='Закрытые'&&r.closed)||(filter==='Видимые'&&!r.hidden)||
      (filter==='Скрытые'&&r.hidden)||(filter==='Мут'&&r.muted)||(filter==='Блокировка'&&r.blocked)));
  function options(r:ModRow){
    if(queue)return [...(r.kind==='messages'&&!r.closed?['removeMessage']:[]),r.closed?'reopen':'resolve'];
    if(tab==='audit'||r.fixed||r.role==='owner'||(r.role==='moderator'&&!owner))return [];
    if(tab==='staff')return ['revoke'];
    if(!user)return [r.hidden?'restore':'hide'];
    if(r.role==='moderator')return ['revoke'];
    return [...(r.blocked?[]:[r.hidden?'restore':'hide',r.muted?'unmute':'mute']),r.blocked?'unblock':'block',
      ...(owner&&!r.hidden&&!r.blocked&&!r.muted?['grant']:[])];
  }
  function section(title:string,tabs:string[]){
    return <><h2>{title}</h2><div className="mod-group">{tabs.map(t=>{
      const Icon=icon[t];
      return <button key={t} onClick={()=>move(t)} data-type={t}><i><Icon size={18}/></i>
        <span>{titles[t]}</span>{t!=='audit'&&<b>{number(stats[t])}</b>}<ChevronRight size={17}/></button>;
    })}</div></>;
  }
  const id=user&&/^\d+$/.test(needle)?'tg_'+needle:search.trim();
  return <Subpage key={history.length} title={titles[tab]} variant="mod-page" onClose={pop}>
    <div className="mod-work">
      <div className="mod-bar"><ShieldCheck size={17}/>{owner?'Владелец':'Модератор'}
        <button aria-label="Обновить" disabled={busy} onClick={()=>load()}><RefreshCw size={17}/></button>
      </div>
      {error&&<p role="alert">{error}</p>}
      {tab==='stats'?<>
        <div className="mod-metrics">{[['visible','Видимые анкеты'],['matches','Совпадения'],['blocked','Блокировки']].map(([key,title])=>
          <div key={key}><strong>{number(stats[key])}</strong><span>{title}</span></div>)}</div>
        {section('Жалобы в работе',queues)}
        {section('Контент',['profiles','events','clubs','findPosts'])}
        {owner&&section('Управление',['staff','audit'])}
      </>:<>
        {!focus&&<><label className="mod-query"><Search size={18}/><input value={search} onChange={e=>query(e.target.value)}
          placeholder={user?'Имя, город или Telegram ID':'Поиск в списке'} aria-label="Поиск"/></label>
          {user&&/^tg_[1-9]\d{0,15}$/.test(id)&&<button className="mod-more" onClick={()=>move(tab,id)}>Найти по ID во всей базе</button>}
          {!['audit','staff'].includes(tab)&&<div className="mod-filters">{filters.map(f=>
            <button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>}</>}
        {shown.map(r=><article key={r.id} className="mod-record">
          <div className="mod-line">
            {r.photo&&permittedPhoto(r.photo)?<button aria-label="Открыть фото" onClick={()=>preview(r.photo!)}><img loading="lazy" referrerPolicy="no-referrer" src={r.photo} alt=""/></button>:
              <i>{queue?<Flag size={19}/>:tab==='audit'?<History size={19}/>:r.title.slice(0,1)}</i>}
            <div><strong>{tab==='audit'?labels[r.title]||r.title:r.title}</strong>
              <small>{[r.kind&&titles[r.kind],r.uid,r.at&&stamp(r.at)].filter(Boolean).join(' · ')}</small></div>
          </div>
          {r.subject&&<small>{r.subject}</small>}
          {r.body&&<p>{r.body}</p>}
          <div className="mod-tags">{[r.closed?'Закрыта':queue?'Новая':'',r.role==='owner'?'Владелец':r.role==='moderator'?'Модератор':'',
            r.hidden&&'Скрыто',r.muted&&'Мут',r.blocked&&'Блокировка'].filter(Boolean).map(t=><span key={String(t)}>{t}</span>)}</div>
          <div className="mod-options">
            {user&&<button onClick={()=>move('photos',undefined,r.id)}>Публикации</button>}
            {queue&&r.target&&r.kind&&r.kind!=='messages'&&<button onClick={()=>move(r.kind!,r.target,r.parent||undefined)}>Открыть</button>}
            {!user&&tab!=='audit'&&r.uid&&r.kind!=='profiles'&&<button onClick={()=>move('profiles',r.uid)}>Профиль</button>}
            {options(r).map(action=><button key={action} data-action={action} disabled={busy}
              onClick={()=>{setReason('');setIssue('');choose({row:r,action});}}>{labels[action]}</button>)}
          </div>
        </article>)}
        {!busy&&!error&&!shown.length&&<p>{next?'В загруженной части совпадений нет':'Ничего не найдено'}</p>}
        {busy?<p role="status">Загрузка…</p>:next&&<button className="mod-more" onClick={()=>load(next)}>Показать ещё</button>}
      </>}
    </div>
    {choice&&<Sheet title={labels[choice.action]} close={()=>{if(!saving)choose(undefined);}}>
      <p>{choice.row.title} · {choice.row.uid||choice.row.id}</p>
      {choice.action==='grant'&&<small>Откроется доступ к жалобам, профилям и модерации контента. Выдавать права сможешь только ты.</small>}
      {choice.action==='block'&&<small>Анкета исчезнет из поиска. Публикации, отправка сообщений и участие в новых встречах будут ограничены.</small>}
      <textarea aria-label="Причина" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Причина для журнала" maxLength={240}/>
      {issue&&<small role="alert">{issue}</small>}
      <button className="tools-main" disabled={saving||reason.trim().length<3||!!issue} onClick={change}><Check size={18}/>{saving?'Сохраняем…':'Подтвердить'}</button>
    </Sheet>}
    {pic&&<Sheet title="Фото" close={()=>preview('')}><img alt="" className="mod-picture" src={pic} referrerPolicy="no-referrer"/></Sheet>}
  </Subpage>;
}
