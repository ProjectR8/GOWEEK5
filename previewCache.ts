import { goGetEventMessages, goGetGlobalMessages, type ApiEventGroup, type ApiGroupMessage } from './goApi';

type Last = ApiGroupMessage | undefined;

// One in-memory cache per authenticated screen. Never persist messages to storage.
export function makePreviews() {
  const cache = new Map<string,{time:number;value:Last}>();
  const opening=new Map<string,Promise<ApiEventGroup>>();
  const rooms = new Map<string,{time:number;group:ApiEventGroup;after:number}>();
  const pending = new Map<string,Promise<Last>>();
  const queue = new Map<string,()=>void>();
  let active=0;
  function pump() {
    while(active<3 && queue.size) {
      const [id,run] = queue.entries().next().value!;
      queue.delete(id);
      active++;
      run();
    }
  }
  function load(id:string) {
    const fresh=cache.get(id);
    if(fresh && Date.now()-fresh.time<20000) return Promise.resolve(fresh.value);
    const running=pending.get(id);
    if(running) return running;
    const task=(id==='global' ? goGetGlobalMessages({beforeSeq:Number.MAX_SAFE_INTEGER,limit:1}) : goGetEventMessages({eventId:id,beforeSeq:Number.MAX_SAFE_INTEGER,limit:1}))
      .then(({messages})=>{
        const value=messages.at(-1);
        if(pending.get(id)===task) {
          if(cache.size>=24) cache.delete(cache.keys().next().value!);
          cache.set(id,{time:Date.now(),value});
        }
        return value;
      }).finally(()=>{if(pending.get(id)===task) pending.delete(id);});
    pending.set(id,task);
    return task;
  }
  return {
    open(id:string,fetchRoom:()=>Promise<ApiEventGroup>){
      const pendingRoom=opening.get(id);
      if(pendingRoom)return pendingRoom;
      const task=fetchRoom().finally(()=>{if(opening.get(id)===task)opening.delete(id);});
      opening.set(id,task);
      return task;
    },
    peek(id:string){return cache.get(id)?.value;},
    room(id:string){
      const entry=rooms.get(id);
      return entry && Date.now()-entry.time<60000 ? entry : undefined;
    },
    remember(id:string,group:ApiEventGroup,after:number){
      rooms.delete(id);
      if(rooms.size>=8) rooms.delete(rooms.keys().next().value!);
      const time=Date.now();
      rooms.set(id,{time,group,after});
      pending.delete(id);
      if(cache.size>=24) cache.delete(cache.keys().next().value!);
      cache.set(id,{time,value:group.messages.at(-1)});
    },
    forget(id:string){opening.delete(id);cache.delete(id);pending.delete(id);rooms.delete(id);},
    retain(ids:Set<string>){
      for(const id of [...opening.keys(),...rooms.keys(),...cache.keys(),...pending.keys()]){
        if(id!=='global'&&!ids.has(id)) this.forget(id);
      }
    },
    watch(id:string,put:(value:Last)=>void) {
      let alive=true;
      const run=()=>{void load(id).then(v=>{if(alive)put(cache.get(id)?.value??v);}).catch(()=>{}).finally(()=>{active--;pump();});};
      queue.set(id,run);
      pump();
      return ()=>{alive=false;if(queue.get(id)===run)queue.delete(id);};
    }
  };
}
