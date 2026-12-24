import {useLayoutEffect,useEffect, useRef, useState, type PointerEvent, type ReactNode} from 'react';
import {Flag, Pencil, Pin, PinOff, Reply, Trash2} from 'lucide-react';
import type {ApiGroupMessage, MessageAction} from './goApi';
import {tap} from './haptics';

export function MessageGesture({children,disabled,open,reply}:{
  children:ReactNode;disabled:boolean;open:()=>void;reply?:()=>void;
}) {
  const blocked=useRef(false);
  const drag=useRef<{id:number;x:number;y:number;dx:number;timer:number;row:HTMLElement} | null>(null);
  const clear=()=>{
    if(!drag.current)return;
    clearTimeout(drag.current.timer);
    delete drag.current.row.dataset.hold;
    drag.current=null;
  };
  useEffect(()=>clear,[]);
  function start(e:PointerEvent<HTMLDivElement>) {
    blocked.current=false;
    if(disabled || !e.isPrimary || e.button!==0 || (e.target as HTMLElement).closest('button:not(.msg-quote)')) return;
    clear();
    const row=e.currentTarget;
    row.dataset.hold="true";
    const timer=window.setTimeout(()=>{blocked.current=true;clear();tap('medium');open();},390);
    drag.current={row,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,timer};
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const d=drag.current;
    if(!d || d.id!==e.pointerId) return;
    const dx=d.x-e.clientX, dy=Math.abs(e.clientY-d.y);
    if(!d.dx && Math.max(Math.abs(dx),dy)<7) return;
    blocked.current=true;
    clearTimeout(d.timer);
    delete d.row.dataset.hold;
    if(!reply || (!d.dx && dx<=dy)) return clear();
    const el=e.currentTarget;
    if(!el.hasPointerCapture(d.id)) el.setPointerCapture(d.id);
    if(dx>=51 && d.dx<51) tap();
    d.dx=Math.max(0,dx);
    el.dataset.drag='true';
    el.style.setProperty('--shift',-Math.min(82,d.dx)+'px');
    el.style.setProperty('--reveal',String(Math.min(1,d.dx/51)));
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    const d=drag.current;
    if(!d || d.id!==e.pointerId) return;
    clear();
    const el=e.currentTarget;
    delete el.dataset.drag;
    el.style.removeProperty('--shift');
    el.style.removeProperty('--reveal');
    if(e.type==='pointerup' && d.dx>=51) reply?.();
  }
  return <div className="msg-touch" data-no-back-swipe onPointerDown={start} onPointerMove={move}
    onClickCapture={e=>{
      if(blocked.current && e.detail){e.preventDefault();e.stopPropagation();blocked.current=false;}
    }}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={e=>{if(e.target===e.currentTarget) end(e);}}
    onPointerLeave={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)) end(e);}}
    onContextMenu={e=>{if(!disabled){e.preventDefault();clear();open();}}}
    tabIndex={disabled?undefined:0} aria-haspopup={disabled?undefined:'dialog'}
    onKeyDown={e=>{if(e.target===e.currentTarget && !disabled && ['Enter',' ','ContextMenu'].includes(e.key)){e.preventDefault();open();}}}>
    <span className="swipe-reply" aria-hidden><Reply size={18}/></span>
    {children}
  </div>;
}

export function MessageMenu({message,supportsActions,mine,pinned,shared,close,choose:select}:{
  message:ApiGroupMessage;supportsActions:boolean;mine:boolean;pinned:boolean;shared:boolean;
  close:()=>void;choose:(choice:MessageAction|'reply'|'report')=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const startedInside=useRef(false);
  const choose=(action:MessageAction|'reply'|'report')=>{if(dialog.current?.dataset.closing)return;dialog.current?.close();select(action);};
  const [confirm,setConfirm]=useState(false);
  const messageNode=()=>document.querySelector<HTMLElement>('[data-seq="'+message.seq+'"] .chat-bubble');
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(()=>{
    const el=dialog.current!;
    const original=messageNode();
    const start=original?.getBoundingClientRect();
    el.showModal();
    const sample=el.querySelector<HTMLElement>('.menu-sample')!;
    if(start){
      const offset=Math.min(innerHeight-el.offsetHeight-36,Math.max(20,start.top-18));
      el.style.marginBlock='0';
      el.style.top=offset+'px';
      el.style.bottom='auto';
      if(!reduced()){
        const end=sample.getBoundingClientRect();
        const tx=start.left+start.width/2-end.left-end.width/2;
        const ty=start.top+start.height/2-end.top-end.height/2;
        sample.animate([
          {transform:'translate('+tx+'px,'+ty+'px) scale(.98)'},
          {transform:'translate(0,0) scale(1.03)',offset:.75},
          {transform:'none'}
        ],{duration:350,easing:'cubic-bezier(.19,.84,.23,1)'});
      }
    }
    return ()=>el.close();
  },[]);
  function dismiss(){
    const el=dialog.current;
    if(!el||el.dataset.closing)return;
    if(reduced())return close();
    el.dataset.closing='true';
    const sample=el.querySelector<HTMLElement>('.menu-sample')!;
    const from=sample.getBoundingClientRect(),to=messageNode()?.getBoundingClientRect();
    const dx=to?to.left+to.width/2-from.left-from.width/2:0;
    const dy=to?to.top+to.height/2-from.top-from.height/2:0;
    sample.animate([{opacity:1,transform:'none'},{opacity:.2,transform:'translate('+dx+'px,'+dy+'px) scale(.97)'}],
      {duration:185,easing:'ease-in-out',fill:'forwards'}).finished.then(()=>{if(el.isConnected)close();},close);
  }
  return <dialog ref={dialog} className={'msg-menu'+(mine?' own':'')} aria-label="Действия с сообщением"
    data-no-back-swipe onCancel={e=>{e.preventDefault();dismiss();}}
    onPointerDownCapture={()=>{startedInside.current=true;}}
    onClickCapture={e=>{
      // Releasing the original long press may generate a click over this new dialog.
      if(e.detail && !startedInside.current) {e.preventDefault();e.stopPropagation();}
    }}
    onClick={e=>{if(e.target===e.currentTarget) dismiss();}}>
    <div className="menu-sample">{message.text}</div>
    <div className="menu-choices">
      {confirm ? <>
        <button className="destructive" onClick={()=>choose('delete')}>Удалить у всех<Trash2/></button>
        <button onClick={dismiss}>Отмена</button>
      </> : <>
        {supportsActions && <button onClick={()=>choose('reply')}>Ответить<Reply/></button>}
        <button onClick={()=>choose(pinned?'unpin':'pin')}>
          {pinned?'Открепить':shared?'Закрепить для всех':'Закрепить у себя'}{pinned?<PinOff/>:<Pin/>}
        </button>
        {supportsActions && mine && <button onClick={()=>choose('edit')}>Изменить<Pencil/></button>}
        {!mine && <button onClick={()=>choose('report')}>Пожаловаться<Flag/></button>}
        {supportsActions && mine && <button className="destructive" onClick={()=>setConfirm(true)}>Удалить<Trash2/></button>}
      </>}
    </div>
  </dialog>;
}
