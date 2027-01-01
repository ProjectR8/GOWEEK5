import {ReportDialog} from './Actions';
import {useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {Flag,Heart,Trash2,X,ZoomIn,ZoomOut,RefreshCw} from 'lucide-react';
import type {ApiPhotoPost as Post} from './goApi';
import {tap} from './haptics';
import './gallery.css';

export function Photos({posts,open}:{posts:Post[];open:(id:string)=>void}){
  return <div className="ig-grid">{posts.map((p,i)=>
    <button className="ig-tile" key={p.id} onClick={()=>open(p.id)} aria-label={'Открыть фото '+(i+1)}>
      <img src={p.photoUrl} alt={p.caption||''} loading="lazy" decoding="async" draggable={false}/>
      {!!p.likeCount&&<span><Heart size={13} fill="currentColor"/>{p.likeCount}</span>}
    </button>)}</div>;
}

type Point={x:number;y:number};
const origin={x:0,y:0};
const bound=(n:number,max:number)=>Math.max(-max,Math.min(max,n));
export function Gallery({posts,id,author,close,remove,like,error}:{
  posts:Post[];id:string;author:{uid:string;name:string;photoUrl?:string};close:()=>void;
  remove?:(p:Post)=>void;like:(p:Post,liked:boolean)=>void;error:string;
}){
  const [report,setReport]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(()=>Math.max(0,posts.findIndex(p=>p.id===id)));
  const [burst,setBurst]=useState(0);
  const [zoom,setZoom]=useState(1);
  const [pan,setPan]=useState(origin);
  const [failed,setFailed]=useState(false);
  const [loaded,setLoaded]=useState('');
  const [retry,setRetry]=useState(0);
  const [moving,setMoving]=useState(false);
  const points=useRef(new Map<number,Point>());
  const start=useRef(origin),lastTap=useRef(0),pinched=useRef(false);
  const photo=useRef<HTMLImageElement>(null);
  const i=Math.min(posts.length-1,index),post=posts[i];
  useLayoutEffect(()=>{
    const d=dialog.current!;
    // Start on the author and photo count. Tab still reaches the close button first.
    d.querySelector('header')!.autofocus=true;
    d.showModal();
    return ()=>d.close();
  },[]);
  useLayoutEffect(()=>{
    const strip=dialog.current!.querySelector('.film')!;
    const item=strip.children[i] as HTMLElement;
    strip.scrollTo({left:item.offsetLeft-(strip.clientWidth-item.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  },[i]);
  function go(n:number){
    setIndex(Math.max(0,Math.min(posts.length-1,n)));setZoom(1);setPan(origin);
    setBurst(0);setFailed(false);lastTap.current=0;
  }
  function love(){
    if(!post.liked)like(post,true);
    tap('light');setBurst(v=>v+1);
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const map=points.current,old=map.get(e.pointerId),img=photo.current;
    if(!old||!img)return;
    const x=e.clientX,y=e.clientY;
    map.set(e.pointerId,{x,y});
    const other=[...map].find(([k])=>k!==e.pointerId)?.[1];
    if(other){
      const ratio=Math.hypot(x-other.x,y-other.y)/Math.max(1,Math.hypot(old.x-other.x,old.y-other.y));
      setZoom(z=>Math.max(1,Math.min(4,z*ratio)));setPan(origin);return;
    }
    if(zoom>1){
      if(!img.naturalWidth)return;
      const scale=zoom*Math.min(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight);
      const dx=Math.max(0,img.naturalWidth*scale-img.clientWidth)/2;
      const dy=Math.max(0,img.naturalHeight*scale-img.clientHeight)/2;
      setPan(p=>({x:bound(p.x+x-old.x,dx),y:bound(p.y+y-old.y,dy)}));
    }else if(!pinched.current){
      const dx=x-start.current.x,dy=y-start.current.y;
      setPan(Math.abs(dx)>Math.abs(dy)?{x:dx,y:0}:{x:0,y:Math.max(0,dy)});
    }
  }
  function end(e:PointerEvent<HTMLDivElement>){
    const ps=points.current;
    if(!ps.delete(e.pointerId)||ps.size)return;
    setMoving(false);
    if(zoom>1)return;
    setPan(origin);
    if(pinched.current||e.type!=='pointerup')return;
    if(pan.y>85)return close();
    if(Math.abs(pan.x)>48)return go(i-Math.sign(pan.x));
    if(Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>10||failed)return;
    const t=performance.now();
    if(lastTap.current&&t-lastTap.current<310){love();lastTap.current=0;}
    else lastTap.current=t;
  }
  return <dialog className="photo-room" ref={dialog} aria-label="Публикации" data-no-back-swipe
    onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>{
      if(e.key==='ArrowRight')go(i+1);if(e.key==='ArrowLeft')go(i-1);
    }}>
    <img className="room-sky" src={post.photoUrl} alt=""/>
    <header tabIndex={-1}>
      <button type="button" className="room-close" aria-label="Закрыть" onClick={close}>
        <X size={21} strokeWidth={2.2} aria-hidden="true"/>
      </button>
      {author.photoUrl&&<img src={author.photoUrl} alt=""/>}
      <div><b>{author.name}</b><small>{post.createdAt?new Date(post.createdAt).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}):'Публикации'}</small></div>
      <span>{i+1} / {posts.length}</span>
    </header>
    <div className="room-stage" data-moving={moving} onPointerDown={e=>{
      if(e.button!==0||failed)return;
      const p={x:e.clientX,y:e.clientY},ps=points.current;
      if(!ps.size)start.current=p;
      pinched.current=ps.size>0;
      ps.set(e.pointerId,p);e.currentTarget.setPointerCapture(e.pointerId);setMoving(true);
    }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {!failed&&loaded!==post.id&&<span className="room-loading" role="status">Загрузка фото…</span>}
      {failed?<button onClick={()=>{setFailed(false);setRetry(v=>v+1);}}><RefreshCw size={17}/> Загрузить ещё раз</button>:
        <img key={post.id+':'+retry} ref={photo} src={post.photoUrl} alt={post.caption||'Фото'} draggable={false}
          onLoad={()=>setLoaded(post.id)} onError={()=>setFailed(true)} style={{transform:'translate3d('+pan.x+'px,'+pan.y+'px,0) scale('+zoom+')'}}/>}
      {burst>0&&<div className="room-burst" key={burst} onAnimationEnd={e=>{if(e.target===e.currentTarget)setBurst(0);}} aria-hidden><Heart fill="currentColor" strokeWidth={0}/>{Array.from({length:8},(_,j)=><i key={j} style={{rotate:j*45+'deg'}}/>)}</div>}
    </div>
    <footer>
      {post.caption&&<p>{post.caption}</p>}
      {error&&<small role="alert">{error}</small>}
      <div className="room-actions">
        <button className="room-like" aria-label="Нравится" aria-pressed={!!post.liked} onClick={()=>post.liked?like(post,false):love()}>
          <Heart key={String(post.liked)} fill={post.liked?'currentColor':'none'}/><b>{post.likeCount||0}</b></button>
        <button aria-label={zoom>1?'Уменьшить':'Увеличить'} disabled={failed} onClick={()=>{setZoom(zoom>1?1:2);setPan(origin);}}>{zoom>1?<ZoomOut/>:<ZoomIn/>}</button>
        {!remove&&<button aria-label="Пожаловаться на фото" onClick={()=>setReport(true)}><Flag size={19}/></button>}
        {remove&&<button aria-label="Удалить публикацию" onClick={()=>remove(post)}><Trash2 size={20}/></button>}
      </div>
      <div className="film">{posts.map((p,j)=><button key={p.id} aria-current={i===j} aria-label={'Фото '+(j+1)} onClick={()=>go(j)}>
        <img src={p.photoUrl} alt="" draggable={false}/></button>)}</div>
    </footer>
    {report&&<ReportDialog target={{kind:'photos',id:post.id,parent:author.uid}} close={()=>setReport(false)}/>}
  </dialog>;
}
