"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createEventHandlers } = require("../goEvents");
const { createChatHandlers } = require("../goChat");
const { createFakeDb, FieldValue, HttpsError } = require("./fakeDb");

function setup(event) {
  const fake = createFakeDb();
  const options = {
    db: fake.db, FieldValue, HttpsError, now: fake.now,
    ageGroup: age => Number(age >= 18),
    requireUser: request => request.uid,
    cleanString: (v,n) => String(v ?? "").trim().slice(0,n),
  };
  const handlers = event ? createEventHandlers(options) : createChatHandlers(options);
  const scope = event ? "Event" : "Global";
  const room = event ? "events/demo" : "globalChat/g0";
  for (const uid of ["a","b","outside"]) {
    fake.docs.set("profiles/"+uid,{age:uid==="outside"?20:16,name:uid});
  }
  if(event) {
    fake.docs.set(room,{status:"published",createdBy:"a"});
    fake.docs.set(room+"/participants/b",{});
  }
  const call = (op, uid, data) => handlers["go"+op.replace("Room",scope)]({uid,data:{eventId:"demo",...data}});
  const send = (uid,replyTo) => call("SendRoomMessage",uid,{text:"initial",clientId:"abcdefgh"+uid,replyTo});
  const mutate = (uid,action,text,expectedRevision=0) => call("MutateRoomMessage",uid,{seq:1,action,text,expectedRevision});
  const poll = revision => call("GetRoomMessages","b",{revision,afterSeq:2});
  return {fake,room,send,mutate,poll,call};
}

for (const event of [true,false]) {
  const label=event?"event":"global";
  test(label+" · edit, reply, retry and deletion across readers", async () => {
    const {fake,room,send,mutate,poll,call}=setup(event);
    await send("a");
    await assert.rejects(send("b",99),{code:"failed-precondition"});
    assert.equal((await send("b",1)).message.replyTo,1);
    await assert.rejects(mutate("a","edit","  "),{code:"invalid-argument"});
    await mutate("a","edit","Updated");
    assert.equal((await send("a")).message.text,"Updated");
    const page=await poll(0);
    assert.deepEqual(page.messages,[]);
    assert.equal(page.changes[0].text,"Updated");
    assert.equal(page.changes[0].edited,true);
    await assert.rejects(mutate("a","edit","stale"),{code:"aborted"});
    await mutate("a","delete");
    const next=await poll(page.revision);
    assert.equal(next.changes[0].deleted,true);
    assert.equal(next.changes[0].text,"");
    assert.equal((await send("a")).message.deleted,true);
    assert.equal(fake.docs.get(room+"/msgDedupe/a_abcdefgha").text,undefined);
    assert.equal((await poll(next.revision)).changes,undefined);
    const latest=await call("GetRoomMessages","b",{beforeSeq:Number.MAX_SAFE_INTEGER,limit:1});
    assert.equal(latest.messages[0].replyTo,1);
    await assert.rejects(mutate("a","edit","resurrect",2),{code:"failed-precondition"});
  });
  test(label+" · scope, ownership and organizer permissions",async()=>{
    const {send,mutate,poll}=setup(event);
    await send("a");
    for(const action of ["delete","edit","pin","unpin"]){
      await assert.rejects(mutate("b",action,"X"),{code:"permission-denied"});
      await assert.rejects(mutate("outside",action,"X"),{code:event?"permission-denied":"failed-precondition"});
    }
    if(!event) return assert.rejects(mutate("a","pin"),{code:"permission-denied"});
    await mutate("a","pin");
    assert.equal((await poll(0)).pinnedSeq,1);
    await mutate("a","unpin");
    assert.equal((await poll(0)).pinnedSeq,0);
    await mutate("a","pin");
    await mutate("a","delete");
    assert.equal((await poll(0)).pinnedSeq,0);
  });
}
