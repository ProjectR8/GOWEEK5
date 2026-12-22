import {useEffect, useRef, useState, type PointerEvent, type ReactNode} from 'react';
import {Pencil, Pin, PinOff, Reply, Trash2} from 'lucide-react';
import type {ApiGroupMessage, MessageAction} from './goApi';
import {tap} from './haptics';

export function MessageGesture({children,disabled,open,reply}:{
  children:ReactNode;disabled:boolean;open:()=>void;reply?:()=>void;
}) {
  const drag=useRef<{id:number;x:number;y:number;dx:number;timer:number} | null>(null);
  const clear=()=>{clearTimeout(drag.current?.timer);drag.current=null;};
  useEffect(()=>clear,[]);
  function start(e:PointerEvent<HTMLDivElement>) {
    if(disabled || !e.isPrimary || e.button!==0 || (e.target as HTMLElement).closest('button')) return;
    clear();
    const timer=window.setTimeout(()=>{clear();tap('medium');open();},390);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,timer};
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const d=drag.current;
    if(!d || d.id!==e.pointerId) return;
    const dx=d.x-e.clientX, dy=Math.abs(e.clientY-d.y);
    if(!d.dx && Math.max(Math.abs(dx),dy)<7) return;
    clearTimeout(d.timer);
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
  close:()=>void;choose:(choice:MessageAction|'reply')=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const startedInside=useRef(false);
  const choose=(action:MessageAction|'reply')=>{dialog.current?.close();select(action);};
  const [confirm,setConfirm]=useState(false);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const sample=el.querySelector<HTMLElement>('.menu-sample');
    const original=document.querySelector<HTMLElement>('[data-seq="'+message.seq+'"] .chat-bubble');
    if(sample && original && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start=original.getBoundingClientRect(), end=sample.getBoundingClientRect();
      sample.animate([{transform:'translate('+(start.left-end.left)+'px,'+(start.top-end.top)+'px)'},{transform:'none'}],
        {duration:230,easing:'cubic-bezier(.16,.78,.26,1)'});
    }
    return ()=>el.close();
  },[]);
  return <dialog ref={dialog} className={'msg-menu'+(mine?' own':'')} aria-label="Действия с сообщением"
    data-no-back-swipe onCancel={e=>{e.preventDefault();close();}}
    onPointerDownCapture={()=>{startedInside.current=true;}}
    onClickCapture={e=>{
      // Releasing the original long press may generate a click over this new dialog.
      if(e.detail && !startedInside.current) {e.preventDefault();e.stopPropagation();}
    }}
    onClick={e=>{if(e.target===e.currentTarget) close();}}>
    <div className="menu-sample">{message.text}</div>
    <div className="menu-choices">
      {confirm ? <>
        <button className="destructive" onClick={()=>choose('delete')}>Удалить у всех<Trash2/></button>
        <button onClick={close}>Отмена</button>
      </> : <>
        {supportsActions && <button onClick={()=>choose('reply')}>Ответить<Reply/></button>}
        <button onClick={()=>choose(pinned?'unpin':'pin')}>
          {pinned?'Открепить':shared?'Закрепить для всех':'Закрепить у себя'}{pinned?<PinOff/>:<Pin/>}
        </button>
        {supportsActions && mine && <button onClick={()=>choose('edit')}>Изменить<Pencil/></button>}
        {supportsActions && mine && <button className="destructive" onClick={()=>setConfirm(true)}>Удалить<Trash2/></button>}
      </>}
    </div>
  </dialog>;
}
