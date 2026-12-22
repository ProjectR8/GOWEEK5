// A single touch sample, no scroll or animation-frame listeners.
export function lightAtTouch(event:React.PointerEvent<HTMLElement>) {
  if(!(event.target instanceof Element))return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const button=event.target.closest<HTMLButtonElement>('button:not(:disabled)');
  const icon=button?.querySelector('svg');
  if(icon && !button?.closest('.wheel-stage,.leaflet-container,.people-wheel,.nav-create') && icon.animate){
    icon.animate([{scale:'1'},{scale:'.84',offset:.19},{scale:'1.045',offset:.67},{scale:'1'}],
      {duration:330,easing:'cubic-bezier(.22,.74,.36,1)'});
  }
  const lens=event.target.closest<HTMLElement>('.bottom-nav,.home-quick,.quick-tile,.g-icon,.inbox-search,.chat-input,.inbox-global,.settings-list,.go-links,.wizard-actions');
  if(!lens)return;
  const surface=lens.closest<HTMLElement>('.home-quick') || lens;
  const bounds=surface.getBoundingClientRect();
  const x=Math.max(0,Math.min(100,100*(event.clientX-bounds.left)/bounds.width));
  surface.style.setProperty('--light',x+'%');
  if (!lens.animate || document.documentElement.classList.contains('lite')) return;
  const rim=getComputedStyle(lens).boxShadow;
  if(rim==='none') return;
  lens.animate([{boxShadow:rim},{boxShadow:'inset 0 3px 12px #ffffff24,0 5px 16px #09042226',offset:.2},{boxShadow:rim}],{duration:340});
}
