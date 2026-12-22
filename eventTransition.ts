/** Expand from the selected wheel card with a single timeline. */
const origins = new WeakMap<HTMLElement, HTMLElement>();
const FULL = 'inset(0px 0px 0px 0px round 0px)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// A second img with the same URL can still spend a few frames decoding in WebView.
// Keep the wheel's decoded pixels over the fallback until the detail image can paint.
function bridgeCover(page:HTMLElement,card:HTMLElement) {
  const source=card.querySelector<HTMLImageElement>('img.cover-photo.is-ready');
  const target=page.querySelector<HTMLImageElement>('.meeting-poster img.cover-photo');
  if(!source?.naturalWidth || !target || target.src!==source.src || target.complete) return;
  const layer=document.createElement('canvas');
  const scale=Math.min(1,960/Math.max(source.naturalWidth,source.naturalHeight));
  layer.width=Math.round(source.naturalWidth*scale);
  layer.height=Math.round(source.naturalHeight*scale);
  const ctx=layer.getContext('2d');
  if(!ctx) return;
  ctx.drawImage(source,0,0,layer.width,layer.height);
  layer.className='cover-photo is-ready';
  layer.setAttribute('aria-hidden','true');
  target.after(layer);
  const clear=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>layer.remove()));
  target.addEventListener('load',clear,{once:true});
  target.addEventListener('error',clear,{once:true});
}

function transition(page:HTMLElement, card:HTMLElement, closing:boolean) {
  const panel = page.querySelector<HTMLElement>('.meeting-poster')!;
  const from = card.getBoundingClientRect();
  const to = panel.getBoundingClientRect();
  const bounds = page.getBoundingClientRect();
  const clip = 'inset('+[from.top-bounds.top,bounds.right-from.right,bounds.bottom-from.bottom,
    from.left-bounds.left].map(d=>d+'px').join(' ')+' round 24px)';
  const dx=from.left+from.width/2-to.left-to.width/2;
  const dy=from.top+from.height/2-to.top-to.height/2;
  const sx=from.width/to.width, sy=from.height/to.height;
  const shift='translate3d('+dx+'px,'+dy+'px,0) scale('+sx+','+sy+')';
  const opts:KeyframeAnimationOptions = {
    duration:closing?285:360, easing:closing?'cubic-bezier(.42,0,.68,1)':'cubic-bezier(.22,.78,.22,1)',
    fill:closing?'forwards':'none',
  };
  const play=(el:Element,frames:Keyframe[])=>el.animate(closing?frames.reverse():frames,opts);
  // Keep layout fixed. Compensate for the changing crop on the inner photo,
  // so its aspect ratio stays constant as the portrait becomes a landscape.
  const art=panel.querySelector<HTMLElement>('.ep-cover')!;
  play(art,[{transform:shift},{transform:'none'}]);
  const crops=Array.from({length:13},(_,i)=>{
    const x=sx+(1-sx)*i/12, y=sy+(1-sy)*i/12;
    const k=Math.max(x,y);
    return {transform:'scale('+(k/x)+','+(k/y)+')'};
  });
  art.querySelectorAll('.cover-photo,.art').forEach(el=>play(el,[...crops]));
  page.querySelectorAll(':scope > :not(.pc), .pc-tabs, .pc-foot').forEach(el=>{
    const hidden={opacity:0,translate:'0 10px'};
    play(el,[hidden,hidden,{opacity:1,translate:'0 0'}]);
  });
  return play(page,[{clipPath:clip},{clipPath:FULL}]);
}

export function expandEventPage(card:HTMLElement) {
  const page=document.querySelector<HTMLElement>('.event-page');
  if(!page) return;
  origins.set(page,card);
  bridgeCover(page,card);
  if(reduced()) return;
  page.style.animation='none';
  transition(page,card,false);
}

export function collapseEventPage(done:()=>void) {
  const page=document.querySelector<HTMLElement>('.event-page');
  if(!page || reduced()) return done();
  if(page.dataset.closing) return;
  page.dataset.closing='true';
  page.style.pointerEvents='none';
  const card=origins.get(page);
  const onCover=page.querySelector('.pc')?.getAttribute('data-active')==='cover';
  const moving=page.getAnimations().length || page.querySelector('.event-pane')?.getAnimations().length;
  const motion=card?.isConnected && onCover && !moving
    ? transition(page,card,true)
    : page.animate([{transform:getComputedStyle(page).transform},{transform:'translateX(100%)'}],
        {duration:230,easing:'cubic-bezier(.36,0,.7,.5)',fill:'forwards'});
  const finish=()=>{if(page.isConnected) done();};
  motion.finished.then(finish,finish);
}
