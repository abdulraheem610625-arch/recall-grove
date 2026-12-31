export const LATER_TARGET=30;
export const LATER_OPTIONS=[
 {label:'A little advanced',target:10},
 {label:'Very difficult',target:LATER_TARGET},
 {label:'Too advanced for now',target:100},
];

function laterEntry(value){
 return Array.isArray(value)?{target:LATER_TARGET,reviews:value}:value;
}

export function laterRemaining(state,key){
 const entry=laterEntry(state.laterCards?.[key]);
 return entry?Math.max(0,entry.target-entry.reviews.length):0;
}
export const savedForLater=(state,key)=>laterRemaining(state,key)>0;

export function setLater(state,key,save,target=LATER_TARGET){
 const laterCards={...state.laterCards};
 if(save)laterCards[key]={target,reviews:[]};
 else delete laterCards[key];
 return {...state,laterCards};
}

export function countOtherCard(state,key,now){
 if(!state.laterCards)return state;
 const laterCards={...state.laterCards};
 delete laterCards[key];
 for(const [saved,value] of Object.entries(laterCards)){
  const entry=laterEntry(value);
  if(entry.reviews.length<entry.target&&!entry.reviews.some(review=>review.key===key)){
   laterCards[saved]={...entry,reviews:[...entry.reviews,{key,at:now.toISOString()}]};
  }
 }
 return {...state,laterCards};
}

export function uncountOtherCard(state,key,at){
 if(!state.laterCards)return state;
 return {...state,laterCards:Object.fromEntries(Object.entries(state.laterCards).map(([saved,value])=>{
  const entry=laterEntry(value);
  return [saved,{...entry,reviews:entry.reviews.filter(review=>review.key!==key||review.at!==at)}];
 }))};
}

export function restoreLaterCards(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).flatMap(([key,value])=>{
  if(!/^(text|geographyPhotos|brainAnatomy|biologySociety|biologyFoundation):.+$/.test(key))return [];
  const entry=laterEntry(value);
  if(!Array.isArray(entry?.reviews)||!LATER_OPTIONS.some(option=>option.target===entry.target))return [];
  const seen=new Set();
  const reviews=entry.reviews.filter(review=>{
   if(!review||typeof review.key!=='string'||typeof review.at!=='string'||seen.has(review.key))return false;
   seen.add(review.key);
   return true;
  }).slice(0,entry.target);
  return [[key,{target:entry.target,reviews}]];
 }));
}
