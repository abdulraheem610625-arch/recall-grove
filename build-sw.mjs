import { readdirSync,readFileSync,writeFileSync,copyFileSync } from 'node:fs';
import { relative,join,sep } from 'node:path';
import { createHash } from 'node:crypto';
for(const f of ['manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'])copyFileSync(f,'dist/'+f);
const index=readFileSync('dist/index.html','utf-8');
writeFileSync('dist/index.html',index.replace(/(<link rel="manifest" href=")[^"]+"/,'$1./manifest.webmanifest"'));
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&e.name!=='sw.js').map(e=>relative('dist',join(e.parentPath,e.name)).split(sep).join('/')).sort();
const hash=createHash('sha256'); for(const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
writeFileSync('dist/sw.js',`const VERSION=${JSON.stringify(hash.digest('hex').slice(0,16))};
const PREFIX='recall-rebuild:'+self.registration.scope+':', CACHE=PREFIX+VERSION;
const FILES=${JSON.stringify(files.filter(f=>!f.startsWith('world-maps/')&&!f.startsWith('brain-anatomy/')&&!f.startsWith('biology-society/')&&!f.startsWith('image-previews/')).map(f=>'./'+f))};
const MAP_CACHE=CACHE+':maps', BRAIN_CACHE=CACHE+':brain', BIOLOGY_CACHE=CACHE+':biology', THUMB_CACHE=CACHE+':thumbs', STUDY_CACHE=CACHE+':study';
let mapWrites=Promise.resolve();
async function imageResponse(request,cacheName,limit){
 const cache=await caches.open(cacheName).catch(()=>null);
 const cached=await cache?.match(request);
 if(cached)return cached;
 const response=await fetch(request);
 if(cache&&response.ok){
  const copy=response.clone();
  mapWrites=mapWrites.then(async()=>{
   await cache.put(request,copy);
   const keys=await cache.keys();
   for(const key of keys.slice(0,Math.max(0,keys.length-limit)))await cache.delete(key);
  }).catch(()=>{});
  await mapWrites;
 }
 return response;
}
self.addEventListener('install', e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate', e=>e.waitUntil((async()=>{for(const n of await caches.keys()) if(n.startsWith(PREFIX)&&n!==CACHE&&n!==MAP_CACHE&&n!==BRAIN_CACHE&&n!==BIOLOGY_CACHE&&n!==THUMB_CACHE&&n!==STUDY_CACHE) await caches.delete(n);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{
 const r=e.request, u=new URL(r.url); if(r.method!=='GET'||!u.href.startsWith(self.registration.scope)||!['http:','https:'].includes(u.protocol))return;
 if(u.href===new URL('./known-vocabulary.csv',self.registration.scope).href){e.respondWith(fetch(r).catch(async()=>{const c=await caches.open(CACHE);return await c.match(r)||Response.error();}));return;}
 const path=u.pathname.slice(new URL(self.registration.scope).pathname.length);
 if(path.startsWith('image-previews/thumb/')){e.respondWith(imageResponse(r,THUMB_CACHE,229));return;}
 if(path.startsWith('image-previews/study/')){e.respondWith(imageResponse(r,STUDY_CACHE,32));return;}
 if(/^world-maps\\/[A-Z]{3}\\.webp$/.test(path)){e.respondWith(imageResponse(r,MAP_CACHE,12));return;}
 if(/^brain-anatomy\\/[0-9]{2}\\/(front|back)\\.webp$/.test(path)){e.respondWith(imageResponse(r,BRAIN_CACHE,12));return;}
 if(/^biology-society\\/[a-z-]+\\.svg$/.test(path)){e.respondWith(imageResponse(r,BIOLOGY_CACHE,24));return;}
 if(/^photon-fusion-2\\/[a-z0-9-]+\\.svg$/.test(path)){e.respondWith((async()=>{const c=await caches.open(CACHE);try{const response=await fetch(r);if(response.ok)return response;}catch{}return await c.match(r,{ignoreSearch:true})||Response.error();})());return;}
 if(r.mode==='navigate'){e.respondWith((async()=>{const c=await caches.open(CACHE); try{const response=await fetch(r);if(response.ok)return response;}catch{} return await c.match('./index.html') || Response.error();})());return;}
 e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(r)||fetch(r);})());
});\n`);
