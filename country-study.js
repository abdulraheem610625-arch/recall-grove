// Keep geography progress separate from vocabulary, even in a full backup.
const DAY=86_400_000;
export const TIER_NAMES=['Extremely Familiar','Very Familiar','Commonly Known','Moderately Familiar','Less Familiar','Rarely Known','Least Familiar and Most Difficult'];
export const EARLY_UNLOCK=3;
export const emptyGeography=()=>({unlocked:1,entries:{}});
export const learnedInTier=(progress,countries,tier)=>countries.filter(c=>c.tier===tier&&progress.entries[c.id]?.learned).length;
function tierQualifies(entries,countries,tier){
 const current=countries.filter(c=>c.tier===tier);
 return current.length>0&&current.every(c=>entries[c.id])&&current.filter(c=>!entries[c.id].learned).length<=EARLY_UNLOCK;
}
export function photoProgress(state,countries){
 if(state.geographyPhotos)return state.geographyPhotos;
 const entries={...state.geography?.entries};
 for(const [id,trial] of Object.entries(state.geographyTrial?.entries??{})){
  const old=entries[id];
  if(!old||Date.parse(trial.schedule.last_review??trial.schedule.due)>=Date.parse(old.schedule.last_review??old.schedule.due))entries[id]=trial;
 }
 // Prior full-deck unlocks remain earned. Trial eligibility used a different roster.
 let unlocked=state.geography?.unlocked??1;
 while(countries.some(c=>c.tier===unlocked+1)&&tierQualifies(entries,countries,unlocked))unlocked++;
 return {entries,unlocked};
}
export function nextCountry(progress,countries,now=new Date()){
 const available=countries.filter(c=>c.tier<=progress.unlocked);
 const due=available.filter(c=>progress.entries[c.id]&&Date.parse(progress.entries[c.id].schedule.due)<=+now);
 due.sort((a,b)=>Date.parse(progress.entries[a.id].schedule.due)-Date.parse(progress.entries[b.id].schedule.due));
 return due[0]??available.find(c=>!progress.entries[c.id])??null;
}
export function nextCountryReview(progress,countries){
 const times=countries.filter(c=>c.tier<=progress.unlocked).map(c=>Date.parse(progress.entries[c.id]?.schedule?.due)).filter(Number.isFinite);
 return times.length?new Date(Math.min(...times)):null;
}
export function saveCountryReview(progress,countries,country,grade,schedule,now=new Date(),{allowRanked=false}={}){
 if(!countries.some(c=>c.id===country.id&&c.tier===country.tier)||(!allowRanked&&country.tier>progress.unlocked)||!['again','hard','good','easy'].includes(grade))throw Error('Country is not available for study.');
 const previous=progress.entries[country.id], success=grade==='good'||grade==='easy';
 const firstSuccess=grade==='again'?null:previous?.firstSuccess??(success?now.toISOString():null);
 const learned=grade!=='again'&&(Boolean(previous?.learned)||(success&&firstSuccess!==null&&+now-Date.parse(firstSuccess)>=DAY));
 const entries={...progress.entries,[country.id]:{schedule,firstSuccess,learned}};
 const unlock=countries.some(c=>c.tier===progress.unlocked+1)&&country.tier===progress.unlocked&&tierQualifies(entries,countries,progress.unlocked);
 return {entries,unlocked:progress.unlocked+(unlock?1:0),undo:{id:country.id,previous:previous??null,unlocked:progress.unlocked}};
}
export function undoCountryReview(progress){
 if(!progress.undo)return progress;
 const {id,previous,unlocked}=progress.undo,entries={...progress.entries};
 if(previous)entries[id]=previous;else delete entries[id];
 return {unlocked,entries};
}
