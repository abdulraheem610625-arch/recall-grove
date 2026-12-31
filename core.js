import {savedForLater,countOtherCard,uncountOtherCard,restoreLaterCards} from './later-study.js';
import {readCardEdits} from './card-edit.js';
import {BIOLOGY_CARDS} from './biology-data.js';
import {COURSE_CARDS} from './biology-course-data.js';
import {restoreCourseWatched} from './biology-course.js';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import Papa from 'papaparse';
export const GRADES = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
const engine = fsrs({enable_fuzz:false});
const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
const validDate = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const key = (c) => JSON.stringify([c.deck,c.type,c.front.trim(),c.back.trim()]);
export const blank = () => ({schema:1,cards:[],reviews:[],decks:['Default']});
export function dueCards(s, now=new Date(), deck=null) {
 return s.cards.filter(c => (!deck || c.deck===deck || c.deck.startsWith(deck+'::')) && !c.suspended && !savedForLater(s,'text:'+c.id) &&
 (!c.buriedUntil || c.buriedUntil<=now.toISOString()) && (!c.schedule || (+new Date(c.schedule.due)<=+now)))
 .sort((a,b) => (a.schedule?.due || '').localeCompare(b.schedule?.due || ''));
}
export function choices(card, now=new Date()) {
 const x=card.schedule;
 return engine.repeat(x ? {...x,due:new Date(x.due),last_review:x.last_review?new Date(x.last_review):undefined} : createEmptyCard(now),now);
}
export function applyReview(s,id,grade,now=new Date()) {
 if(!GRADES.includes(grade)) throw Error('Invalid rating');
 const i=s.cards.findIndex(c=>c.id===id);
 if(i<0) throw Error('Unknown card');
 const c=s.cards[i], schedule=JSON.parse(JSON.stringify(choices(c,now)[grade].card));
 const cards=s.cards.slice(); cards[i]={...c,schedule};
 return countOtherCard({...s,cards,reviews:[...s.reviews,{cardId:id,at:now.toISOString(),grade,previous:c.schedule ?? null}]},'text:'+id,now);
}
export function undoReview(s) {
 const r=s.reviews.at(-1); if(!r) return s;
 return uncountOtherCard({...s,cards:s.cards.map(c=>c.id===r.cardId?{...c,schedule:r.previous}:c),reviews:s.reviews.slice(0,-1)},'text:'+r.cardId,r.at);
}
export function importText(s, text, clean, newId=()=>crypto.randomUUID()) {
 const parsed=Papa.parse(text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),{header:true,skipEmptyLines:'greedy',transformHeader:h=>h.trim().toLowerCase()});
 if(!parsed.meta.fields?.includes('front') || !parsed.meta.fields?.includes('back') || parsed.errors.some(e=>e.code!=='UndetectableDelimiter')) throw Error('Use a valid CSV or TSV with Front and Back columns.');
 const cards=s.cards.slice(),decks=new Set(s.decks),seen=new Set(cards.map(key));
 let added=0, skipped=0;
 for(const row of parsed.data) {
  const type=(row.type||'basic').trim().toLowerCase();
  if(type!=='basic') {skipped++; continue;}
  const c={deck:(row.deck||'Default').trim()||'Default',front:clean(row.front||''),back:clean(row.back||''),type,tags:[...new Set((row.tags||'').split(/\s+/).filter(Boolean))],schedule:null};
  if(!c.front.trim() || !c.back.trim() || seen.has(key(c))) {skipped++; continue;}
  seen.add(key(c)); decks.add(c.deck); cards.push({...c,id:newId()}); added++;
 }
 return {state:{...s,cards,decks:[...decks]},added,skipped};
}
// Repo imports are add-only. Track seen content separately from editable local cards.
export async function readRepoCards(text, clean) {
 const {state} = importText(blank(), text, clean, () => '');
 return Promise.all(state.cards.map(async card => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key(card)));
  const hash = Array.from(new Uint8Array(digest), octet=>octet.toString(16).padStart(2,'0')).join('');
  return {card,hash};
 }));
}
export function mergeRepoCards(state, incoming, newId=()=>crypto.randomUUID()) {
 const seen = new Set(state.repoSeen??[]), existing = new Set(state.cards.map(key));
 const cards = state.cards.slice(), decks = new Set(state.decks);
 let repaired=false;
 for (const {card,hash} of incoming) {
  // The previous published generic type was shortened by HTML sanitization.
  if(card.deck==='Multiplayer Game Development::Photon Fusion 2'&&card.front==='List&lt;SessionInfo&gt;'){
   const oldBack=card.back.replaceAll('&lt;SessionInfo&gt;','');
   const legacy=cards.find(c=>c.deck===card.deck&&c.front==='List'&&c.back===oldBack);
   if(legacy){
    const duplicate=cards.find(c=>c.id!==legacy.id&&key(c)===key(card));
    if(!duplicate||(!duplicate.schedule&&!state.reviews.some(r=>r.cardId===duplicate.id))){
     if(duplicate)cards.splice(cards.indexOf(duplicate),1);
     cards[cards.indexOf(legacy)]={...legacy,front:card.front,back:card.back};
     existing.add(key(card));
     seen.add(hash);
     repaired=true;
     continue;
    }
   }
  }
  if(seen.has(hash)) continue;
  seen.add(hash);
  const signature = key(card);
  if(existing.has(signature)) continue;
  existing.add(signature); decks.add(card.deck);
  cards.push({...card,id:newId()});
 }
 const mapRevision=incoming.find(({card})=>card.deck==='Multiplayer Game Development::Photon Fusion 2'&&card.front==='Photon Fusion 2 evolving concept map')?.card.tags.find(tag=>/^concept_map_v\d+$/.test(tag));
 const mapIds=new Set(cards.filter(c=>c.deck==='Multiplayer Game Development::Photon Fusion 2'&&c.front==='Photon Fusion 2 evolving concept map').map(c=>c.id));
 const resetMap=mapRevision&&Number(mapRevision.slice(13))>Number(state.conceptMapRevision?.slice(13)??0)&&mapIds.size>0;
 const next=seen.size===(state.repoSeen?.length??0)&&!resetMap&&!repaired?state:{...state,cards,decks:[...decks],repoSeen:[...seen]};
 if(resetMap){
  next.conceptMapRevision=mapRevision;
  next.cards=cards.map(c=>mapIds.has(c.id)?{...c,schedule:null}:c);
  next.reviews=state.reviews.filter(r=>!mapIds.has(r.cardId));
  if(state.dailyStudy)next.dailyStudy={...state.dailyStudy,turns:(state.dailyStudy.turns??[]).filter(t=>!mapIds.has(t.id))};
 }
 return {state:next,added:Math.max(0,cards.length-state.cards.length)};
}
function restoreDaily(raw){
 if(!record(raw)||!Number.isInteger(raw.minutes)||raw.minutes<1||raw.minutes>120)return null;
 const cursor={};
 for(const kind of ['review','fresh'])if(typeof raw.cursor?.[kind]==='string')cursor[kind]=raw.cursor[kind];
 const turns=Array.isArray(raw.turns)?raw.turns.filter(t=>record(t)&&['review','fresh'].includes(t.kind)&&
  typeof t.key==='string'&&typeof t.id==='string'&&validDate(t.at)&&(t.previous===null||typeof t.previous==='string')):[];
 const history=Array.isArray(raw.history)?raw.history.filter(day=>record(day)&&typeof day.day==='string'&&
  Number.isInteger(day.total)&&day.total>0&&Number.isInteger(day.fresh)&&day.fresh>=0&&day.fresh<=day.total
 ).slice(-7).map(({day,total,fresh})=>({day,total,fresh})):[];
 const targets=record(raw.targets)?Object.fromEntries(Object.entries(raw.targets).filter(([key,value])=>typeof key==='string'&&Number.isInteger(value)&&value>=0).slice(0,500)):{};
 const stickerDays=Array.isArray(raw.stickerDays)?[...new Set(raw.stickerDays.filter(day=>typeof day==='string'&&validDate(day)))]:[];
 return {minutes:raw.minutes,day:typeof raw.day==='string'?raw.day:'',cursor,turns,history,...(raw.targetMode==='manual'&&Object.keys(targets).length?{targetMode:'manual',targets}:{}),...(stickerDays.length?{stickerDays}:{})};
}
export function parseBackup(raw,clean) {
 const b=JSON.parse(raw); if(!record(b)||b.format!=='recall-rebuild' || b.version!==1) throw Error('Not a supported full backup. For the original Recall Grove, try its CSV export.');
 const s=b.state;
 if(!record(s)||s.schema!==1||!Array.isArray(s.cards)||!Array.isArray(s.decks)||!s.decks.length||!Array.isArray(s.reviews)||s.decks.some(d=>typeof d!=='string'||!d.trim())) throw Error('Invalid backup structure.');
 const scheduleOK = (v) => v===null || (record(v)&&validDate(v.due)&&(!v.last_review||validDate(v.last_review))&&['stability','difficulty','learning_steps','scheduled_days','reps','lapses','state'].every(k=>Number.isFinite(v[k])));
 function restoreGeography(raw,validId=id=>/^[A-Z]{3}$/.test(id),maxTier=7){
 if(record(raw)&&record(raw.entries)&&Number.isInteger(raw.unlocked)&&raw.unlocked>=1&&raw.unlocked<=maxTier){
  const entries={};
  for(const [id,item] of Object.entries(raw.entries)){
   if(!validId(id)||!record(item)||!item.schedule||!scheduleOK(item.schedule)||
     (item.firstSuccess!==null&&!validDate(item.firstSuccess))||typeof item.learned!=='boolean')throw Error('Invalid image deck progress.');
   entries[id]={schedule:item.schedule,firstSuccess:item.firstSuccess,learned:item.learned};
  }
  return {unlocked:raw.unlocked,entries};
 }
 }
 const geography=restoreGeography(s.geography),geographyTrial=restoreGeography(s.geographyTrial),geographyPhotos=restoreGeography(s.geographyPhotos);
 const brainAnatomy=restoreGeography(s.brainAnatomy,id=>/^(0[1-9]|1[0-7])$/.test(id),1);
 const biologySociety=restoreGeography(s.biologySociety,id=>BIOLOGY_CARDS.some(c=>c.id===id),1);
 const biologyFoundation=restoreGeography(s.biologyFoundation,id=>COURSE_CARDS.some(c=>c.id===id),1);
 const biologyFoundationWatched=Array.isArray(s.biologyFoundationWatched)?restoreCourseWatched(s.biologyFoundationWatched):null;
 const ids=new Set();
 const cards=s.cards.map(c=>{
  if(!record(c)||typeof c.id!=='string'||!c.id||ids.has(c.id)||typeof c.front!=='string'||typeof c.back!=='string'||!s.decks.includes(c.deck)||c.type!=='basic'||!Array.isArray(c.tags)||c.tags.some(t=>typeof t!=='string')||!scheduleOK(c.schedule)) throw Error('Invalid card in backup.');
  ids.add(c.id);
  return {id:c.id,front:clean(c.front),back:clean(c.back),deck:c.deck,type:'basic',tags:c.tags,schedule:c.schedule,...(c.suspended===true?{suspended:true}:{}),...(validDate(c.buriedUntil)?{buriedUntil:c.buriedUntil}:{})};
 });
 const reviews=s.reviews.map(r=>{
  if(!record(r)||typeof r.cardId!=='string'||!validDate(r.at)||!GRADES.includes(r.grade)||!scheduleOK(r.previous)) throw Error('Invalid review history.');
  return {cardId:r.cardId,at:r.at,grade:r.grade,previous:r.previous};
 });
 const laterCards=restoreLaterCards(s.laterCards);
 const dailyStudy=restoreDaily(s.dailyStudy), cardEdits=readCardEdits(s.cardEdits);
 const repoSeen=Array.isArray(s.repoSeen)?[...new Set(s.repoSeen.filter(x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x)))]:[];
  return {schema:1,cards,decks:[...new Set(s.decks)],reviews,...(geography?{geography}:{}),...(geographyTrial?{geographyTrial}:{}),...(geographyPhotos?{geographyPhotos}:{}),...(brainAnatomy?{brainAnatomy}:{}),...(biologySociety?{biologySociety}:{}),...(biologyFoundation?{biologyFoundation}:{}),...(biologyFoundationWatched?{biologyFoundationWatched}:{}),...(repoSeen.length?{repoSeen}:{}),...(/^concept_map_v\d+$/.test(s.conceptMapRevision??'')?{conceptMapRevision:s.conceptMapRevision}:{}),...(dailyStudy?{dailyStudy}:{}),...(Object.keys(laterCards).length?{laterCards}:{}),...(Object.keys(cardEdits).length?{cardEdits}:{})};
}
export const backup = (s) => JSON.stringify({format:'recall-rebuild',version:1,state:{schema:s.schema,cards:s.cards,decks:s.decks,reviews:s.reviews,...(s.geography?{geography:{unlocked:s.geography.unlocked,entries:s.geography.entries}}:{}),...(s.geographyTrial?{geographyTrial:{unlocked:s.geographyTrial.unlocked,entries:s.geographyTrial.entries}}:{}),...(s.geographyPhotos?{geographyPhotos:{unlocked:s.geographyPhotos.unlocked,entries:s.geographyPhotos.entries}}:{}),...(s.brainAnatomy?{brainAnatomy:{unlocked:1,entries:s.brainAnatomy.entries}}:{}),...(s.biologySociety?{biologySociety:{unlocked:1,entries:s.biologySociety.entries}}:{}),...(s.biologyFoundation?{biologyFoundation:{unlocked:1,entries:s.biologyFoundation.entries}}:{}),...(s.biologyFoundationWatched?{biologyFoundationWatched:restoreCourseWatched(s.biologyFoundationWatched)}:{}),...(s.cardEdits?{cardEdits:s.cardEdits}:{}),...(s.laterCards?{laterCards:s.laterCards}:{}),...(s.dailyStudy?{dailyStudy:s.dailyStudy}:{}),...(s.repoSeen?.length?{repoSeen:s.repoSeen}:{}),...(s.conceptMapRevision?{conceptMapRevision:s.conceptMapRevision}:{})}},null,2);
export const exportCSV = (s) => Papa.unparse(s.cards.map(c=>[c.front,c.back,c.tags.join(' '),c.deck,c.type]),{quotes:true,header:false,escapeFormulae:true}).replace(/^/,'"Front","Back","Tags","Deck","Type"\r\n');
