import {savedForLater} from './later-study.js';
import {dueCards} from './core.js';

export const DEFAULT_MINUTES=5;
export const MAX_MINUTES=120;
export const cardsForMinutes=minutes=>Math.floor(minutes*60/15);
export function dailyProgress(state,now=new Date()){
 const saved=state.dailyStudy;
 const day=now.toDateString();
 return {minutes:saved?.minutes??DEFAULT_MINUTES,day,turns:saved?.day===day?saved.turns:[],cursor:saved?.cursor??{}};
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
 for(const kind of ['review','fresh']){
  const last=order.indexOf(daily.cursor[kind]);
  for(let i=1;i<=order.length;i++){
   const group=groups.get(order[(last+i)%order.length]);
   if(group?.[kind].length){next={...group[kind][0],kind};break;}
  }
  if(next)break;
 }
 const count=available.reduce((sum,g)=>sum+g.review.length+g.fresh.length,0);
 return {daily,target,remaining,count,next:remaining?next:null};
}
export function recordDaily(state,item,now){
 const daily=dailyProgress(state,now);
 const {key,kind,card}=item;
 const turn={key,kind,id:card.id,at:now.toISOString(),previous:daily.cursor[kind]??null};
 return {...state,dailyStudy:{...daily,cursor:{...daily.cursor,[kind]:key},turns:[...daily.turns,turn]}};
}
export function undoDailyCount(state,now=new Date()){
 const daily=dailyProgress(state,now), turn=daily.turns.at(-1);
 if(!turn)return state;
 const cursor={...daily.cursor};
 if(turn.previous===null)delete cursor[turn.kind];else cursor[turn.kind]=turn.previous;
 return {...state,dailyStudy:{...daily,cursor,turns:daily.turns.slice(0,-1)}};
}
