import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {ImagePlus,RotateCcw,Trash2} from 'lucide-react';
import type {ApiEvent,CoverFrame,EventChanges} from './goApi';
import Subpage from './Subpage';
import './eventEditor.css';

export const centered={zoom:1,x:50,y:50};
export function frameStyle(frame?:CoverFrame|null) {
  if(!frame)return;
  const point=frame.x+'% '+frame.y+'%';
  return {objectPosition:point,transformOrigin:point,transform:'scale('+frame.zoom+')'};
}

const clamp=(v:number,max=100)=>Math.min(max,Math.max(0,v));
type PhotoProps={src?:string;blob:Blob|null;frame:CoverFrame;disabled:boolean;
  onPhoto:(value:Blob|null)=>void;onFrame:(value:CoverFrame)=>void;
  prepare:(file:File)=>Promise<Blob>;onBusy:(busy:boolean)=>void};
export function EventPhoto({src,blob,frame,disabled,onPhoto,onFrame,prepare,onBusy}:PhotoProps){
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');
  const input=useRef<HTMLInputElement>(null);
  const image=useRef<HTMLImageElement>(null);
  const pointers=useRef(new Map<number,{x:number;y:number}>());
  useEffect(()=>{
    if(!blob){setPreview('');return;}
    const url=URL.createObjectURL(blob);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  const pick=async(file:File)=>{
    setError(''); onBusy(true);
    try{onPhoto(await prepare(file));onFrame(centered);}
    catch(e){setError(e instanceof Error?e.message:'Фото не открывается');}
    finally{onBusy(false);}
  };
  const move=(e:PointerEvent<HTMLDivElement>)=>{
    const ps=pointers.current,prev=ps.get(e.pointerId),img=image.current;
    if(!prev||!img?.naturalWidth||disabled)return;
    const x=e.clientX,y=e.clientY;
    ps.set(e.pointerId,{x,y});
    const second=[...ps.entries()].find(([id])=>id!==e.pointerId)?.[1];
    if(second){
      const ratio=Math.hypot(x-second.x,y-second.y)/Math.max(1,Math.hypot(prev.x-second.x,prev.y-second.y));
      onFrame({...frame,zoom:Math.max(1,clamp(frame.zoom*ratio,4))});
      return;
    }
    const w=img.clientWidth,h=img.clientHeight;
    const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight)*frame.zoom;
    const dx=img.naturalWidth*scale-w,dy=img.naturalHeight*scale-h;
    onFrame({...frame,x:dx>1?clamp(frame.x-100*(x-prev.x)/dx):frame.x,
      y:dy>1?clamp(frame.y-100*(y-prev.y)/dy):frame.y});
  };
  return <div className="event-photo">
    <input ref={input} hidden type="file" accept="image/*" disabled={disabled} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';if(file)void pick(file);
    }}/>
    {(preview||src)&&<>
      <div className="frame-window" data-no-back-swipe onPointerDown={e=>{
        if(disabled)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      }} onPointerMove={move} onLostPointerCapture={e=>pointers.current.delete(e.pointerId)}>
        <img ref={image} alt="Обложка события" draggable={false} src={preview||src} style={frameStyle(frame)}/>
      </div>
      <div className="frame-zoom"><button type="button" aria-label="Сбросить кадр" disabled={disabled} onClick={()=>onFrame(centered)}><RotateCcw size={17}/></button>
        <input aria-label="Масштаб обложки" type="range" min="1" max="4" step="0.01" value={frame.zoom} disabled={disabled}
          onChange={e=>onFrame({...frame,zoom:Number(e.target.value)})}/>
        <output>{frame.zoom.toFixed(1)}×</output>
      </div>
      <small>Двигай фото или меняй масштаб двумя пальцами</small>
    </>}
    <div className="frame-actions">
      <button type="button" disabled={disabled} onClick={()=>input.current?.click()}><ImagePlus size={18}/>{src||preview?'Заменить фото':'Добавить фото'}</button>
      {(src||preview)&&<button aria-label="Убрать фото" type="button" disabled={disabled} onClick={()=>{onPhoto(null);onFrame(centered);setError('');}}><Trash2 size={18}/></button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export type EditedEvent=EventChanges & {frame:CoverFrame;photo:Blob|null|undefined};
export function EventEditor({item,categories,prepare,save,close,busy,setBusy}:{
  item:Omit<ApiEvent,'status'|'createdBy'>;categories:string[];prepare:PhotoProps['prepare'];save:(draft:EditedEvent)=>Promise<void>;
  close:()=>void;busy:boolean;setBusy:PhotoProps['onBusy'];
}){
  const [original]=useState(item);
  const [frame,setFrame]=useState(original.frame??centered);
  const [photo,setPhoto]=useState<Blob|null>();
  const [error,setError]=useState('');
  return <Subpage variant="event-editor" title="Изменить событие" onClose={close}>
    <form onSubmit={async e=>{
      e.preventDefault();if(busy)return;
      const data=new FormData(e.currentTarget);
      const read=(key:string)=>String(data.get(key)??'').trim();
      const place=read('place'),title=read('title'),description=read('description');
      if(!place||!title||!description){setError('Заполни название, описание и место');return;}
      setError('');
      try{await save({place,title,description,capacity:Number(read('capacity')),date:read('date'),time:read('time'),category:read('category'),frame,photo});}
      catch(e){setError(e instanceof Error?e.message:'Не удалось сохранить событие');}
    }}>
      <EventPhoto src={photo===undefined?original.coverUrl:undefined} blob={photo??null} frame={frame} disabled={busy}
        onPhoto={setPhoto} onFrame={setFrame} prepare={prepare} onBusy={setBusy}/>
      <fieldset disabled={busy}>
        <label>Название<input name="title" required maxLength={70} defaultValue={original.title}/></label>
        <label>Описание<textarea name="description" rows={4} required maxLength={500} defaultValue={original.description}/></label>
        <div><label>Дата<input type="date" name="date" required defaultValue={original.date}/></label>
          <label>Время<input type="time" name="time" required defaultValue={original.time}/></label></div>
        <label>Место<input name="place" required maxLength={100} defaultValue={original.place}/></label>
        {original.lat!=null&&<small>При смене адреса старая точка на карте исчезнет.</small>}
        <div><label>Категория<select name="category" defaultValue={original.category}>
          {[...new Set([...categories,original.category])].map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label>Мест<input name="capacity" type="number" inputMode="numeric" required min={Math.max(2,item.participantCount)} max={200} defaultValue={original.capacity}/></label></div>
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      <button className="save-event" disabled={busy}>{busy?'Подожди…':'Сохранить изменения'}</button>
    </form>
  </Subpage>;
}
