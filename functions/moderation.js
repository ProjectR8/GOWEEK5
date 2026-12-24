"use strict";
const {createHash}=require("node:crypto");
const hash=s=>createHash("sha256").update(s).digest("hex");
// Pinned server-side identity. No user-controlled or first-login owner registration.
const isOwner=uid=>hash(uid)==="0f75a5801a541a8484c90a4064773211ee785e29d6054d3df4abbb2536127f25";
const user=id=>typeof id==="string" && /^tg_[1-9]\d{0,15}$/.test(id);
const valid=id=>typeof id==="string" && /^[A-Za-z0-9_-]{1,160}$/.test(id);
const tables=["profiles","events","clubs","findPosts","reports","findReports","contentReports","staff","audit","photos"];
const queues=["reports","findReports","contentReports"];
const ms=v=>v?.toMillis?.()||null;
const version=s=>s.updateTime?[s.updateTime.seconds,s.updateTime.nanoseconds].join("."):"";
const authorOf=(tab,id,d,parent)=>tab==="profiles"||tab==="staff"?id:tab==="photos"?parent:
  d.ownerUid||d.createdBy||d.authorUid||d.toUid||"";
const hidden=(tab,d)=>tab==="profiles"?!d.isVisible:tab==="events"?d.status!=="published":
  tab==="clubs"?!d.isActive:tab==="findPosts"?d.status!=="open":!!d.hidden;
function createModeration({db,FieldValue,HttpsError,requireUser,ageGroup,owner=isOwner}){
  const fail=(message="Недостаточно прав",code="permission-denied")=>{throw new HttpsError(code,message)};
  const check=(v)=>{if(!v)fail("Проверь данные","invalid-argument")};
  const coll=t=>db.collection(t);
  const collection=(tab,parent)=>{
    check(tables.includes(tab));
    if(tab==="photos"){check(user(parent));return coll("profiles").doc(parent).collection("posts");}
    return coll(tab);
  };
  const stamp=()=>FieldValue.serverTimestamp();
  async function role(request,tx){
    const uid=requireUser(request);
    if(!user(uid)||request.auth?.token?.goWeekTelegram!==true||request.auth?.token?.firebase?.sign_in_provider!=="custom")return null;
    if(owner(uid))return "owner";
    const ref=coll("staff").doc(uid);
    const grant=await (tx?tx.get(ref):ref.get());
    const record=grant.data();
    return record?.role==="moderator"&&user(record.by)&&owner(record.by)?"moderator":null;
  }
  async function access(request,tx){
    const level=await role(request,tx);
    if(!level)fail();
    return level;
  }
  async function restrict(request,chat=false){
    const uid=requireUser(request);
    const flags=(await coll("restrictions").doc(uid).get()).data();
    if(flags?.blocked || (chat && flags?.muted))fail(flags.blocked?"Публикации и действия ограничены. Обратись в поддержку":"Отправка сообщений ограничена");
  }
  async function stats(){
    const queries={profiles:coll("profiles"),visible:coll("profiles").where("isVisible","==",true),
      events:coll("events").where("status","==","published"),clubs:coll("clubs").where("isActive","==",true),
      matches:coll("matches"),findPosts:coll("findPosts").where("status","==","open"),
      reports:coll("reports"),contentReports:coll("contentReports"),findReports:coll("findReports"),
      blocked:coll("restrictions").where("blocked","==",true),staff:coll("staff")};
    const count=async q=>(await q.count().get()).data().count;
    const values=await Promise.all(Object.entries(queries).map(async([k,q])=>{
      // Older reports have no closed flag.
      const [all,closed]=await Promise.all([count(q),queues.includes(k)?count(q.where("closed","==",true)):0]);
      return [k,Math.max(0,all-closed)];
    }));
    return Object.fromEntries(values);
  }
  async function list(data,level){
    const {tab,parent,cursor,focus}=data;
    if((tab==="staff"||tab==="audit")&&level!=="owner")fail();
    const ref=collection(tab,parent);
    let docs;
    if(focus){
      check(valid(focus)); const doc=await ref.doc(focus).get();docs=doc.exists?[doc]:[];
    }else{
      let query=queues.includes(tab)||tab==="audit"?ref.orderBy("createdAt","desc"):ref;
      if(cursor){
        check(valid(cursor));const snap=await ref.doc(cursor).get();
        if(!snap.exists)fail("Обнови список","aborted");
        query=query.startAfter(snap);
      }
      docs=(await query.limit(31).get()).docs;
    }
    const rows=await Promise.all(docs.slice(0,30).map(async s=>{
      const d=s.data(),id=s.id,uid=authorOf(tab,id,d,parent);
      const base={id,version:version(s),uid,at:ms(d.createdAt)||ms(d.updatedAt)};
      if(tab==="audit")return {...base,title:d.action,body:d.reason,uid:d.actor,subject:d.subject};
      if(queues.includes(tab))return {...base,title:d.reason||"Жалоба",body:d.excerpt||"",closed:!!d.closed,
        target:d.target||d.postId||d.toUid,kind:d.kind||(tab==="reports"?"profiles":"findPosts"),parent:d.parent||""};
      let extra={};
      if(tab==="profiles"||tab==="staff"){
        check(user(id));
        const [staff,lock,profile]=await Promise.all([coll("staff").doc(id).get(),coll("restrictions").doc(id).get(),
          tab==="staff"?coll("profiles").doc(id).get():s]);
        const p=profile.data()||{};
        extra={role:owner(id)?"owner":staff.exists?"moderator":"user",blocked:!!lock.data()?.blocked,muted:!!lock.data()?.muted,
          title:p.name||id,body:[p.city,p.bio].filter(Boolean).join(" · "),photo:p.photoUrl||""};
      }
      const fixed=tab==="events"&&!["published","hidden"].includes(d.status)||
        tab==="findPosts"&&!["open","hidden"].includes(d.status)||tab==="clubs"&&(!uid||d.isBuiltin);
      return {...base,title:d.title||d.caption||id,body:d.description||"",photo:d.coverUrl||d.photoUrl||"",
        hidden:hidden(tab,d),fixed:!!fixed,...extra};
    }));
    return {rows,next:docs.length>30?docs[29].id:null};
  }

  async function perform(request,data){
    const {tab,id,parent,action,reason}=data;
    check(typeof reason==="string"&&reason.trim().length>=3&&reason.length<=240&&valid(id)&&typeof action==="string");
    check(tab==="photos"||parent==null);
    const ref=collection(tab,parent).doc(id),actor=requireUser(request);
    return db.runTransaction(async tx=>{
      const level=await access(request,tx);
      const snap=await tx.get(ref);
      if(!snap.exists)fail("Запись не найдена","not-found");
      if(data.version!==version(snap))fail("Запись изменилась. Обнови список","aborted");
      const d=snap.data(),uid=authorOf(tab,id,d,parent);
      if(queues.includes(tab)&&["resolve","reopen"].includes(action)){
        check(!!d.closed!==(action==="resolve"));
        tx.update(ref,{closed:action==="resolve",reviewedAt:stamp(),reviewedBy:actor});
      }else{
        check(user(uid));
        if(uid===actor||owner(uid))fail();
        const staff=coll("staff").doc(uid);
        const targetStaff=(await tx.get(staff)).exists;
        if(targetStaff && level!=="owner")fail();
        if(action==="grant"||action==="revoke"){
          if(level!=="owner")fail();
          check((tab==="profiles"&&action==="grant")||((tab==="profiles"||tab==="staff")&&action==="revoke"));
          if(action==="grant"){
            const lock=await tx.get(coll("restrictions").doc(uid));
            check(!targetStaff&&d.isVisible===true&&!lock.data()?.blocked&&!lock.data()?.muted);
            tx.set(staff,{role:"moderator",by:actor,createdAt:stamp()});
          }else{check(targetStaff);tx.delete(staff);}
        }else if(tab==="profiles"&&["block","unblock","mute","unmute"].includes(action)){
          if(targetStaff)fail();
          const lock=coll("restrictions").doc(uid);
          const old=(await tx.get(lock)).data()||{};
          const key=action.endsWith("mute")?"muted":"blocked",value=!action.startsWith("un");
          check(!!old[key]!==value);
          tx.set(lock,{[key]:value,at:stamp()},{merge:true});
          if(key==="blocked"&&value)tx.update(ref,{isVisible:false});
        }else if(action==="hide"||action==="restore"){
          const hide=action==="hide";
          check(hide!==hidden(tab,d));
          if(tab==="profiles"){
            if(!hide && (await tx.get(coll("restrictions").doc(uid))).data()?.blocked)fail("Сначала сними блокировку");
            tx.update(ref,{isVisible:!hide});
          }else if(tab==="photos")tx.update(ref,{hidden:hide});
          else if(tab==="clubs"&&!d.isBuiltin)tx.update(ref,{isActive:!hide});
          else if(tab==="events"&&["published","hidden"].includes(d.status))tx.update(ref,{status:hide?"hidden":"published"});
          else if(tab==="findPosts"&&["open","hidden"].includes(d.status))tx.update(ref,{status:hide?"hidden":"open"});
          else fail();
        }else if(tab==="contentReports"&&action==="removeMessage"&&d.kind==="messages"){
          check(valid(d.target)&&Number.isSafeInteger(d.seq)&&d.seq>0&&!d.closed);
          const room=coll(d.global?"globalChat":"events").doc(d.target);
          const msg=room.collection("messages").doc(String(d.seq).padStart(10,"0"));
          const [roomSnap,original]=await Promise.all([tx.get(room),tx.get(msg)]);
          const m=original.data();
          check(roomSnap.exists&&m&&m.uid===uid&&!m.deleted&&m.text===d.excerpt);
          const revision=(roomSnap.data().revision||0)+1;
          tx.update(msg,{text:"",deleted:true,replyTo:null,revision});
          tx.update(room,{revision,...(roomSnap.data().pinnedSeq===d.seq?{pinnedSeq:0}:{})});
          if(!d.global&&valid(m.clientId))tx.set(room.collection("msgDedupe").doc(uid+"_"+m.clientId),{seq:d.seq});
          tx.update(ref,{closed:true,reviewedAt:stamp(),reviewedBy:actor});
        }else fail();
      }
      tx.set(coll("audit").doc(),{actor,subject:[tab,parent||"",id].filter(Boolean).join("/"),action,reason:reason.trim(),createdAt:stamp()});
      return {success:true};
    });
  }
  async function panel(request){
    const data=request.data||{};
    if(data.op==="change")return perform(request,data);
    const level=await access(request);
    if(data.op==="stats")return {level,stats:await stats()};
    check(data.op==="list");
    return {level,...await list(data,level)};
  }
  async function report(request){
    const uid=requireUser(request);
    const {kind,id,parent,seq,reason}=request.data||{};
    check(["events","clubs","photos","messages"].includes(kind)&&valid(id)&&typeof reason==="string"&&reason.trim().length>=3&&reason.length<=200);
    const me=(await coll("profiles").doc(uid).get()).data();
    if(!me)fail();
    const global=kind==="messages"&&id==="global";
    const target=global?"g"+ageGroup(me.age):id;
    let toUid,excerpt="";
    if(kind==="messages"){
      check(Number.isSafeInteger(seq)&&seq>0);
      const room=coll(global?"globalChat":"events").doc(target);
      if(!global){
        const evt=(await room.get()).data();
        if(evt?.status!=="published"||!(await room.collection("participants").doc(uid).get()).exists)fail();
      }
      const m=(await room.collection("messages").doc(String(seq).padStart(10,"0")).get()).data();
      if(!m||m.deleted)fail();
      toUid=m.uid;excerpt=m.text;
    }else{
      const data=(await collection(kind,parent).doc(id).get()).data();
      if(!data||hidden(kind,data))fail();
      if(kind==="events"){
        if(!user(data.createdBy))fail();
        const org=(await coll("profiles").doc(data.createdBy).get()).data();
        if(!org||ageGroup(org.age)!==ageGroup(me.age))fail();
      }
      if(kind==="photos"){
        const p=(await coll("profiles").doc(parent).get()).data();
        if(!p?.isVisible||ageGroup(p.age)!==ageGroup(me.age))fail();
      }
      if((kind==="clubs"||kind==="events")&&data.ageGroup!=null&&data.ageGroup!==ageGroup(me.age))fail();
      toUid=authorOf(kind,id,data,parent);
      excerpt=data.title||data.caption||"";
    }
    check(user(toUid)&&toUid!==uid);
    const key=hash(JSON.stringify([uid,kind,target,kind==="photos"?parent:null,kind==="messages"?seq:null]));
    const ref=coll("contentReports").doc(key);
    await db.runTransaction(async tx=>{
      const before=await tx.get(ref);
      if(before.exists&&!before.data().closed&&before.data().excerpt===excerpt)return;
      tx.set(ref,{fromUid:uid,toUid,kind,target,global,excerpt,reason:reason.trim(),createdAt:stamp(),
        ...(kind==="messages"?{seq}:{}),...(kind==="photos"?{parent}:{})});
    });
    return {success:true};
  }
  return {role,restrict,panel,report};
}
module.exports={createModeration,isOwner};
