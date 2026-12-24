import {savedForLater} from './later-study.js';
import {dueCards} from './core.js';

export const DEFAULT_MINUTES=5;
export const MAX_MINUTES=120;
export const cardsForMinutes=minutes=>Math.floor(minutes*60/15);
function distribute(total,keys,weights={}){
 if(!keys.length)return {};
 const values=keys.map(key=>Math.max(0,Number(weights[key])||0));
 const hasWeights=values.some(Boolean),sum=hasWeights?values.reduce((a,b)=>a+b,0):keys.length;
 const raw=keys.map((key,i)=>total*(hasWeights?values[i]:1)/sum);
 const result=Object.fromEntries(keys.map((key,i)=>[key,Math.floor(raw[i])]));
 let left=total-Object.values(result).reduce((a,b)=>a+b,0);
 [...keys].map((key,i)=>({key,fraction:raw[i]-Math.floor(raw[i]),i})).sort((a,b)=>b.fraction-a.fraction||a.i-b.i).slice(0,left).forEach(({key})=>result[key]++);
 return result;
}
export function mixTargets(state,decks,total=cardsForMinutes(dailyProgress(state).minutes)){
 const keys=[...state.decks.map(key=>'text:'+key),...decks.map(deck=>deck.field)],saved=state.dailyStudy?.targets??{};
 const values=Object.fromEntries(keys.map(key=>[key,Math.max(0,Number(saved[key])||0)]));
 const savedTotal=Object.values(values).reduce((sum,value)=>sum+value,0);
 if(savedTotal===total&&keys.every(key=>Number.isInteger(saved[key])&&saved[key]>=0))return values;
 for(const key of keys)if(!Number.isFinite(Number(saved[key])))values[key]=1;
 return distribute(total,keys,values);
}
export function adjustMixTarget(state,decks,key,offset,now=new Date()){
 const daily=dailyProgress(state,now),total=cardsForMinutes(daily.minutes),keys=[...state.decks.map(name=>'text:'+name),...decks.map(deck=>deck.field)];
 if(!keys.includes(key)||!offset)return state;
 const next=mixTargets(state,decks,total);
 if(offset>0){
  for(let i=0;i<offset;i++){
   const donor=keys.filter(other=>other!==key&&next[other]>0).sort((a,b)=>next[b]-next[a]||a.localeCompare(b))[0];
   if(!donor)return state;
   next[donor]--;next[key]++;
  }
 }else{
  const take=Math.min(-offset,next[key]);next[key]-=take;
  for(let i=0;i<take;i++){const receiver=keys.filter(other=>other!==key).sort((a,b)=>next[a]-next[b]||a.localeCompare(b))[0];if(receiver)next[receiver]++;}
 }
 return {...state,dailyStudy:{...daily,targets:next}};
}
export function dailyProgress(state,now=new Date()){
 const saved=state.dailyStudy;
 const day=now.toDateString();
 const sameDay=saved?.day===day;
 const history=[...(saved?.history??[])];
 if(!sameDay&&saved?.turns.length)history.push(summarizeTurns(saved.day,saved.turns));
 return {minutes:saved?.minutes??DEFAULT_MINUTES,day,turns:sameDay?saved.turns:[],cursor:saved?.cursor??{},history:history.slice(-7),...(saved?.targets&&Object.keys(saved.targets).length?{targets:saved.targets}:{}),...(saved?.stickerDays?.length?{stickerDays:saved.stickerDays}:{})};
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
 const target=cardsForMinutes(daily.minutes),targets=mixTargets(state,decks,target);
 const remaining=Math.max(0,target-daily.turns.length);
 const available=[...groups.values()];
 const order=[...new Set([...state.decks.map(d=>'text:'+d),...groups.keys()])];
 let next=null;
 const completed=new Map();for(const turn of daily.turns)completed.set(turn.key,(completed.get(turn.key)||0)+1);
 for(const kind of ['review','fresh']){
  const last=order.indexOf(daily.cursor[kind]);
  const distance=key=>{const index=order.indexOf(key);return (index-last+order.length)%order.length||order.length;};
  const candidates=order.map(key=>groups.get(key)).filter(group=>group?.[kind].length)
   .sort((a,b)=>((targets[b.key]??0)-(completed.get(b.key)??0))-((targets[a.key]??0)-(completed.get(a.key)??0))||distance(a.key)-distance(b.key));
  if(candidates.length)next={...candidates[0][kind][0],kind};
  if(next)break;
 }
 const count=available.reduce((sum,g)=>sum+g.review.length+g.fresh.length,0);
 return {daily,target,remaining,count,next:remaining?next:null,targets,completed:Object.fromEntries(completed)};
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
