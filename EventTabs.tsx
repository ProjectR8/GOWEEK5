import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { tap } from './haptics';

type Panel = { id: string; label: string; className: string; content: ReactNode };

// Each tab owns its full layout. Only the outgoing and incoming panes move,
// including when a tap goes straight from the first to the last tab.
export default function EventTabs({slides,footer,initial=0}:{slides:Panel[];footer:(showMembers:()=>void)=>ReactNode;initial?:number}) {
  const [active,setActive]=useState(initial);
  const id=useId();
  const viewport=useRef<HTMLDivElement>(null);
  const indicator=useRef<HTMLSpanElement>(null);
  const drag=useRef<{id:number;x:number;y:number;start:number;width:number;offset:number}|null>(null);

  function move(index:number, offset:number, animate:boolean) {
    const panes=viewport.current!.children;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const transition=animate && !reduced ? 'transform 295ms cubic-bezier(.22,.78,.22,1)' : 'none';
    for(let i=0;i<panes.length;i++) {
      const pane=panes[i] as HTMLElement;
      // The skipped tab crosses behind the other panes instantly, off screen.
      pane.style.transition=i===active || i===index || (index===active && Math.abs(i-active)===1)
        ? transition : 'none';
      const followsDrag=i===index || i===index-Math.sign(offset);
      const position=Math.sign(i-index)+(followsDrag?offset:0);
      pane.style.transform='translate3d('+(position*100)+'%,0,0)';
    }
    const bar=indicator.current!;
    bar.style.transition=transition;
    bar.style.transform='translate3d('+((index-offset)*100)+'%,0,0)';
  }
  function select(index:number) {
    drag.current=null;
    move(index,0,true);
    if(index!==active) {
      setActive(index);
      tap('light');
    }
  }
  function start(e:PointerEvent<HTMLDivElement>) {
    if(!e.isPrimary || e.button!==0 || e.clientX<=32) return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),width:e.currentTarget.clientWidth,offset:0};
  }
  function swipe(e:PointerEvent<HTMLDivElement>) {
    const g=drag.current;
    if(!g || g.id!==e.pointerId) return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!e.currentTarget.hasPointerCapture(e.pointerId)) {
      if(Math.max(Math.abs(dx),Math.abs(dy))<8) return;
      if(Math.abs(dy)>=Math.abs(dx)) {drag.current=null;return;}
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const atEdge=(active===0 && dx>0)||(active===slides.length-1 && dx<0);
    g.offset=Math.max(-1,Math.min(1,dx/g.width))*(atEdge ? .12 : 1);
    move(active,g.offset,false);
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    const g=drag.current;
    if(!g || g.id!==e.pointerId) return;
    drag.current=null;
    if(!g.offset) return;
    const distance=Math.abs(g.offset)*g.width;
    const commit=e.type==='pointerup' && (Math.abs(g.offset)>.27 ||
      (distance>34 && distance/Math.max(1,performance.now()-g.start)>.5));
    select(commit ? Math.max(0,Math.min(slides.length-1,active-Math.sign(g.offset))) : active);
  }
  return <div className="pc" data-active={slides[active].id}>
    <div className="pc-tabs" role="tablist" data-no-back-swipe>
      <span className="pc-ind" style={{transform:"translate3d("+initial*100+"%,0,0)"}} aria-hidden ref={indicator}/>
      {slides.map((slide,i)=><button type="button" key={slide.id} id={id+'-tab'+i}
        role="tab" aria-selected={i===active} aria-controls={id+'-pane'+i}
        className={i===active?'on':''} onClick={()=>select(i)}>{slide.label}</button>)}
    </div>
    <div className="event-viewport" ref={viewport} data-no-back-swipe
      onPointerDown={start} onPointerMove={swipe} onPointerUp={end} onPointerCancel={end}>
      {slides.map((slide,i)=><div className="event-pane" style={{transform:"translate3d("+Math.sign(i-initial)*100+"%,0,0)"}} key={slide.id} role="tabpanel"
        aria-labelledby={id+'-tab'+i} id={id+'-pane'+i} inert={i!==active}>
        <div className={'event-panel '+slide.className}>{slide.content}</div>
        {i===0 && footer(()=>select(2))}
      </div>)}
    </div>
  </div>;
}
