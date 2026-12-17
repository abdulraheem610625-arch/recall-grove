import { publicCard } from './public-sync.js';
const encoder=new TextEncoder();
async function secretMatches(a,b){
 if(!a||!b||b.length<24)return false;
 const [da,db]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',encoder.encode(s))));
 const x=new Uint8Array(da),y=new Uint8Array(db);let diff=0;
 for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
function b64(text){let s=''; for(const b of encoder.encode(text))s+=String.fromCharCode(b);return btoa(s);}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');
 if(!env.APP_ORIGIN||origin!==env.APP_ORIGIN)return new Response('Forbidden',{status:403});
 const h={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store',Vary:'Origin'};
 const respond=(text,status)=>new Response(text,{status,headers:h});
 if(req.method==='OPTIONS')return respond(null,204);
 if(req.method!=='POST')return respond('Method not allowed',405);
 if(!(await secretMatches(req.headers.get('Authorization')?.replace(/^Bearer /,''),env.APP_SYNC_KEY)))return respond('Unauthorized',401);
 if(!env.GITHUB_TOKEN||!/^[-\w]+\/[-.\w]+$/.test(env.GITHUB_REPO??''))return respond('Sync service not configured',503);
 // Enforce the cap while reading, not at the mercy of Content-Length.
 let card;
 try{
  if(!req.body)return respond('Missing payload',400);
  const reader=req.body.getReader();let size=0;const parts=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>160000){await reader.cancel();return respond('Too large',413);}parts.push(value);}
  const bytes=new Uint8Array(size);let n=0;for(const part of parts){bytes.set(part,n);n+=part.length;}
  card=publicCard(JSON.parse(new TextDecoder().decode(bytes)));
 }catch{return respond('Invalid card',400);}
 const branch=env.GITHUB_BRANCH||'main';
 const url='https://api.github.com/repos/'+env.GITHUB_REPO+'/contents/cards/'+card.id+'.json';
 const headers={Authorization:'Bearer '+env.GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'Recall-Grove-Card-Sync'};
 // One file per card so offline devices can append without overwriting each other.
 // Existing files are never overwritten; treat a byte-identical retry as success.
 const content=b64(JSON.stringify(card,null,2)+'\n');
 const lookup=()=>fetch(url+'?ref='+encodeURIComponent(branch),{headers});
 const existing=await lookup();
 if(existing.ok){const file=await existing.json();return (file.content??'').replace(/\s/g,'')===content?respond(null,204):respond('Card ID already exists',409);}
 if(existing.status!==404)return respond('Repository read failed',502);
 const result=await fetch(url,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({message:'Add flashcard',branch,content})});
 if(result.ok)return respond(null,204);
 if([409,422].includes(result.status)){const retry=await lookup();if(retry.ok){const f=await retry.json();if((f.content??'').replace(/\s/g,'')===content)return respond(null,204);}}
 return respond('Commit failed',502);
}};
