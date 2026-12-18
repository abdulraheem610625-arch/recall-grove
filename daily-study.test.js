import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,backup,parseBackup} from './core.js';
import {cardsForMinutes,dailyQueue,dailyProgress,recordDaily,undoDailyCount} from './daily-study.js';

const date=new Date(2026,11,18,12);
const nextDate=new Date(2026,11,19,12);
const map={field:'map',cards:[{id:'a',tier:1},{id:'b',tier:2}]};
const brain={field:'brain',cards:[{id:'c',tier:1}]};
const decks=[map,brain];
const read=(s,d)=>s[d.field]??{unlocked:1,entries:{}};
const text=(id,fields={})=>({id,deck:'Vocabulary',...fields});
const queue=(s,now=date)=>dailyQueue(s,decks,read,now);

test('daily budget estimates four cards per minute and resets on the local study day',()=>{
 assert.deepEqual([1,5,20].map(cardsForMinutes),[4,20,80]);
 let s={...blank(),dailyStudy:{...dailyProgress({},date),minutes:1}};
 for(let i=0;i<4;i++)s=recordDaily(s,queue(s).next,date);
 assert.equal(queue(s).next,null);
 assert.equal(queue(undoDailyCount(s,date)).remaining,1);
 assert.equal(queue(s,nextDate).remaining,4);
 assert.deepEqual(parseBackup(backup(s),x=>x).dailyStudy,s.dailyStudy);
});

test('daily mix rotates between decks, prioritizes due reviews, and excludes unavailable cards',()=>{
 let s={...blank(),decks:['Vocabulary'],cards:[text('future',{schedule:{due:nextDate.toISOString()}}),text('hidden',{suspended:true}),text('buried',{buriedUntil:nextDate.toISOString()}),text('new')]};
 assert.equal(queue(s).count,3);
 for(const id of ['new','a','c']){
  const item=queue(s).next;
  assert.equal(item.card.id,id);
  s=recordDaily(s,item,date);
 }
 s.brain={unlocked:1,entries:{c:{schedule:{due:date.toISOString()}}}};
 assert.equal(queue(s).next.card.id,'c');
 assert.equal(queue(s).next.kind,'review');
});
