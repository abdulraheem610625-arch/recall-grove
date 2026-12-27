import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,backup,parseBackup} from './core.js';
import {cardsForMinutes,dailyQueue,studyOverview,dailyProgress,recordDaily,undoDailyCount,adjustMixTarget} from './daily-study.js';

const date=new Date(2026,11,18,12);
const nextDate=new Date(2026,11,19,12);
const map={field:'map',cards:[{id:'a',tier:1},{id:'b',tier:2}]};
const brain={field:'brain',cards:[{id:'c',tier:1}]};
const decks=[map,brain];
const read=(s,d)=>s[d.field]??{unlocked:1,entries:{}};
const text=(id,fields={})=>({id,deck:'Vocabulary',...fields});
const queue=(s,now=date)=>dailyQueue(s,decks,read,now);

test('automatic balance fills the time budget with due reviews and unseen cards without overallocating finished decks',()=>{
 const world={field:'world',cards:Array.from({length:195},(_,i)=>({id:String(i),tier:1}))};
 const anatomy={field:'anatomy',cards:Array.from({length:17},(_,i)=>({id:String(i),tier:1}))};
 const biology={field:'biology',cards:Array.from({length:53},(_,i)=>({id:String(i),tier:1}))};
 const scheduled=(count,due)=>Object.fromEntries(Array.from({length:count},(_,i)=>[String(i),{schedule:{due:due.toISOString()}}]));
 const state={...blank(),decks:['Vocabulary'],cards:[
  text('one',{schedule:{due:date.toISOString()}}),
  text('later',{schedule:{due:nextDate.toISOString()}})
 ],world:{unlocked:1,entries:scheduled(20,nextDate)},anatomy:{unlocked:1,entries:scheduled(16,nextDate)},biology:{unlocked:1,entries:{...scheduled(53,nextDate),...scheduled(12,date)}},
 dailyStudy:{...dailyProgress({},date),minutes:30,targets:{world:40,anatomy:40,biology:40}}};
 const plan=dailyQueue(state,[world,anatomy,biology],read,date);
 assert.equal(plan.target,120);
 assert.deepEqual(plan.targets,{'text:Vocabulary':1,world:106,anatomy:1,biology:12});
 assert.equal(plan.next.kind,'review');
 const manual=adjustMixTarget(state,[world,anatomy,biology],read,'world',1,date);
 assert.equal(manual.dailyStudy.targetMode,'manual');
 const updated=dailyQueue(manual,[world,anatomy,biology],read,date);
 assert.equal(Object.values(updated.targets).reduce((sum,n)=>sum+n,0),120);
 assert(updated.targets.world<=updated.capacity.world);
});
test('the daily target is retained when fewer cards are currently eligible',()=>{
 const s={...blank(),dailyStudy:{...dailyProgress({},date),minutes:30}};
 const plan=queue(s);
 assert.equal(plan.target,120);
 assert.equal(Object.values(plan.targets).reduce((sum,n)=>sum+n,0),2);
 assert.equal(plan.count,2);
});
test('automatic mix reserves new-card places and includes unseen ranked World Map countries',()=>{
 const world={field:'geographyPhotos',cards:Array.from({length:195},(_,i)=>({id:String(i),tier:i<30?1:2}))};
 const biology={field:'biology',cards:Array.from({length:53},(_,i)=>({id:String(i),tier:1}))};
 const seen=(count,due)=>Object.fromEntries(Array.from({length:count},(_,i)=>[String(i),{schedule:{due:due.toISOString()}}]));
 const state={...blank(),decks:['Vocabulary'],cards:Array.from({length:60},(_,i)=>text(String(i),{schedule:{due:date.toISOString()}})),
 geographyPhotos:{unlocked:1,entries:seen(20,nextDate)},biology:{unlocked:1,entries:{...seen(53,nextDate),...seen(26,date)}},
 dailyStudy:{...dailyProgress({},date),minutes:30}};
 const plan=dailyQueue(state,[world,biology],read,date);
 assert.equal(plan.target,120);
 assert.equal(plan.fresh.geographyPhotos,175);
 assert.equal(plan.due.biology,26);
 assert.equal(plan.targets.geographyPhotos,72);
 assert(plan.targets.biology<26);
 assert.equal(Object.values(plan.targets).reduce((sum,n)=>sum+n,0),120);
});
test('manual increase can use tomorrow’s reviews without changing their dates until reviewed',()=>{
 const state={...blank(),decks:['Vocabulary'],cards:[text('tomorrow',{schedule:{due:nextDate.toISOString()}})],
 dailyStudy:{...dailyProgress({},date),minutes:1}};
 const initial=queue(state);
 assert.equal(initial.targets['text:Vocabulary'],0);
 assert.equal(initial.capacity['text:Vocabulary'],1);
 const custom=adjustMixTarget(state,decks,read,'text:Vocabulary',1,date);
 const plan=queue(custom);
 assert.equal(plan.targets['text:Vocabulary'],1);
 assert.equal(Object.values(plan.targets).reduce((sum,n)=>sum+n,0),3);
 assert.equal(custom.cards[0].schedule.due,nextDate.toISOString());
 assert.equal(dailyProgress(custom,nextDate).targetMode,undefined);
});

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

test('coverage and completion estimates respond to time, review mix, and newly added decks',()=>{
 const newDeck={label:'Image deck',field:'map',cards:Array.from({length:8},(_,i)=>({id:String(i),tier:1}))};
 const state={...blank(),decks:['Vocabulary','My new deck'],cards:[
  text('done',{schedule:{due:nextDate.toISOString()}}),text('new'),
  {id:'custom',deck:'My new deck'},
 ],map:{unlocked:1,entries:{'0':{}}}};
 const daily={...dailyProgress(state,date),minutes:1};
 const short=studyOverview(state,[newDeck],read,daily);
 assert.equal(short.total,11);
 assert.equal(short.seen,2);
 assert.equal(short.left,9);
 assert.equal(short.days,5);
 assert.deepEqual(short.rows.map(row=>[row.label,row.left,row.days]),[
  ['Vocabulary',1,2],['My new deck',1,2],['Image deck',7,5],
 ]);
 assert.equal(studyOverview(state,[newDeck],read,{...daily,minutes:2}).days,3);
 const actual={...daily,history:[{day:'Yesterday',total:4,fresh:1}]};
 assert.equal(studyOverview(state,[newDeck],read,actual).days,9);
 assert.equal(studyOverview(state,[newDeck],read,{...actual,history:[{day:'Yesterday',total:4,fresh:0}]}).days,null);
});

test('daily study archives yesterday’s pace when the next study day begins',()=>{
 const state={...blank(),dailyStudy:{...dailyProgress({},date),turns:[{kind:'fresh'},{kind:'review'}]}};
 assert.deepEqual(dailyProgress(state,nextDate).history,[{day:date.toDateString(),total:2,fresh:1}]);
});

test('today coverage counts distinct first reviews on cards that are still covered',()=>{
 const deck={field:'map',label:'Maps',cards:[{id:'old'},{id:'today'},{id:'undone'}]};
 const state={...blank(),map:{entries:{old:{},today:{}}}};
 const daily={...dailyProgress(state,date),turns:[
  {key:'map',id:'old',kind:'review'},
  {key:'map',id:'today',kind:'fresh'},
  {key:'map',id:'today',kind:'fresh'},
  {key:'map',id:'undone',kind:'fresh'},
 ]};
 const overview=studyOverview(state,[deck],read,daily);
 assert.equal(overview.today,1);
 assert.equal(overview.seen,2);
 assert.equal(overview.rows.find(row=>row.label==='Maps').today,1);
 assert.equal(studyOverview(state,[deck],read,dailyProgress(state,nextDate)).today,0);
});
