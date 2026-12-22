// A single touch sample, no scroll or animation-frame listeners.
export function lightAtTouch(event:React.PointerEvent<HTMLElement>) {
  if(!(event.target instanceof Element))return;
  const lens=event.target.closest<HTMLElement>('.bottom-nav,.quick-tile,.g-icon,.inbox-search,.chat-input,.inbox-global,.settings-list,.go-links,.wizard-actions');
  if(!lens || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const bounds=lens.getBoundingClientRect();
  const x=Math.max(0,Math.min(100,100*(event.clientX-bounds.left)/bounds.width));
  lens.style.setProperty('--light',x+'%');
  if (!lens.animate || document.documentElement.classList.contains('lite')) return;
  const rim=getComputedStyle(lens).boxShadow;
  if(rim==='none') return;
  lens.animate([{boxShadow:rim},{boxShadow:'inset 0 3px 12px #ffffff24,0 5px 16px #09042226',offset:.2},{boxShadow:rim}],{duration:340});
}
