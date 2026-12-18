import { readdirSync,readFileSync,writeFileSync,copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
for(const f of ['manifest.webmanifest','icon.svg','icon-192.png','icon-512.png'])copyFileSync(f,'dist/'+f);
const index=readFileSync('dist/index.html','utf-8');
writeFileSync('dist/index.html',index.replace(/(<link rel="manifest" href=")[^"]+"/,'$1./manifest.webmanifest"'));
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&e.name!=='sw.js').map(e=>`${e.parentPath}/${e.name}`.replace(/^dist\//,'')).sort();
const hash=createHash('sha256'); for(const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
writeFileSync('dist/sw.js',`const VERSION=${JSON.stringify(hash.digest('hex').slice(0,16))};
const PREFIX='recall-rebuild:'+self.registration.scope+':', CACHE=PREFIX+VERSION;
const FILES=${JSON.stringify(files.map(f=>'./'+f))};
self.addEventListener('install', e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate', e=>e.waitUntil((async()=>{for(const n of await caches.keys()) if(n.startsWith(PREFIX)&&n!==CACHE) await caches.delete(n);await self.clients.claim();})()));
self.addEventListener('fetch',e=>{
 const r=e.request, u=new URL(r.url); if(r.method!=='GET'||!u.href.startsWith(self.registration.scope)||!['http:','https:'].includes(u.protocol))return;
 if(u.href===new URL('./known-vocabulary.csv',self.registration.scope).href){e.respondWith(fetch(r).catch(async()=>{const c=await caches.open(CACHE);return await c.match(r)||Response.error();}));return;}
 if(r.mode==='navigate'){e.respondWith((async()=>{const c=await caches.open(CACHE); try{const response=await fetch(r);if(response.ok)return response;}catch{} return await c.match('./index.html') || Response.error();})());return;}
 e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(r)||fetch(r);})());
});\n`);
