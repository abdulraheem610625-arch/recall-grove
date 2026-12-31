import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {COURSE_CHAPTERS,COURSE_LESSONS,COURSE_CARDS} from './biology-course-data.js';
import {COURSE_DECK,setCourseWatched,visibleDeckCards,restoreCourseWatched} from './biology-course.js';
import {dailyQueue,studyOverview,dailyProgress} from './daily-study.js';
import {emptyGeography,nextCountry,saveCountryReview} from './country-study.js';
import {blank,choices,backup,parseBackup,GRADES} from './core.js';
const read=(s,d)=>s[d.field]??emptyGeography();
const now=new Date('2026-12-31T12:00:00.000Z');
const lesson=i=>COURSE_LESSONS[i-1].videoId;
test('course manifest stable ordered 171 unique videos and 28 chapters; pending replacement visible',()=>{
 assert.equal(COURSE_CHAPTERS.length,28);assert.equal(COURSE_LESSONS.length,171);
 assert.equal(new Set(COURSE_LESSONS.map(l=>l.videoId)).size,171);
 assert.deepEqual(COURSE_LESSONS.map(l=>l.index),Array.from({length:171},(_,i)=>i+1));
 assert.equal(COURSE_LESSONS[138].availability,'original-unavailable');
});
test('all prepared cards have stable unique IDs, two examples and dedicated SVG',()=>{
 assert.equal(COURSE_CARDS.length,220);assert.equal(new Set(COURSE_CARDS.map(c=>c.id)).size,COURSE_CARDS.length);
 assert.deepEqual(COURSE_CARDS.map(c=>c.index),Array.from({length:COURSE_CARDS.length},(_,i)=>i+1));
 let previous=0;
 for(const c of COURSE_CARDS){
  assert.equal(c.videoId,lesson(c.lesson));assert.ok(c.lesson>=previous);previous=c.lesson;
  assert.equal(c.examples.length,2);assert.ok(c.definition&&c.question&&c.alt);
  const img=readFileSync(new URL('./public/biology-foundation/'+c.id+'.svg',import.meta.url),'utf8');
  assert.match(img,/<svg.*viewBox="0 0 360 234"/);assert.ok(img.includes('</svg>'));assert.match(img,/<(?:path|circle|ellipse)/);
 }
 assert.equal(readdirSync(new URL('./public/biology-foundation/',import.meta.url)).filter(f=>f.endsWith('.svg')).length,COURSE_CARDS.length);
});
test('watched gates eligibility and new cards are introduced by lesson then card order',()=>{
 let s=blank();
 assert.equal(visibleDeckCards(s,COURSE_DECK).length,0);
 assert.equal(dailyQueue(s,[COURSE_DECK],read,now).next,null);
 s=setCourseWatched(s,lesson(13),true);s=setCourseWatched(s,lesson(1),true);
 const eligible=visibleDeckCards(s,COURSE_DECK);
 assert.equal(eligible.length,10);assert.equal(eligible[0].id,'bfc-biology');
 assert.equal(nextCountry(read(s,COURSE_DECK),eligible,now).id,'bfc-biology');
 assert.equal(dailyQueue(s,[COURSE_DECK],read,now).next.card.id,'bfc-biology');
 const overview=studyOverview(s,[COURSE_DECK],read,dailyProgress(s,now));
 assert.equal(overview.rows.at(-1).total,10);
});
test('untick retains review state and suppresses all Study and Daily Mix cards; re-tick restores',()=>{
 let s=setCourseWatched(blank(),lesson(1),true);
 const c=COURSE_CARDS[0],schedule=JSON.parse(JSON.stringify(choices({schedule:null},now)[GRADES[2]].card));
 const reviewed=saveCountryReview(read(s,COURSE_DECK),visibleDeckCards(s,COURSE_DECK),c,'good',schedule,now);
 s={...s,biologyFoundation:reviewed};
 s=setCourseWatched(s,lesson(1),false);assert.equal(visibleDeckCards(s,COURSE_DECK).length,0);
 assert.equal(dailyQueue(s,[COURSE_DECK],read,now).next,null);
 assert.deepEqual(s.biologyFoundation.entries,reviewed.entries);
 s=parseBackup(backup(s),x=>x);
 assert.deepEqual(s.biologyFoundation.entries,reviewed.entries);
 assert.deepEqual(s.biologyFoundationWatched,[]);
 s=setCourseWatched(s,lesson(1),true);assert.deepEqual(s.biologyFoundation.entries,reviewed.entries);
 assert.equal(visibleDeckCards(s,COURSE_DECK).length,2);
 assert.equal(nextCountry(read(s,COURSE_DECK),visibleDeckCards(s,COURSE_DECK),now).id,'bfc-organism');
});
test('course state absent in older backups; unknown/duplicate video IDs are rejected on restore',()=>{
 assert.deepEqual(parseBackup(backup(blank()),x=>x),blank());
 assert.deepEqual(restoreCourseWatched([lesson(1),'invalid',lesson(1)]),[lesson(1)]);
 assert.throws(()=>setCourseWatched(blank(),'bad',true));
});
