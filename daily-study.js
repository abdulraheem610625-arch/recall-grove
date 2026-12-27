import {savedForLater} from './later-study.js';
import {dueCards} from './core.js';

export const DEFAULT_MINUTES=5;
export const MAX_MINUTES=120;
export const cardsForMinutes=minutes=>Math.floor(minutes*60/15);
// Allocate only work that can actually be reviewed, using largest remainders.
function distribute(total,keys,capacity,weights=capacity){
 const result=Object.fromEntries(keys.map(key=>[key,0]));
 let remaining=Math.min(total,keys.reduce((sum,key)=>sum+(capacity[key]??0),0));
 while(remaining>0){
  const active=keys.filter(key=>result[key]<(capacity[key]??0));
  if(!active.length)break;
  const weight=key=>Math.max(0,weights[key]??0);
  const sum=active.reduce((n,key)=>n+weight(key),0);
  const shares=active.map((key,index)=>{
   const raw=remaining*(sum?weight(key)/sum:1/active.length);
   return {key,index,whole:Math.min(Math.floor(raw),capacity[key]-result[key]),fraction:raw-Math.floor(raw)};
  });
  for(const share of shares){result[share.key]+=share.whole;remaining-=share.whole;}
  if(!remaining)break;
  for(const {key} of shares.sort((a,b)=>b.fraction-a.fraction||a.index-b.index)){
   if(!remaining)break;
   if(result[key]<capacity[key]){result[key]++;remaining--;}
  }
 }
 return result;
}
function automaticTargets(keys,groups,daily,target,completed){
 const remaining=Math.max(0,target-daily.turns.length);
 const review=Object.fromEntries(keys.map(key=>[key,groups.get(key)?.review.length??0]));
 const fresh=Object.fromEntries(keys.map(key=>[key,groups.get(key)?.fresh.length??0]));
 const capacity=Object.fromEntries(keys.map(key=>[key,review[key]+fresh[key]]));
 let allocation;
 if(daily.targetMode==='manual'){
  const desired=Object.fromEntries(keys.map(key=>[key,Math.max(0,(daily.targets?.[key]??0)-(completed.get(key)??0))]));
  allocation=distribute(remaining,keys,capacity,desired);
 }else{
  const scheduled=distribute(remaining,keys,review);
  const left=remaining-Object.values(scheduled).reduce((sum,n)=>sum+n,0);
  const newCards=distribute(left,keys,fresh);
  allocation=Object.fromEntries(keys.map(key=>[key,scheduled[key]+newCards[key]]));
 }
 return {
  targets:Object.fromEntries(keys.map(key=>[key,(completed.get(key)??0)+allocation[key]])),
  capacity:Object.fromEntries(keys.map(key=>[key,(completed.get(key)??0)+capacity[key]]))
 };
}
export function adjustMixTarget(state,decks,readProgress,key,offset,now=new Date()){
 const {daily,targets,completed,capacity}=dailyQueue(state,decks,readProgress,now);
 const keys=Object.keys(targets),next={...targets};
 if(!keys.includes(key)||!offset)return state;
 for(let i=0;i<Math.abs(offset);i++){
  if(offset>0){
   if(next[key]>=capacity[key])break;
   const donor=keys.filter(other=>other!==key&&next[other]>(completed[other]??0)).sort((a,b)=>next[b]-next[a])[0];
   if(!donor)break;
   next[donor]--;next[key]++;
  }else{
   if(next[key]<=(completed[key]??0))break;
   const receiver=keys.filter(other=>other!==key&&next[other]<capacity[other]).sort((a,b)=>(capacity[b]-next[b])-(capacity[a]-next[a]))[0];
   if(!receiver)break;
   next[key]--;next[receiver]++;
  }
 }
 return {...state,dailyStudy:{...daily,targetMode:'manual',targets:next}};
}
export function dailyProgress(state,now=new Date()){
 const saved=state.dailyStudy;
 const day=now.toDateString();
 const sameDay=saved?.day===day;
 const history=[...(saved?.history??[])];
 if(!sameDay&&saved?.turns.length)history.push(summarizeTurns(saved.day,saved.turns));
 return {minutes:saved?.minutes??DEFAULT_MINUTES,day,turns:sameDay?saved.turns:[],cursor:saved?.cursor??{},history:history.slice(-7),...(saved?.targetMode==='manual'&&saved?.targets?{targetMode:'manual',targets:saved.targets}:{}),...(saved?.stickerDays?.length?{stickerDays:saved.stickerDays}:{})};
}
function summarizeTurns(day,turns){
 return {day,total:turns.length,fresh:turns.filter(turn=>turn.kind==='fresh').length};
}

export function studyOverview(state,decks,readProgress,daily){
 const newToday=new Map();
 for(const turn of daily.turns){
  if(turn.kind!=='fresh')continue;
  if(!newToday.has(turn.key))newToday.set(turn.key,new Set());
  newToday.get(turn.key).add(turn.id);
 }
 const rows=state.decks.map(label=>({label,seen:0,total:0,today:0}));
 const byName=new Map(rows.map(row=>[row.label,row]));
 for(const card of state.cards){
  const row=byName.get(card.deck);
  if(!row)continue;
  row.total++;
  if(card.schedule){
   row.seen++;
   if(newToday.get('text:'+card.deck)?.has(card.id))row.today++;
  }
 }
 for(const deck of decks){
  const {entries}=readProgress(state,deck);
  const seen=deck.cards.filter(card=>entries[card.id]);
  rows.push({label:deck.label,total:deck.cards.length,seen:seen.length,
   today:seen.filter(card=>newToday.get(deck.field)?.has(card.id)).length});
 }
 for(const row of rows)row.left=row.total-row.seen;
 const total=rows.reduce((sum,row)=>sum+row.total,0);
 const left=rows.reduce((sum,row)=>sum+row.left,0);
 const recent=[...daily.history];
 if(daily.turns.length)recent.push(summarizeTurns(daily.day,daily.turns));
 const turns=recent.slice(-7).reduce((sum,day)=>sum+day.total,0);
 const firstReviews=recent.slice(-7).reduce((sum,day)=>sum+day.fresh,0);
 const share=turns?firstReviews/turns:0.5;
 const pace=cardsForMinutes(daily.minutes)*share;
 const days=work=>work===0?0:pace>0?Math.ceil(work/pace):null;
 // Daily Mix rotates new cards across unfinished decks. Smaller decks free up their share as they finish.
 for(const row of rows)row.days=days(rows.reduce((sum,other)=>sum+Math.min(row.left,other.left),0));
 return {rows,total,left,seen:total-left,today:rows.reduce((sum,row)=>sum+row.today,0),days:days(left),pace,hasHistory:turns>0};
}

export function dailyQueue(state,decks,readProgress,now=new Date()){
 const groups=new Map();
 for(const card of dueCards(state,now)){
  const key='text:'+card.deck;
  if(!groups.has(key))groups.set(key,{key,review:[],fresh:[]});
  groups.get(key)[card.schedule?'review':'fresh'].push({key,card});
 }
 for(const deck of decks){
  const key=deck.field, progress=readProgress(state,deck);
  const group={key,review:[],fresh:[]};
  const cards=deck.cards.filter(c=>c.tier<=progress.unlocked&&!savedForLater(state,deck.field+':'+c.id));

  for(const card of cards){
    const entry=progress.entries[card.id];
    if(!entry)group.fresh.push({key,deck,card});
    else if(Date.parse(entry.schedule.due)<=+now)group.review.push({key,deck,card,due:entry.schedule.due});
   }
  group.review.sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));
  groups.set(key,group);
 }
 const daily=dailyProgress(state,now);
 const target=cardsForMinutes(daily.minutes);
 const remaining=Math.max(0,target-daily.turns.length);
 const available=[...groups.values()];
 const order=[...new Set([...state.decks.map(d=>'text:'+d),...groups.keys()])];
 let next=null;
 const completed=new Map();for(const turn of daily.turns)completed.set(turn.key,(completed.get(turn.key)||0)+1);
 const {targets,capacity}=automaticTargets(order,groups,daily,target,completed);
 for(const kind of ['review','fresh']){
  const last=order.indexOf(daily.cursor[kind]);
  const distance=key=>{const index=order.indexOf(key);return (index-last+order.length)%order.length||order.length;};
  const candidates=order.map(key=>groups.get(key)).filter(group=>group?.[kind].length)
   .sort((a,b)=>((targets[b.key]??0)-(completed.get(b.key)??0))-((targets[a.key]??0)-(completed.get(a.key)??0))||distance(a.key)-distance(b.key));
  if(candidates.length)next={...candidates[0][kind][0],kind};
  if(next)break;
 }
 const count=available.reduce((sum,g)=>sum+g.review.length+g.fresh.length,0);
 return {daily,target,remaining,count,next:remaining?next:null,targets,capacity,completed:Object.fromEntries(completed)};
}
export function awardDailySticker(daily){
 const days=daily.stickerDays??[];
 if(daily.turns.length<cardsForMinutes(daily.minutes)||days.includes(daily.day))return daily;
 return {...daily,stickerDays:[...days,daily.day]};
}
export function recordDaily(state,item,now){
 const daily=dailyProgress(state,now);
 const {key,kind,card}=item;
 const turn={key,kind,id:card.id,at:now.toISOString(),previous:daily.cursor[kind]??null};
 const turns=[...daily.turns,turn];
 return {...state,dailyStudy:awardDailySticker({...daily,cursor:{...daily.cursor,[kind]:key},turns})};
}
export function undoDailyCount(state,now=new Date()){
 const daily=dailyProgress(state,now), turn=daily.turns.at(-1);
 if(!turn)return state;
 const cursor={...daily.cursor};
 if(turn.previous===null)delete cursor[turn.kind];else cursor[turn.kind]=turn.previous;
 return {...state,dailyStudy:{...daily,cursor,turns:daily.turns.slice(0,-1)}};
}
