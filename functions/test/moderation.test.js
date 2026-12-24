"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {createModeration} = require("../moderation");
const {FieldValue,createFakeDb,HttpsError} = require("./fakeDb");

function setup(){
  const {db,docs}=createFakeDb();
  for(let i=1;i<=5;i++)docs.set("profiles/tg_"+i,{name:"Имя "+i,age:i===5?25:16,isVisible:true});
  const mod=createModeration({db,FieldValue,HttpsError,requireUser:r=>r.auth.uid,ageGroup:a=>Number(a>=18),owner:u=>u==="tg_1"});
  const req=(n,data={})=>({auth:{uid:"tg_"+n,token:{firebase:{sign_in_provider:"custom"},goWeekTelegram:true}},data});
  const call=(n,data)=>mod.panel(req(n,data));
  const change=(n,action,id,tab="profiles",opts={})=>call(n,{op:"change",tab,id,action,version:"",reason:"Проверка",...opts});
  return {docs,mod,req,call,change};
}
const denied=p=>assert.rejects(p,{code:"permission-denied"});
test("Права требуют подтверждённой сессии, поля клиента и ник не учитываются",async()=>{
  const {call,req,mod,docs}=setup();
  docs.get("profiles/tg_2").role="owner";
  await denied(call(2,{op:"stats",level:"owner",uid:"tg_1"}));
  const r=req(1,{op:"stats"});
  r.auth.token.firebase.sign_in_provider="password";await denied(mod.panel(r));
  r.auth.token.firebase.sign_in_provider="custom";delete r.auth.token.goWeekTelegram;
  await denied(mod.panel(r));
  assert.equal((await call(1,{op:"stats"})).stats.profiles,5);
});
test("Только владелец назначает и отзывает модераторов, отзыв действует сразу",async()=>{
  const {call,change,docs}=setup();
  await change(1,"grant","tg_2");
  await change(1,"grant","tg_3");
  assert.equal((await call(2,{op:"stats"})).level,"moderator");
  for(const tab of ["audit","staff"])await denied(call(2,{op:"list",tab}));
  for(const action of ["grant","revoke"])await denied(change(2,action,"tg_4"));
  for(const id of ["tg_1","tg_2","tg_3"])await denied(change(2,"block",id));
  await change(1,"revoke","tg_2","staff");
  await denied(call(2,{op:"stats"})); await denied(change(2,"hide","tg_4"));
  assert.equal([...docs.keys()].filter(k=>k.startsWith("audit/")).length,3);
});
test("Блокировка и мут независимы, при разблокировке анкета остаётся скрытой до проверки",async()=>{
  const {change,req,mod,docs}=setup();
  await change(1,"mute","tg_3");await mod.restrict(req(3));await denied(mod.restrict(req(3),true));
  await change(1,"unmute","tg_3");await mod.restrict(req(3),true);
  await change(1,"block","tg_3");await denied(mod.restrict(req(3)));
  await denied(change(1,"restore","tg_3"));
  await change(1,"unblock","tg_3");assert.equal(docs.get("profiles/tg_3").isVisible,false);
  await change(1,"restore","tg_3");await mod.restrict(req(3));
});
test("Версии, допустимые действия и причина обязательны",async()=>{
  const {call,change}=setup();
  await assert.rejects(change(1,"block","tg_3","profiles",{version:"stale"}),{code:"aborted"});
  await assert.rejects(change(1,"block","tg_3","profiles",{reason:" "}),{code:"invalid-argument"});
  await assert.rejects(change(1,"grant","tg_2/abc/tg_3"),{code:"invalid-argument"});
  await assert.rejects(call(1,{op:"list",tab:"tgData"}),{code:"invalid-argument"});
  await denied(change(1,"owner","tg_3"));
});
test("Жалоба на сообщение сохраняет оригинал, удаление обновляет чат и снимает закреп",async()=>{
  const {call,req,mod,change,docs}=setup();
  const path="globalChat/g0/messages/0000000001";
  docs.set("globalChat/g0",{revision:3,pinnedSeq:1});
  docs.set(path,{uid:"tg_3",text:"Спам"});
  const r=req(2,{kind:"messages",id:"global",seq:1,reason:"Реклама"});
  await mod.report(r);await mod.report(r);
  const {rows}=await call(1,{op:"list",tab:"contentReports"});
  assert.equal(rows.length,1);assert.equal(rows[0].body,"Спам");
  docs.get(path).text="Другое";
  await assert.rejects(change(1,"removeMessage",rows[0].id,"contentReports"));
  docs.get(path).text="Спам";await change(1,"removeMessage",rows[0].id,"contentReports");
  assert.equal(docs.get(path).deleted,true);
  assert.equal(docs.get("globalChat/g0").revision,4);
  assert.equal(docs.get("globalChat/g0").pinnedSeq,0);
});
test("Модерация фото и жалобы с проверкой возрастной группы",async()=>{
  const {req,mod,change,docs}=setup();
  docs.set("profiles/tg_3/posts/post",{caption:"Фото"});
  const data={kind:"photos",parent:"tg_3",id:"post",reason:"Жалоба"};
  await denied(mod.report(req(5,data)));await mod.report(req(2,data));
  await change(1,"hide","post","photos",{parent:"tg_3"});
  assert.equal(docs.get("profiles/tg_3/posts/post").hidden,true);
  await denied(mod.report(req(2,data)));
});
test("По ссылке доступны опубликованные встречи за пределами первой страницы",async()=>{
  const {db,docs}=createFakeDb();
  const {linkedRows}=require("../linkedRows");
  for(let i=0;i<100;i++)docs.set("events/a"+i,{status:"published"});
  docs.set("events/z",{status:"published"});
  const link={kind:"event",id:"z"};
  assert.equal((await linkedRows(db,"event",link)).length,101);
  docs.get("events/z").status="hidden";
  assert.equal((await linkedRows(db,"event",link)).length,100);
  assert.equal((await linkedRows(db,"event",{kind:"event",id:"bad/path"})).length,100);
  docs.set("clubs/y",{isActive:false});
  assert.equal((await linkedRows(db,"club",{kind:"club",id:"y"})).length,0);
});
test("Скрытие обратимо для событий, сообществ и объявлений, удалённое событие не восстанавливается",async()=>{
  const {change,docs}=setup();
  for(const [tab,data,key,value] of [
    ["events",{createdBy:"tg_2"},"status","published"],
    ["clubs",{ownerUid:"tg_2"},"isActive",true],
    ["findPosts",{authorUid:"tg_2"},"status","open"]
  ]){
    const path=tab+"/a";
    docs.set(path,{...data,[key]:value});
    await change(1,"hide","a",tab);
    assert.notEqual(docs.get(path)[key],value);
    await change(1,"restore","a",tab);
    assert.equal(docs.get(path)[key],value);
  }
  docs.get("events/a").status="deleted";
  await denied(change(1,"restore","a","events"));
});
test("Запись роли без назначения владельцем не даёт прав",async()=>{
  const {call,docs}=setup();
  docs.set("staff/tg_4",{role:"moderator",by:"tg_3"});
  await denied(call(4,{op:"stats"}));
  docs.set("staff/tg_4",{role:"owner",by:"tg_1"});
  await denied(call(4,{op:"stats"}));
});
test("Скрытое фото нельзя лайкнуть, повторный лайк не удваивает счётчик",async()=>{
  const {req,docs}=setup();
  const fake=createFakeDb();for(const [k,v] of docs)fake.docs.set(k,v);
  const post="profiles/tg_2/posts/abc";
  fake.docs.set(post,{photoUrl:"example"});
  const like=require("../photoLikes").photoLikes({db:fake.db,requireUser:r=>r.auth.uid,targetUidOf:r=>r.data.targetUid,ageGroup:a=>a>=18,HttpsError});
  const r=req(3,{targetUid:"tg_2",liked:true,postId:"abc"});
  assert.equal((await like(r)).likeCount,1);
  assert.equal((await like(r)).likeCount,1);
  fake.docs.get(post).hidden=true;
  await denied(like(r));
});
