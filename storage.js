let opening, revision=0;
function open(){
 if(!opening) opening=new Promise((resolve,reject)=>{
  const r=indexedDB.open('recall-rebuild',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('collection');
  r.onerror=()=>reject(r.error);
  r.onblocked=()=>reject(Error('Close other app windows and reopen.'));
  r.onsuccess=()=>resolve(r.result);
 }).catch(e=>{opening=null;throw e;});
 return opening;
}
export async function load(){const db=await open(); return new Promise((resolve,reject)=>{
 const tx=db.transaction('collection');const r=tx.objectStore('collection').get('main');
 tx.oncomplete=()=>{revision=r.result?.revision??0;resolve(r.result?.state);};
 tx.onerror=tx.onabort=()=>reject(tx.error);
});}
export async function save(state){const db=await open(); return new Promise((resolve,reject)=>{
 const known=revision, tx=db.transaction('collection','readwrite'), store=tx.objectStore('collection'), r=store.get('main');let conflict=false;
 r.onsuccess=()=>{if((r.result?.revision??0)!==known){conflict=true;tx.abort();}else store.put({revision:known+1,state},'main');};
 tx.oncomplete=()=>{revision=known+1;resolve();};
 tx.onerror=tx.onabort=()=>reject(conflict?Error('Another window changed this collection. Reload before making more changes.'):tx.error);
});}
