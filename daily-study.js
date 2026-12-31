import {savedForLater} from './later-study.js';
import {visibleDeckCards} from './biology-course.js';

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
// Reserve 60% of the daily budget for learning new content, when available.
// Reviews still keep at least 40%, and unused places flow to the other category.
function automaticTargets(keys,groups,daily,target,completed){
 const remaining=Math.max(0,target-daily.turns.length);
 const review=Object.fromEntries(keys.map(key=>[key,groups.get(key)?.review.length??0]));
 const fresh=Object.fromEntries(keys.map(key=>[key,groups.get(key)?.fresh.length??0]));
 const future=Object.fromEntries(keys.map(key=>[key,groups.get(key)?.future.length??0]));
 const capacity=Object.fromEntries(keys.map(key=>[key,review[key]+fresh[key]+future[key]]));
 let allocation, scheduled, newCards;
 if(daily.targetMode==='manual'){
  const desired=Object.fromEntries(keys.map(key=>[key,Math.max(0,(daily.targets?.[key]??0)-(completed.get(key)??0))]));
  // Only pull a future review if a manually requested deck needs more cards.
  const usable=Object.fromEntries(keys.map(key=>[key,review[key]+fresh[key]+Math.min(future[key],Math.max(0,desired[key]-review[key]-fresh[key]))]));
  allocation=distribute(remaining,keys,usable,desired);
 }else{
  const reviewDone=daily.turns.filter(turn=>turn.kind==='review').length;
  const reserve=Math.min(remaining,Math.max(0,Math.round(target*0.4)-reviewDone));
  scheduled=distribute(reserve,keys,review);
  const firstReviews=Object.values(scheduled).reduce((sum,n)=>sum+n,0);
  newCards=distribute(remaining-firstReviews,keys,fresh);
  const left=remaining-firstReviews-Object.values(newCards).reduce((sum,n)=>sum+n,0);
  const extra=distribute(left,keys,Object.fromEntries(keys.map(key=>[key,review[key]-scheduled[key]])));
  for(const key of keys)scheduled[key]+=extra[key];
  allocation=Object.fromEntries(keys.map(key=>[key,scheduled[key]+newCards[key]]));
 }
 return {
  allocation,scheduled,newCards,
  targets:Object.fromEntries(keys.map(key=>[key,(completed.get(key)??0)+allocation[key]])),
  capacity:Object.fromEntries(keys.map(key=>[key,(completed.get(key)??0)+capacity[key]])),
  due:review,fresh,future
 };
}
export function adjustMixTarget(state,decks,readProgress,key,offset,now=new Date()){
 const {daily,targets,completed,capacity}=dailyQueue(state,decks,readProgress,now);
 const keys=Object.keys(targets),next={...targets};
 if(!keys.includes(key)||!offset)return state;
 for(let i=0;i<Math.abs(offset);i++){
  if(offset>0){
   if(next[key]>=capacity[key])break;
   if(Object.values(next).reduce((sum,n)=>sum+n,0)<cardsForMinutes(daily.minutes)){
    next[key]++;
    continue;
   }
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
 return {minutes:saved?.minutes??DEFAULT_MINUTES,day,turns:sameDay?saved.turns:[],cursor:saved?.cursor??{},history:history.slice(-7),...(sameDay&&saved?.targetMode==='manual'&&saved?.targets?{targetMode:'manual',targets:saved.targets}:{}),...(saved?.stickerDays?.length?{stickerDays:saved.stickerDays}:{})};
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
  const visible=visibleDeckCards(state,deck), seen=visible.filter(card=>entries[card.id]);
  rows.push({label:deck.label,total:visible.length,seen:seen.length,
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
 const daily=dailyProgress(state,now);
 const groups=new Map();
 const ensure=key=>{if(!groups.has(key))groups.set(key,{key,review:[],fresh:[],future:[]});return groups.get(key);};
 const reviewedToday=new Set(daily.turns.map(turn=>turn.key+':'+turn.id));
 const alreadyReviewed=(key,id,schedule)=>reviewedToday.has(key+':'+id)||
  (schedule.last_review&&new Date(schedule.last_review).toDateString()===daily.day);
 for(const card of state.cards){
  if(card.suspended||savedForLater(state,'text:'+card.id)||(card.buriedUntil&&card.buriedUntil>now.toISOString()))continue;
  const key='text:'+card.deck,group=ensure(key);
  if(!card.schedule)group.fresh.push({key,card});
  else if(Date.parse(card.schedule.due)<=+now)group.review.push({key,card,due:card.schedule.due});
  else if(!alreadyReviewed(key,card.id,card.schedule))group.future.push({key,card,due:card.schedule.due});
 }
 for(const deck of decks){
  const key=deck.field,progress=readProgress(state,deck),group=ensure(key);
  // Daily Mix introduces unseen countries in rank order across tiers;
  // the dedicated World Map study screen keeps its original tier progression.
  const allowRanked=key==='geographyPhotos';
  const cards=visibleDeckCards(state,deck).filter(c=>(allowRanked||c.tier<=progress.unlocked)&&!savedForLater(state,key+':'+c.id));
  for(const card of cards){
   const entry=progress.entries[card.id];
   if(!entry)group.fresh.push({key,deck,card});
   else if(Date.parse(entry.schedule.due)<=+now)group.review.push({key,deck,card,due:entry.schedule.due});
   else if(!alreadyReviewed(key,card.id,entry.schedule))group.future.push({key,deck,card,due:entry.schedule.due});
  }
 }
 for(const group of groups.values())for(const kind of ['review','future'])group[kind].sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));
 const target=cardsForMinutes(daily.minutes),remaining=Math.max(0,target-daily.turns.length);
 const order=[...new Set([...state.decks.map(d=>'text:'+d),...decks.map(d=>d.field),...groups.keys()])];
 const completed=new Map();for(const turn of daily.turns)completed.set(turn.key,(completed.get(turn.key)||0)+1);
 const plan=automaticTargets(order,groups,daily,target,completed);
 let next=null;
 for(const kind of ['review','fresh','future']){
  if(kind==='future'&&daily.targetMode!=='manual')continue;
  const last=order.indexOf(daily.cursor[kind==='future'?'review':kind]);
  const distance=key=>{const index=order.indexOf(key);return (index-last+order.length)%order.length||order.length;};
  const quota=key=>daily.targetMode==='manual'?plan.allocation[key]:kind==='review'?plan.scheduled[key]:plan.newCards[key];
  const candidates=order.map(key=>groups.get(key)).filter(group=>group?.[kind].length&&quota(group.key)>0)
   .sort((a,b)=>quota(b.key)-quota(a.key)||distance(a.key)-distance(b.key));
  if(candidates.length){next={...candidates[0][kind][0],kind:kind==='future'?'review':kind,...(kind==='future'?{early:true}:{})};break;}
 }
 const count=Object.values(plan.allocation).reduce((sum,n)=>sum+n,0);
 return {daily,target,remaining,count,next:remaining?next:null,targets:plan.targets,capacity:plan.capacity,completed:Object.fromEntries(completed),due:plan.due,fresh:plan.fresh,future:plan.future};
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
