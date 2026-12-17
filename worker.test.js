import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';
const env={APP_ORIGIN:'https://app.invalid',APP_SYNC_KEY:'only-for-tests-not-a-secret',GITHUB_REPO:'test/example',GITHUB_TOKEN:'placeholder'};
function req(card,origin=env.APP_ORIGIN,key=env.APP_SYNC_KEY){
 return new Request('https://worker.invalid',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+key},body:JSON.stringify(card)});
}
test('worker rejects unapproved origin and wrong key',async()=>{
 assert.equal((await worker.fetch(req({},'https://other.invalid'),env)).status,403);
 assert.equal((await worker.fetch(req({},env.APP_ORIGIN,'bad'),env)).status,401);
});
test('worker commits only listed fields and makes identical retries safe',async(t)=>{
 const card={id:'card-123456',deck:'Vocab',front:'Test',back:'Reply',schedule:'private',reviews:['private']};
 let stored, puts=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.match(url,/^https:\/\/api\.github\.com\/repos\/test\/example\/contents\/cards\/card-123456\.json/);
  if(options.method==='PUT'){puts++;stored=JSON.parse(options.body).content;return new Response(null,{status:201});}
  return stored?Response.json({content:stored}):new Response(null,{status:404});
 });
 assert.equal((await worker.fetch(req(card),env)).status,204);
 assert.equal((await worker.fetch(req(card),env)).status,204);
 assert.equal(puts,1);
 assert.deepEqual(JSON.parse(atob(stored)),{id:card.id,deck:'Vocab',front:'Test',back:'Reply',type:'basic',tags:[]});
});
