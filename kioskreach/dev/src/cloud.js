// Shared data. Off unless firebase-config.js defines window.KIOSKREACH_FIREBASE.
var cloud={on:false,uid:null,seen:{},data:{}};
async function cloudStart(cfg){var b="https://www.gstatic.com/firebasejs/__FBV__/";
 var m=await Promise.all([import(b+"firebase-app.js"),import(b+"firebase-auth.js"),import(b+"firebase-firestore.js")]);
 var app=m[0].initializeApp(cfg),auth=m[1].getAuth(app);await auth.authStateReady();if(!auth.currentUser)await m[1].signInAnonymously(auth);
 cloud.fs=m[2];cloud.db=m[2].getFirestore(app);cloud.uid=auth.currentUser.uid;cloud.on=true}
// Firestore writes wait for ever when offline. Give up after a while so the form is not stuck.
function within(p){return new Promise(function(ok,no){setTimeout(function(){no(Error("timeout"))},cloud.wait||9000);p.then(ok,no)})}
async function cloudLoad(cells){var f=cloud.fs,want=cells.filter(function(c){return!cloud.seen[c]});if(!want.length)return false;
 var s=await within(f.getDocs(f.query(f.collection(cloud.db,"reports"),f.where("cell","in",want),f.limit(500))));
 want.forEach(function(c){cloud.seen[c]=1});
 s.forEach(function(d){var x=d.data();x.id=d.id;x.ts=Math.min(Date.now(),x.ts&&x.ts.toMillis?x.ts.toMillis():Date.now());var r=clean(x);if(r){delete r.photo;cloud.data[r.id]=r}});return true}
async function cloudPut(r){var f=cloud.fs,id=cloud.uid+"_"+r.pid;
 await within(f.setDoc(f.doc(cloud.db,"reports",id),{uid:cloud.uid,pid:r.pid,name:r.name,lat:r.lat,lng:r.lng,c:r.c,h:r.h,cell:cellOf(r.lat,r.lng),ts:f.serverTimestamp()}))}
async function cloudDel(pid){var f=cloud.fs,id=cloud.uid+"_"+pid;await within(f.deleteDoc(f.doc(cloud.db,"reports",id)));delete cloud.data[id]}
async function cloudFlag(pid){var f=cloud.fs;await within(f.setDoc(f.doc(cloud.db,"flags",cloud.uid+"_"+pid),{uid:cloud.uid,pid:pid,ts:f.serverTimestamp()}))}
