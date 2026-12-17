const validCardId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(id);
export function publicCard(c){
 if(!c||!validCardId(c.id)||['deck','front','back'].some(k=>typeof c[k]!=='string'||!c[k].trim()||c[k].length>24000))
  throw Error('Card cannot be published.');
 return {id:c.id,deck:c.deck,front:c.front,back:c.back,type:'basic',tags:Array.isArray(c.tags)?c.tags.filter(x=>typeof x==='string').slice(0,40).map(x=>x.slice(0,100)):[]};
}
export function enqueueNewCards(previous,next){
 if(!previous.publicSync?.endpoint)return next;
 const old=new Set(previous.cards.map(c=>c.id)),pending=new Set(next.publicSync?.pending??[]);
 for(const c of next.cards)if(!old.has(c.id))pending.add(c.id);
 return {...next,publicSync:{...next.publicSync,pending:[...pending]}};
}
export async function pushPublicCard(endpoint,key,card,request=fetch){
 const u=new URL(endpoint);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Use a secure sync URL.');
 if(!key)throw Error('Unlock GitHub sync in Import / export.');
 const result=await request(u,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(publicCard(card))});
 if(!result.ok)throw Error('GitHub sync paused (HTTP '+result.status+').');
}
