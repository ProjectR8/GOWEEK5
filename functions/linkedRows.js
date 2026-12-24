"use strict";

// Keep the shared item available on subsequent refreshes, even outside the first page.
// Only the two public lists are supported. Club age filtering still runs in getClubData.
async function linkedRows(db,kind,link) {
  const event=kind==="event";
  const col=db.collection(event?"events":"clubs");
  const field=event?"status":"isActive", value=event?"published":true;
  const {docs}=await col.where(field,"==",value).limit(event?100:200).get();
  const id=link?.id;
  if(link?.kind!==kind || typeof id!=="string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) ||
    /^__.*__$/.test(id) || docs.some(doc=>doc.id===id))return docs;
  const item=await col.doc(id).get();
  return item.exists && item.data()[field]===value ? [...docs,item] : docs;
}
module.exports={linkedRows};
