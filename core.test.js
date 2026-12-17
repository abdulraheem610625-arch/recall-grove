import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,backup,parseBackup,importText,dueCards,applyReview,undoReview,GRADES,exportCSV} from './core.js';
const clean=x=>x, id=()=> 'demo';
const content='Front,Back,Tags,Deck,Type\r\n"A","A, with comma",one,Vocab,basic';
const fresh=()=>importText(blank(),content,clean,id).state;
const now=new Date('2026-01-01T12:00:00Z');
test('CSV quoted commas and duplicates',()=>{const s=fresh();assert.equal(s.cards[0].back,'A, with comma'); assert.equal(importText(s,content,clean,id).skipped,1);});
test('TSV and CSV export/parse round trip',()=>{const s=importText(blank(),'Front\tBack\tDeck\nTerm\tMeaning\tOne::Two',clean,id).state;assert.deepEqual(importText(blank(),exportCSV(s),clean,id).state,s);});
test('uses FSRS ratings and undo without mutating previous state',()=>{const s=fresh();assert.equal(dueCards(s,now).length,1);const next=applyReview(s,'demo',GRADES[2],now);assert.equal(next.cards[0].schedule.reps,1);assert.equal(dueCards(next,now).length,0);assert.deepEqual(undoReview(next),s);});
test('keeps review schedule in backup and rejects unknown schema',()=>{const s=applyReview(fresh(),'demo',GRADES[3],now);assert.deepEqual(parseBackup(backup(s),clean),s);assert.throws(()=>parseBackup('{}',clean));});
test('skips unsupported card types and rejects invalid CSV',()=>{assert.equal(importText(blank(),content.replace('basic','cloze'),clean,id).skipped,1);assert.throws(()=>importText(blank(),'Term,Definition\na,b',clean,id));});
test('imports all 13 known cards without duplication',async()=>{
 const { readFile }=await import('node:fs/promises');
 const csv=await readFile(new URL('./known-vocabulary.csv',import.meta.url),'utf8');
 let i=0;const a=importText(blank(),csv,clean,()=>String(++i));
 assert.equal(a.added,13);assert.equal(a.skipped,0);
 assert.equal(importText(a.state,csv,clean).skipped,13);
});
