import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyGeography,nextCountry,learnedInTier,photoProgress,saveCountryReview,undoCountryReview} from './country-study.js';
import {blank,backup,parseBackup,choices,GRADES} from './core.js';
const day=86400000,t0=Date.parse('2026-12-01T00:00:00Z');
const t1=new Date(t0+day);
const t2=new Date(t0+2*day);
const groups=[20,30,30,30,30,30,25];
const deck=groups.flatMap((n,i)=>Array.from({length:n},(_,j)=>({id:String.fromCharCode(65+i,65+Math.floor(j/26),65+j%26),tier:i+1})));
const a=deck.filter(c=>c.tier===1), b=deck.filter(c=>c.tier===2), c=deck.find(c=>c.tier===3);
const record=(g,item,grade,now)=>{
 const schedule=JSON.parse(JSON.stringify(choices({schedule:g.entries[item.id]?.schedule??null},now)[GRADES[['again','hard','good','easy'].indexOf(grade)]].card));
 return saveCountryReview(g,deck,item,grade,schedule,now);
};
test('unseen countries follow priority, with due reviews first and locked tiers excluded',()=>{
 let p=emptyGeography();
 assert.equal(nextCountry(p,deck,new Date(t0)),a[0]);
 assert.throws(()=>record(p,b[0],'good',new Date(t0)));
 p=record(p,a[0],'again',new Date(t0));
 assert.equal(nextCountry(p,deck,new Date(t0)),a[1]);
 assert.equal(nextCountry(p,deck,t1),a[0]);
});
test('tiers open sequentially only once at most three remain after all have been seen',()=>{
 let p=emptyGeography();
 for(const item of a)p=record(p,item,'good',new Date(t0));
 for(const item of a.slice(0,16))p=record(p,item,'good',t1);
 assert.equal(learnedInTier(p,deck,1),16);
 assert.equal(p.unlocked,1);
 p=record(p,a[16],'good',t1);
 assert.equal(p.unlocked,2);
 assert.equal(undoCountryReview(p).unlocked,1);
 for(const item of b)p=record(p,item,'good',t1);
 for(const item of b.slice(0,26))p=record(p,item,'good',t2);
 assert.equal(p.unlocked,2);
 assert.throws(()=>record(p,c,'good',t2));
 p=record(p,b[26],'good',t2);
 assert.equal(p.unlocked,3);
 p=record(p,b[0],'again',t2);
 assert.equal(p.unlocked,3);
 assert.equal(learnedInTier(p,deck,2),26);
});
test('repeated same-day correct answers and Hard do not count as mastery',()=>{
 let p=record(emptyGeography(),a[0],'good',new Date(t0));
 p=record(p,a[0],'good',new Date(t0+day-1));
 assert.equal(learnedInTier(p,deck,1),0);
 p=record(p,a[0],'hard',t1);
 assert.equal(learnedInTier(p,deck,1),0);
 p=record(p,a[0],'easy',t1);
 assert.equal(learnedInTier(p,deck,1),1);
 p=record(p,a[0],'again',t2);
 assert.equal(learnedInTier(p,deck,1),0);
});
test('private JSON backup preserves geography and leaves vocabulary independent',()=>{
 const geography=record(emptyGeography(),a[0],'good',new Date(t0));
 const state={...blank(),geography};
 const restored=parseBackup(backup(state),x=>x);
 assert.deepEqual(restored.geography,{unlocked:1,entries:geography.entries});
 assert.deepEqual(restored.cards,[]);
 assert.deepEqual(restored.reviews,[]);
});

test('real country roster preserves the 195 supplied ranks and seven tier sizes',async()=>{
 const {COUNTRIES}=await import('./map-data.js');
 assert.equal(COUNTRIES.length,195);
 assert.equal(new Set(COUNTRIES.map(x=>x.id)).size,195);
 assert.deepEqual(groups.map((_,i)=>COUNTRIES.filter(x=>x.tier===i+1).length),groups);
 assert.deepEqual([0,19,20,49,50,79,80,109,110,139,140,169,170,194].map(i=>COUNTRIES[i].name),
  ['Pakistan','Sri Lanka','Iraq','Norway','Zimbabwe','Czechia','Hungary','Panama','Cambodia','Guatemala','Honduras','Andorra','San Marino','Tuvalu']);
});

test('every deck entry has a map highlight and tiny states have a visible locator',async()=>{
 const {COUNTRIES}=await import('./map-data.js');
 const {GEOMETRY}=await import('./map-geometry.js');
 assert.equal(Object.keys(GEOMETRY).length,195);
 for(const {id} of COUNTRIES)assert.ok(GEOMETRY[id]?.[0]?.startsWith('M')||GEOMETRY[id]?.[1],id);
 for(const id of ['VAT','MCO','NRU','TUV','SGP'])assert.equal(GEOMETRY[id][1]?.length,2,id);
});

test('all supplied map images match the ranked roster by ID',async()=>{
 const {COUNTRIES}=await import('./map-data.js');
 const {readdir,readFile}=await import('node:fs/promises');
 const directory=new URL('./public/world-maps/',import.meta.url);
 assert.deepEqual((await readdir(directory)).sort(),COUNTRIES.map(({id})=>id+'.webp').sort());
 for(const {id} of COUNTRIES){
  const bytes=await readFile(new URL(id+'.webp',directory));
  assert.equal(bytes.toString('ascii',0,4),'RIFF',id);
  assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L',id);
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length,id);
 }
});

test('photo progress carries trial reviews into the real tiers and preserves conflicts in backups',async()=>{
 const {COUNTRIES}=await import('./map-data.js');
 const pakistan=COUNTRIES[0], maldives=COUNTRIES.find(c=>c.id==='MDV');
 const earlier=choices({schedule:null},new Date(t0))[GRADES[1]].card;
 const later=choices({schedule:null},t1)[GRADES[2]].card;
 const entry=(schedule,firstSuccess=null)=>({schedule:JSON.parse(JSON.stringify(schedule)),firstSuccess,learned:false});
 const geography={unlocked:1,entries:{PAK:entry(earlier)}};
 const geographyTrial={unlocked:1,entries:{PAK:entry(later,t1.toISOString()),MDV:entry(later,t1.toISOString())}};
 const state={...blank(),geography,geographyTrial};
 const migrated=photoProgress(state,COUNTRIES);
 assert.equal(migrated.unlocked,1);
 assert.deepEqual(migrated.entries.PAK,geographyTrial.entries.PAK);
 assert.deepEqual(migrated.entries.MDV,geographyTrial.entries.MDV);
 assert.equal(nextCountry(migrated,COUNTRIES,t1).id,'IND');
 assert.throws(()=>saveCountryReview(migrated,COUNTRIES,maldives,'good',later,t1));
 const reviewed=saveCountryReview(migrated,COUNTRIES,pakistan,'again',entry(earlier).schedule,t2);
 const restored=parseBackup(backup({...state,geographyPhotos:reviewed}),x=>x);
 assert.deepEqual(restored.geography,geography);
 assert.deepEqual(restored.geographyTrial,geographyTrial);
 assert.deepEqual(photoProgress(restored,COUNTRIES),{unlocked:1,entries:reviewed.entries});
 assert.deepEqual(undoCountryReview(reviewed),migrated);
});
