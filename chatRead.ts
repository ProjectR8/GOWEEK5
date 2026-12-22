// Only sequence numbers, scoped to this Telegram account and tab. Unknown history
// has no reliable unread count until the user has seen the end of the chat.
export function unreadCount(uid:string,id:string,latest:number) {
  try {
    const value=sessionStorage.getItem('go:read:'+uid+':'+id);
    return value===null ? 0 : Math.max(0,latest-Number(value));
  } catch {return 0;}
}
export function markSeen(uid:string,id:string,seq:number) {
  if(!seq || document.hidden) return;
  try {
    const key='go:read:'+uid+':'+id;
    if(Number(sessionStorage.getItem(key))<seq) sessionStorage.setItem(key,String(seq));
  } catch { /* Storage is optional in embedded browsers. */ }
}
