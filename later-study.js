export const LATER_TARGET=30;
export const savedForLater=(state,key)=>(state.laterCards?.[key]?.length??LATER_TARGET)<LATER_TARGET;

export function setLater(state,key,save){
 const laterCards={...state.laterCards};
 if(save)laterCards[key]=[];
 else delete laterCards[key];
 return {...state,laterCards};
}

export function countOtherCard(state,key,now){
 if(!state.laterCards)return state;
 const laterCards={...state.laterCards};
 delete laterCards[key];
 for(const [saved,progress] of Object.entries(laterCards)){
  if(progress.length<LATER_TARGET&&!progress.some(review=>review.key===key)){
   laterCards[saved]=[...progress,{key,at:now.toISOString()}];
  }
 }
 return {...state,laterCards};
}

export function uncountOtherCard(state,key,at){
 if(!state.laterCards)return state;
 return {...state,laterCards:Object.fromEntries(Object.entries(state.laterCards).map(([saved,progress])=>[
  saved,progress.filter(review=>review.key!==key||review.at!==at),
 ]))};
}

export function restoreLaterCards(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).filter(([key,progress])=>
  /^(text|geographyPhotos|brainAnatomy|biologySociety):.+$/.test(key)&&Array.isArray(progress)
 ).map(([key,progress])=>[key,progress.filter(review=>
  review&&typeof review.key==='string'&&typeof review.at==='string'
 ).slice(0,LATER_TARGET)]));
}
