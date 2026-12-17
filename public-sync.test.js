import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicCard,enqueueNewCards,pushPublicCard} from './public-sync.js';
const c={id:'test-1234',deck:'Vocabulary',front:'A',back:'B',type:'basic',tags:['one'],schedule:{private:true},reviewHistory:[1],token:'secret'};
test('public projection excludes schedule, reviews, and secrets',()=>assert.deepEqual(publicCard(c),{id:'test-1234',deck:'Vocabulary',front:'A',back:'B',type:'basic',tags:['one']}));
test('queue persists new card IDs only when enabled',()=>{assert.equal(enqueueNewCards({cards:[]},{cards:[c]}).publicSync,undefined);assert.deepEqual(enqueueNewCards({cards:[],publicSync:{endpoint:'https://test.invalid'}},{cards:[c],publicSync:{endpoint:'https://test.invalid'}}).publicSync.pending,[c.id]);});
test('sync sends only an allowlisted card and reports failed commits',async()=>{await pushPublicCard('https://test.invalid','key',c,async(u,req)=>{assert.equal(u.protocol,'https:');assert.equal(JSON.parse(req.body).schedule,undefined);return {ok:true};});await assert.rejects(pushPublicCard('https://test.invalid','key',c,async()=>({ok:false,status:502})));});
