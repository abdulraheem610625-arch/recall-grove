import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {BRAIN_CARDS} from './brain-data.js';
import {emptyGeography,nextCountry,saveCountryReview,undoCountryReview} from './country-study.js';
import {blank,backup,parseBackup,choices,GRADES} from './core.js';

test('Brain Anatomy contains 17 ranked image pairs across the five source stages',async()=>{
 const directory=new URL('./public/brain-anatomy/',import.meta.url);
 assert.deepEqual(BRAIN_CARDS.map(c=>c.id),Array.from({length:17},(_,i)=>String(i+1).padStart(2,'0')));
 assert.deepEqual(BRAIN_CARDS.map(c=>c.stage),[1,1,1,2,2,2,2,3,4,4,4,5,5,5,5,5,5]);
 assert.deepEqual((await readdir(directory)).sort(),BRAIN_CARDS.map(c=>c.id));
 const hashes=new Set();
 for(const {id} of BRAIN_CARDS){
  const pair=new URL(id+'/',directory);
  assert.deepEqual((await readdir(pair)).sort(),['back.webp','front.webp']);
  for(const side of ['front','back']){
   const bytes=await readFile(new URL(side+'.webp',pair));
   assert.equal(bytes.toString('ascii',8,16),'WEBPVP8L',id+' '+side);
   assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
   hashes.add(createHash('sha256').update(bytes).digest('hex'));
  }
 }
 assert.equal(hashes.size,34);
});

test('brain reviews advance in source order, support undo and round-trip independently',()=>{
 const now=new Date('2026-12-18T12:00:00Z');
 const initial=emptyGeography(), first=nextCountry(initial,BRAIN_CARDS,now);
 assert.equal(first.name,'Cerebrum');
 const schedule=JSON.parse(JSON.stringify(choices({schedule:null},now)[GRADES[2]].card));
 const progress=saveCountryReview(initial,BRAIN_CARDS,first,'good',schedule,now);
 assert.equal(nextCountry(progress,BRAIN_CARDS,now).name,'Cerebellum');
 assert.deepEqual(undoCountryReview(progress),initial);
 const existing={...blank(),geographyPhotos:emptyGeography()};
 assert.deepEqual(parseBackup(backup(existing),x=>x),existing);
 const restored=parseBackup(backup({...existing,brainAnatomy:progress}),x=>x);
 assert.deepEqual(restored.brainAnatomy,{unlocked:1,entries:progress.entries});
 assert.deepEqual(restored.geographyPhotos,existing.geographyPhotos);
});
