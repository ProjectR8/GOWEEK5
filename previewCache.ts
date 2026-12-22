import { goGetEventMessages, goGetGlobalMessages, type ApiGroupMessage } from './goApi';

type Last = ApiGroupMessage | undefined;

// One in-memory cache per authenticated screen. Never persist messages to storage.
export function makePreviews() {
  const cache = new Map<string,{time:number;value:Last}>();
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
    reset(id:string){cache.delete(id);pending.delete(id);},
    watch(id:string,put:(value:Last)=>void) {
      let alive=true;
      const run=()=>{void load(id).then(v=>{if(alive)put(v);}).catch(()=>{}).finally(()=>{active--;pump();});};
      queue.set(id,run);
      pump();
      return ()=>{alive=false;if(queue.get(id)===run)queue.delete(id);};
    }
  };
}
