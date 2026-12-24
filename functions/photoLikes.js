"use strict";

function photoView(doc,uid){
  const post=doc.data();
  const likes=post.likedBy || [];
  return {id:doc.id,photoUrl:post.photoUrl||"",caption:post.caption||"",
    createdAt:post.createdAt?.toMillis?.()??null,liked:likes.includes(uid),likeCount:likes.length};
}

// Explicit desired state makes retries safe. Never send the list of UIDs to readers.
function photoLikes({db,requireUser,targetUidOf,ageGroup,HttpsError}){
  return async request=>{
    const uid=requireUser(request),owner=targetUidOf(request);
    const {postId,liked}=request.data;
    if(typeof postId!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(postId)||owner.includes("/")||typeof liked!=="boolean")
      throw new HttpsError("invalid-argument","Проверь данные публикации");
    const profiles=db.collection("profiles"),target=profiles.doc(owner);
    const ref=target.collection("posts").doc(postId);
    return db.runTransaction(async tx=>{
      const [me,author,snap]=await Promise.all([tx.get(profiles.doc(uid)),tx.get(target),tx.get(ref)]);
      if(!me.exists||!author.exists||!author.data().isVisible||!snap.exists||snap.data()?.hidden||
         ageGroup(me.data().age)!==ageGroup(author.data().age))
        throw new HttpsError("permission-denied","Публикация недоступна");
      const users=new Set(snap.data().likedBy||[]);
      if(users.has(uid)!==liked){
        if(liked)users.add(uid);else users.delete(uid);
        tx.update(ref,{likedBy:[...users]});
      }
      return {liked,likeCount:users.size};
    });
  };
}
module.exports={photoView,photoLikes};
