import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

export default function Subpage({title, onClose, children, variant = ''}: {
  title:string; onClose:()=>void; children:ReactNode; variant?:string;
}) {
  const panel = useRef<HTMLElement>(null);
  const leaving = useRef(false);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const root = panel.current!;
    const siblings = Array.from(root.parentElement!.children).filter((el):el is HTMLElement =>
      el instanceof HTMLElement && el !== root && !el.inert && el.matches('.topbar,.bottom-nav,.main-content'));
    siblings.forEach(el=>{el.inert=true;});
    root.focus({preventScroll:true});
    return () => {
      siblings.forEach(el=>{el.inert=false;});
      if(trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true});
    };
  },[]);
  const close = () => {
    const el = panel.current;
    if (!el || leaving.current) return;
    if (!el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose();
    leaving.current = true;
    el.animate([{transform:getComputedStyle(el).transform},{transform:'translateX(100%)'}],
      {duration:225,easing:'cubic-bezier(.36,0,.7,.5)',fill:'forwards'}).onfinish=()=>{
        if (el.isConnected) onClose();
      };
  };
  return <section tabIndex={-1} ref={panel} className={'fs-screen go-page '+variant} role="dialog" aria-modal="true" aria-label={title}
    onKeyDown={e=>{if(e.key==='Escape')close();}}>
    <header className="go-head"><button aria-label="Назад" onClick={close}><ChevronLeft size={25}/></button><h1>{title}</h1></header>
    <div className="go-body">{children}</div>
  </section>;
}
