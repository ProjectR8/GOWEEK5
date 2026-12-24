import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Check,Copy,Flag,Send,X} from 'lucide-react';
import {buildShareLink,shareLink,type ShareKind} from './shareLinks';
import {goReport,goReportContent,type ReportTarget} from './goApi';
import './actions.css';

export function Sheet({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
  const node=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=node.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={node} className="tools-layer" aria-label={title} data-no-back-swipe
    onCancel={e=>{e.preventDefault();e.stopPropagation();close();}} onKeyDown={e=>e.stopPropagation()}
    onClick={e=>{if(e.target===node.current)close();}}>
    <div className="tools-panel">
      <div className="tools-title"><strong>{title}</strong><button aria-label="Закрыть" onClick={close}><X size={20}/></button></div>
      {children}
    </div>
  </dialog>;
}

type Target=ReportTarget|{kind:'profiles';id:string};
export function ReportDialog({target,close}:{target:Target;close:()=>void}){
  const [reason,setReason]=useState('');
  const [state,set]=useState<'ready'|'busy'|'done'|'error'>('ready');
  async function submit(){
    if(state==='busy')return;
    set('busy');
    try{
      if(target.kind==='profiles')await goReport({targetUid:target.id,reason});
      else await goReportContent({...target,reason});
      set('done');
    }catch{set('error');}
  }
  return <Sheet title={state==='done'?'Жалоба отправлена':'Пожаловаться'} close={close}>
    {state==='done'?<button className="tools-main" onClick={close}><Check size={19}/>Готово</button>:<>
      <textarea aria-label="Причина жалобы" placeholder="Что произошло?" maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/>
      {state==='error'&&<small role="alert">Не удалось отправить жалобу. Проверь доступ к публикации и подключение.</small>}
      <button className="tools-main" disabled={reason.trim().length<3||state==='busy'} onClick={submit}>
        {state==='busy'?'Отправляем…':'Отправить на проверку'}</button>
    </>}
  </Sheet>;
}

export type ShareItem={kind:ShareKind;id:string;text:string;reportable:boolean};
export function ShareDialog({item,close}:{item:ShareItem;close:()=>void}){
  const {kind,id,text}=item;
  const [report,setReport]=useState(false);
  const [status,set]=useState('');
  const field=useRef<HTMLInputElement>(null);
  const url=buildShareLink(kind,id);
  if(report)return <ReportDialog target={{kind:kind==='user'?'profiles':kind==='event'?'events':'clubs',id}} close={close}/>;
  async function copy(){
    try{await navigator.clipboard.writeText(url!);set('Скопировано');}
    catch{field.current?.focus();field.current?.select();set('Скопируй выделенную ссылку');}
  }
  return <Sheet title="Поделиться" close={close}>
    <p>{text}</p>
    {url?<><input ref={field} readOnly aria-label="Ссылка" onFocus={e=>e.target.select()} value={url}/>
      <button className="tools-main" onClick={async()=>{
        const result=await shareLink(kind,id,text);
        if(result==='shared')close();
        if(result==='copied')set('Скопировано');
      }}><Send size={18}/>{window.Telegram?.WebApp?.initData?'Отправить в Telegram':'Отправить'}</button>
      <button onClick={copy} aria-live="polite">{status==='Скопировано'?<Check size={18}/>:<Copy size={18}/>}{status||'Скопировать ссылку'}</button>
    </>:<small>Ссылка недоступна</small>}
    {item.reportable&&<button className="tools-flag" onClick={()=>setReport(true)}><Flag size={16}/>Пожаловаться</button>}
  </Sheet>;
}
