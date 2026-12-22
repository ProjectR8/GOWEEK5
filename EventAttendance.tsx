import { useEffect, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { goGetEventMembers, type ApiGroupMember } from './goApi';
import { plural } from './format';

// The public event only exposes a count. Never query the members endpoint before admission.
export function useEventMembers(eventId?: string) {
  const [roster,setRoster] = useState<{id:string;members:ApiGroupMember[]}>();
  useEffect(()=>{
    setRoster(undefined);
    if (!eventId || eventId.startsWith('demo-')) return;
    let active=true;
    const timer=setTimeout(()=>{
      void goGetEventMembers({eventId}).then(({members})=>{
        if(active) setRoster({id:eventId,members});
      }).catch(()=>{}); // The public count is still available offline.
    },350);
    return ()=>{active=false;clearTimeout(timer);};
  },[eventId]);
  return roster && roster.id===eventId ? roster.members : [];
}

export function EventAttendance({members,count,capacity}:{
  members:ApiGroupMember[];count:number;capacity:number;
}) {
  const faces=members.filter(m=>m.photoUrl).slice(0,3);
  return <div className="attendance">
    {faces.length ? <span>{faces.map(m=>
      <img key={m.uid} src={m.photoUrl} alt=""/>)}</span> : <UsersRound size={20}/>}
    {count} из {capacity} {plural(capacity,['участника','участников','участников'])}
  </div>;
}
