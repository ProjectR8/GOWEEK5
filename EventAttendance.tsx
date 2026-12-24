import { useEffect, useState } from 'react';
import { UsersRound, ChevronRight } from 'lucide-react';
import type {ApiGroupMember} from './goApi';
import type {makePreviews} from './previewCache';
import { plural } from './format';

// The public event only exposes a count. Never query the members endpoint before admission.
export type MemberStore=ReturnType<typeof makePreviews>;
export function useEventMembers(store:MemberStore,eventId?:string,count?:number) {
  const [snapshot,save]=useState<{store:MemberStore;id:string;members:ApiGroupMember[]}>();
  const id=eventId&&!eventId.startsWith('demo-')?eventId:undefined;
  const fresh=id?store.roster(id):undefined;
  useEffect(()=>{
    if(!id){save(undefined);return;}
    let active=true;
    const refresh=()=>{
      if(document.hidden||store.roster(id))return;
      void store.loadRoster(id).then(members=>{
        if(active)save({store,id,members});
      }).catch(()=>{if(active)save(undefined);}); // Keep the public count available if offline.
    };
    if(fresh)save({store,id,members:fresh});else refresh();
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;document.removeEventListener('visibilitychange',refresh);};
  },[store,id,count,fresh]);
  return fresh??(snapshot && snapshot.store===store && snapshot.id===id?snapshot.members:[]);
}

export function EventAttendance({members,count,capacity,onOpen}:{
  onOpen:()=>void;
  members:ApiGroupMember[];count:number;capacity:number;
}) {
  const faces=members.filter(m=>m.photoUrl).slice(0,3);
  return <button className="attendance" type="button" onClick={onOpen}>
    {faces.length ? <span>{faces.map(m=>
      <img key={m.uid} src={m.photoUrl} alt=""/>)}</span> : <UsersRound size={20}/>}
    {count} из {capacity} {plural(capacity,['участника','участников','участников'])}
    <ChevronRight size={16}/>
  </button>;
}
