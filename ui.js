import {LATER_OPTIONS,laterRemaining,savedForLater,setLater,countOtherCard,uncountOtherCard} from './later-study.js';
import {prepareCardImage} from './card-edit.js';
import {dailyProgress,dailyQueue,studyOverview,recordDaily,undoDailyCount,cardsForMinutes,MAX_MINUTES,adjustMixTarget,awardDailySticker} from './daily-study.js';
import DOMPurify from 'dompurify';
import {photonDiagram} from './photon-diagrams.js';
import {vocabularyDiagram} from './vocabulary-terminology.js';
import {photonAnswer} from './photon-answers.js';
import { blank,dueCards,choices,applyReview,undoReview,GRADES,importText,parseBackup,backup,exportCSV,readRepoCards,mergeRepoCards } from './core.js';
import { load,save } from './storage.js';
import {COUNTRIES} from './map-data.js';
import {BRAIN_CARDS} from './brain-data.js';
import {BIOLOGY_CARDS} from './biology-data.js';
import {COURSE_CHAPTERS,COURSE_LESSONS} from './biology-course-data.js';
import {COURSE_DECK,COURSE_WATCHED,visibleDeckCards,setCourseWatched,courseCardCount} from './biology-course.js';
import {studyImage,showFullImage} from './study-image.js';
import {emptyGeography,photoProgress,nextCountry,nextCountryReview,saveCountryReview,undoCountryReview} from './country-study.js';
import './app.css';
import {eligibleForPronunciation,safeTerm,textCardTerm,createPronunciationController} from './pronunciation.js';
import { enqueueNewCards, pushPublicCard } from './public-sync.js';
const el=(tag,value)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;return e;};
const view=document.querySelector('#view'), status=document.querySelector('#status');
const announce=(s)=>{status.textContent=s;};
const pronunciation=createPronunciationController({synth:window.speechSynthesis,Utterance:window.SpeechSynthesisUtterance,storage:{getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)},onStatus:announce});
let pronunciationFront=null;
// A trusted gesture primes auto-play on Safari/iOS without reading an answer.
for(const type of ['click','keydown'])document.addEventListener(type,event=>{if(event.isTrusted)pronunciation.arm();},{capture:true});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pronunciation.stop();});
function pronunciationControls(node,deck,card){
 if(!pronunciation.supported||!eligibleForPronunciation(deck,card))return;
 const term=deck?safeTerm(cardEdit(deck,card).title??card.term):textCardTerm(node);
 if(!term)return;
 pronunciationFront={key:(deck?.field??'text')+':'+card.id,term};
 node.classList.add('pronunciation-front');
 const controls=el('div');controls.className='pronunciation-controls';
 const speaker=button('',()=>pronunciation.manual());
 speaker.className='pronounce-term';speaker.title='Pronounce '+term;speaker.setAttribute('aria-label','Pronounce '+term);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d','M11 4 6 9H3v6h3l5 5V4ZM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12');
 path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
 svg.append(path);speaker.append(svg);
 const auto=button('',()=>{pronunciation.toggle();refreshAuto();});
 auto.className='pronunciation-auto';
 function refreshAuto(){
  auto.textContent=pronunciation.auto?'Auto on':'Auto off';
  auto.setAttribute('aria-label','Auto speak');auto.setAttribute('aria-pressed',String(pronunciation.auto));
  auto.title=pronunciation.auto&&!pronunciation.armed?'Tap the speaker once to enable speech for this session.':'Automatically pronounce the next front in supported decks.';
 }
 refreshAuto();controls.append(speaker,auto);node.prepend(controls);
}

function clean(html){return DOMPurify.sanitize(String(html),{ALLOWED_TAGS:['div','span','p','br','h1','h2','h3','small','strong','em','b','i','u','ol','ul','li','blockquote','code','pre','sub','sup'],ALLOWED_ATTR:['title'],ALLOW_DATA_ATTR:false});}
function rich(content, node=el('div')){node.innerHTML=clean(content);return node;}
function textHTML(raw){const d=el('div',raw.trim());return d.innerHTML.replace(/\r?\n/g,'<br>');}
const plain=(html)=>rich(html).textContent;
const DAILY=Symbol('daily study');
let state, route='study', selected=DAILY, showing=false, busy=false, filter='', editing=null;
let syncKey='', syncRunning=false, syncTimer=0, imageShowing=false, dailyShowing=null, editPin=null;
function scheduleSync(ms=500){clearTimeout(syncTimer);syncTimer=setTimeout(drain,ms);}
async function transaction(build,message,{queue=false,quiet=false}={}){
 if(busy)return false;busy=true;
 try{let next=await build(state);if(!next)return false;if(queue)next=enqueueNewCards(state,next);
 const stickerUnlocked=(next.dailyStudy?.stickerDays?.length??0)>(state.dailyStudy?.stickerDays?.length??0);
 await save(next);state=next;if(!quiet){announce(stickerUnlocked?'Daily target complete! A new pony sticker is unlocked.':typeof message==='function'?message():message??'Saved.');draw();}return true;
 }catch(e){announce(e.message||'Something went wrong.');return false;}
 finally{busy=false;if(queue)scheduleSync();}
}
async function drain(){
 if(syncRunning||!navigator.onLine||!syncKey||!state?.publicSync?.pending?.length)return;
 if(busy){scheduleSync(1500);return;}syncRunning=true;
 try{const {endpoint,pending}=state.publicSync, id=pending[0], c=state.cards.find(x=>x.id===id);
 if(c)await pushPublicCard(endpoint,syncKey,c);
 if(busy){scheduleSync(1500);return;}
 if(state.publicSync?.endpoint!==endpoint)return;
 if(await transaction(s=>({...s,publicSync:{...s.publicSync,pending:s.publicSync.pending.filter(x=>x!==id)}}),null,{quiet:true})){
   if(state.publicSync.pending.length)scheduleSync();else announce('All queued public cards synced.');
 }
 }catch(e){announce(e.message||'GitHub sync paused. Local cards are safe.');scheduleSync(60000);}
 finally{syncRunning=false;}
}
let repoLoading=false, lastRepoCheck=0;
async function refreshRepo(force=false){
 if(!state||repoLoading||!navigator.onLine||(!force&&Date.now()-lastRepoCheck<60000))return;
 repoLoading=true;
 try{
   const url=new URL('./known-vocabulary.csv',location.href);
   const response=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error('Cards are temporarily unavailable.');
   const incoming=await readRepoCards(await response.text(),clean);
   if(busy){if(force)announce('Another change is saving. Try again in a moment.');return;}
   let added=0,changed=false;
   const saved=await transaction(s=>{
     const result=mergeRepoCards(s,incoming);added=result.added;changed=result.state!==s;
     return changed?result.state:null;
   },null,{quiet:true});
   if(changed&&!saved)return;
   lastRepoCheck=Date.now();
   if(added){
     announce(added+' '+(added===1?'new card':'new cards')+' added from GitHub.');
     if(route==='study'&&!showing&&!document.querySelector('.study-editor[open]'))draw();
     if(route==='cards'){
      view.oncardsupdated?.();
      view.querySelector('.study-overview')?.replaceWith(drawStudyOverview());
     }
   }else if(force)announce('You already have the latest GitHub cards.');
 }catch{if(force)announce('Could not check GitHub cards. Your local cards are safe.');}
 finally{repoLoading=false;}
}
window.addEventListener('online',()=>{scheduleSync();refreshRepo();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshRepo();});

function button(name,action,primary=false){const b=el('button',name);b.type='button';b.className=primary?'primary':'';b.addEventListener('click',action);return b;}
function group(...nodes){const d=el('div');d.className='row';d.append(...nodes);return d;}
function label(t,input){const n=el('label',t);n.append(input);return n;}
function heading(t){view.append(el('h1',t));}
function menu(values,current,onchange,all=false){const s=el('select');if(all){const o=el('option','All decks');o.value='';s.append(o);} for(const v of values){const o=el('option',v.replaceAll('::',' / '));o.value=v;s.append(o);}s.value=current;s.onchange=()=>onchange(s.value);return s;}
const WORLD_MAP={label:'World Map',field:'geographyPhotos',cards:COUNTRIES};
const BRAIN={label:'Brain Anatomy',field:'brainAnatomy',cards:BRAIN_CARDS};
const BIOLOGY={
 label:'Biology & Society',
 field:'biologySociety',
 cards:BIOLOGY_CARDS.map(c=>({...c,tier:1})),
};
const IMAGE_DECKS=[WORLD_MAP,BRAIN,BIOLOGY,COURSE_DECK];
const isBiology=deck=>deck===BIOLOGY||deck===COURSE_DECK;

const biologyQuestion=card=>card.question??'What does it mean?';
function biologyImages(card,answer,lazy=false){
 const images=[];
 if(card.anatomy){
  const id=card.id==='amygdala'?'14':'13';
  const labelled=answer||Boolean(card.question);
  const side=labelled?'back':'front';
  const alt=labelled?card.term+' highlighted in the Brain Anatomy diagram.':'Brain diagram with one region highlighted.';
  images.push(studyImage('brain-anatomy/'+id+'/'+side+'.webp',alt,lazy));
 }
 if(answer)images.push(studyImage('biology-society/'+card.id+'.svg',card.alt,lazy));
 return images;
}
function studyDeckPicker(){
 const picker=menu(state.decks,typeof selected==='string'?selected:'',()=>{},true);
 const daily=el('option','Daily mix');daily.value='daily';
 picker.prepend(daily);
 const options=new Map([[daily,DAILY]]);
 if(selected===DAILY)daily.selected=true;
 let previous=Array.from(picker.options).find(o=>o.value==='English Vocabulary');
 for(const deck of IMAGE_DECKS){
  const option=el('option',deck.label);
  option.value='builtin:'+deck.field;
  options.set(option,deck);
  if(previous)previous.after(option);else picker.append(option);
  previous=option;
  if(selected===deck)option.selected=true;
 }
 picker.onchange=()=>{
  selected=options.get(picker.selectedOptions[0])??picker.value;
  showing=false;imageShowing=false;dailyShowing=null;editPin=null;draw();
 };
 const field=label('Deck',picker);field.className='study-deck-picker';
 return field;
}
const imageProgress=(s,deck)=>deck===WORLD_MAP?photoProgress(s,COUNTRIES):s[deck.field]??emptyGeography();
function addRatingTime(control,due,now){
 const minutes=Math.max(1,Math.round((+new Date(due)-+now)/60000));
 control.classList.add('rating');
 control.append(el('small',minutes<60?minutes+' min':minutes<1440?Math.round(minutes/60)+' hr':Math.round(minutes/1440)+' d'));
}
function drawImageDeck(deck,mixed=null){
 view.classList.toggle('world-map-study',deck===WORLD_MAP||deck===BRAIN);
 const brain=deck===BRAIN, biology=isBiology(deck);
 const {field}=deck, cards=visibleDeckCards(state,deck);
 const readProgress=s=>imageProgress(s,deck);
 const progress=readProgress(state);
 const undoLabel=deck===WORLD_MAP?'Undo last map review':'Undo last '+deck.label+' review';
 if(!mixed)heading(deck===WORLD_MAP?'World Countries':deck.label);
 const total=cards.filter(c=>progress.entries[c.id]?.learned).length;
 if(!mixed)view.append(el('p',total+' of '+cards.length+(biology?' terms learned':brain?' structures learned':' countries learned')));
 const available=cards.filter(card=>!savedForLater(state,cardEditKey(deck,card)));
 const c=imageShowing||mixed?.card||(editPin?.deck===deck?editPin.card:null)||nextCountry(progress,available);
 if(!c){
  const next=nextCountryReview(progress,available);
  view.append(el('p',next?'No cards due yet. Next review: '+next.toLocaleString()+'.':deck===COURSE_DECK?'Tick a prepared video in the lesson checklist to unlock its cards.':'No cards available.'));
 }else{
  const card=el('article');card.className=deck===COURSE_DECK?'biology-card course-study-card':biology?'biology-card':'country-card';
  const maps=cardPictures(deck,c,Boolean(imageShowing));
  const edit=cardEdit(deck,c);
  const map=maps[0];
  if(brain)view.append(el('p','Stage '+c.stage+' of 5'));
  if(biology){
   card.append(el('h2',edit.title??c.term));
   if(deck===COURSE_DECK)card.append(el('small','Video '+c.lesson+' · '+COURSE_LESSONS[c.lesson-1].title));
   if(imageShowing)card.append(answerNotes(deck,c));
   else card.append(el('p',biologyQuestion(c)));
  }else if(!brain||!imageShowing||edit.title){
   card.append(el('h2',imageShowing?(edit.title??c.name):brain?'Which structure is highlighted?':'Which country is highlighted?'));
  }
  card.append(...maps);
  if(!imageShowing&&biology)pronunciationControls(card,deck,c);
  if(!biology&&imageShowing){
   const notes=answerNotes(deck,c);
   if(notes.childElementCount)card.append(notes);
  }
  const zoomLabel=deck===WORLD_MAP?'Zoom map':'Zoom image';
  const zoom=button(zoomLabel,()=>{
   const failed=images.filter(img=>img.complete&&!img.naturalWidth);
   if(failed.length){for(const img of failed)img.src=img.src;updateImages();return;}
   const enlarged=map.classList.toggle('zoomed');
   zoom.setAttribute('aria-pressed',String(enlarged));
   map.tabIndex=enlarged?0:-1;
   if(enlarged){
    for(const img of images)showFullImage(img);
    map.scrollLeft=(map.scrollWidth-map.clientWidth)/2;
    map.scrollTop=(map.scrollHeight-map.clientHeight)/2;
   }
  });
  zoom.setAttribute('aria-pressed','false');
  const actions=group();
  actions.classList.add('country-actions');
  view.append(card,actions);
  card.classList.toggle('country-answer',imageShowing&&(!brain||Boolean(edit.title)));
  if(!imageShowing){const controls=group(button('Show answer',()=>{imageShowing=c;dailyShowing=mixed;draw();view.querySelector('.country-grade button')?.focus({preventScroll:true});},true));controls.classList.add('study-primary');actions.append(controls);}
  else{
   const gradeRow=group(...['again','hard','good','easy'].map((grade,i)=>button(['Again','Hard','Good','Easy'][i],async()=>{
    await transaction(s=>{
     const current=readProgress(s);
     const allowRanked=Boolean(mixed)&&deck===WORLD_MAP;
     if(c.tier>current.unlocked&&!allowRanked){imageShowing=false;return null;}
     const now=new Date(), schedule=JSON.parse(JSON.stringify(choices({schedule:current.entries[c.id]?.schedule??null},now)[GRADES[i]].card));
     const currentCards=visibleDeckCards(s,deck);
     if(deck===COURSE_DECK&&!currentCards.some(card=>card.id===c.id)){imageShowing=false;dailyShowing=null;return null;}
     const updated=saveCountryReview(current,currentCards,c,grade,schedule,now,{allowRanked});
     imageShowing=false;dailyShowing=null;editPin=null;
     const next=countOtherCard({...s,[field]:updated},cardEditKey(deck,c),now);
     return mixed?recordDaily(next,mixed,now):next;
    },'Review saved.');
    if(!imageShowing)draw();
   })));
   const now=new Date(), options=choices({schedule:progress.entries[c.id]?.schedule??null},now);
   Array.from(gradeRow.children).forEach((control,i)=>addRatingTime(control,options[GRADES[i]].card.due,now));
   gradeRow.classList.add('country-grade','study-ratings');actions.append(gradeRow);
  }
  const editButton=button('Edit card',()=>editStudyCard(deck,c,mixed));
  editButton.className='edit-study-card';
  const tools=group(editButton,laterButton(deck,c));tools.classList.add('study-tools');actions.append(tools);
  if(map){zoom.classList.add('study-zoom');actions.append(zoom);}
  const images=maps.map(frame=>frame.querySelector('img'));
  const imageStatus=el('p','Image unavailable. Reconnect and try again.');
  imageStatus.hidden=true;
  if(map)card.append(imageStatus);
  function updateImages(){
   const failed=images.some(img=>img.complete&&!img.naturalWidth);
   const ready=images.every(img=>img.complete&&img.naturalWidth>0);
   for(const img of images)img.hidden=img.complete&&!img.naturalWidth;
   imageStatus.hidden=!failed;
   for(const control of actions.querySelectorAll('button:not(.edit-study-card):not(.save-for-later)'))control.disabled=!ready;
   if(failed)zoom.disabled=false;
   zoom.textContent=failed?'Retry image':zoomLabel;
  }
  for(const image of images){
   image.addEventListener('load',updateImages);
   image.addEventListener('error',updateImages);
  }
  updateImages();
 }
 if(!mixed&&progress.undo)view.append(group(button(undoLabel,()=>{imageShowing=false;return transaction(s=>undoImageCard(s,deck),'Last review undone.');})));
}
let courseOpen=true,openChapters=new Set();
function drawCourseChecklist(){
 const watched=new Set(state[COURSE_WATCHED]??[]);
 const firstUnwatched=COURSE_LESSONS.find(l=>!watched.has(l.videoId));
 const panel=el('details');panel.className='course-checklist';panel.open=courseOpen;
 panel.addEventListener('toggle',()=>{if(panel.isConnected)courseOpen=panel.open;});
 const unlocked=visibleDeckCards(state,COURSE_DECK).length;
 panel.append(el('summary','Course video checklist · '+watched.size+' / '+COURSE_LESSONS.length));
 panel.append(el('p',unlocked+' cards unlocked of '+COURSE_DECK.cards.length+' prepared. Tick a watched lesson to unlock its prepared cards; unticking hides its cards without erasing reviews.'));
 panel.append(el('small','Initial cards are original topic-based study aids, not complete video transcriptions. A lesson marked “Cards pending” has no prepared cards yet.'));
 const track=el('progress');track.max=COURSE_LESSONS.length;track.value=watched.size;track.setAttribute('aria-label','Course videos watched');panel.append(track);
 for(const chapter of COURSE_CHAPTERS){
  const lessons=COURSE_LESSONS.filter(l=>l.chapter===chapter.number);
  const section=el('details');section.className='course-chapter';
  section.open=openChapters.has(chapter.number)||(!openChapters.size&&chapter.number===firstUnwatched?.chapter);
  section.addEventListener('toggle',()=>{if(!section.isConnected)return;if(section.open)openChapters.add(chapter.number);else openChapters.delete(chapter.number);});
  section.append(el('summary',chapter.number+'. '+chapter.title+' ('+lessons.filter(l=>watched.has(l.videoId)).length+'/'+lessons.length+')'));
  for(const lesson of lessons){
   const row=el('div');row.className='course-lesson';
   const box=el('input');box.type='checkbox';box.checked=watched.has(lesson.videoId);box.setAttribute('aria-label','Mark video '+lesson.index+' watched: '+lesson.title);
   box.onchange=()=>{
    const checked=box.checked;
    showing=false;imageShowing=false;dailyShowing=null;editPin=null;
    openChapters.add(chapter.number);courseOpen=true;
    transaction(s=>setCourseWatched(s,lesson.videoId,checked),checked?'Video marked watched; prepared cards are unlocked.':'Video marked unwatched; review history retained.');
   };
   const description=el('div');description.className='course-lesson-description';
   const title=el('label',lesson.index+'. '+lesson.title);title.append(box);title.className='course-lesson-label';
   const links=el('div');
   const a=el('a','Open video');a.href='https://www.youtube.com/watch?v='+lesson.videoId;a.target='_blank';a.rel='noopener noreferrer';links.append(a);
   if(lesson.alternateVideoId){const alt=el('a','English alternative');alt.href='https://www.youtube.com/watch?v='+lesson.alternateVideoId;alt.target='_blank';alt.rel='noopener noreferrer';links.append(alt);}
   const count=courseCardCount(lesson.videoId);
   description.append(title,el('small',count?count+' cards prepared':'Cards pending'),links);
   if(lesson.note)description.append(el('small',lesson.note));
   row.append(description);section.append(row);
  }
  panel.append(section);
 }
 return panel;
}
let browseDeck=null;
function cardPictures(deck,card,back,lazy=false){
 const image=cardEdit(deck,card)[back?'backImage':'frontImage'];
 if(image)return [studyImage(image,'Custom '+(back?'answer':'question')+' image',lazy)];
 const diagram=back&&(photonDiagram(card.deck,plain(card.front))||vocabularyDiagram(card.deck,rich(card.front).querySelector('[title="RG Vocabulary Term"]')?.textContent??plain(card.front)));
 if(diagram){
  const frame=studyImage(diagram,plain(card.front)+' — answer diagram',lazy);
  frame.classList.add('photon-diagram');
  if(diagram.includes('evolving-concept-map'))frame.classList.add('concept-map-diagram');
  return [frame];
 }
 if(!IMAGE_DECKS.includes(deck))return [];
 if(deck===BIOLOGY)return biologyImages(card,back,lazy);
 if(deck===COURSE_DECK)return back?[studyImage('biology-foundation/'+card.id+'.svg',card.alt,lazy)]:[];
 if(deck===BRAIN)return [studyImage('brain-anatomy/'+card.id+'/'+(back?'back':'front')+'.webp',back?card.name:'Brain anatomy question',lazy)];
 return [studyImage('world-maps/'+card.id+'.webp','World map with one country highlighted in blue.',lazy)];
}
function displayedCardSide(card,answer,node=el('div')){
 const rewrite=answer&&photonAnswer(card.deck,plain(card.back));
 if(rewrite){node.textContent=rewrite;return node;}
 return rich(answer?card.back:card.front,node);
}
function openCardPreview(deck,card,title,answer){
 const dialog=el('dialog');
 dialog.className='card-preview';
 dialog.setAttribute('aria-label',title);
 const content=el('div');
 const full=button('Full detail',async()=>{
  full.disabled=true;
  const results=await Promise.all([...content.querySelectorAll('img[data-full]')].map(showFullImage));
  if(full.disabled)full.textContent=results.every(Boolean)?'Full detail loaded':'Full detail unavailable';
 });
 const flip=button('',()=>{answer=!answer;render();});
 function render(){
  flip.textContent=answer?'Show front':'Show answer';
  content.replaceChildren();
  if(!IMAGE_DECKS.includes(deck)){
   content.append(displayedCardSide(card,answer),...cardPictures(deck,card,answer));
  }else{
   content.append(el('h2',answer||isBiology(deck)?title:deck===BRAIN?'Which structure is highlighted?':'Which country is highlighted?'));
   if(isBiology(deck)&&!answer)content.append(el('p',biologyQuestion(card)));
   content.append(...cardPictures(deck,card,answer));
   if(answer)content.append(answerNotes(deck,card));
  }
  full.hidden=!content.querySelector('img[data-full]');
  full.disabled=false;
  full.textContent='Full detail';
  dialog.scrollTop=0;
 }
 const close=button('Close',()=>dialog.close());
 close.autofocus=true;
 const actions=group(flip,close,full);
 if(!IMAGE_DECKS.includes(deck)){
  actions.append(button('Edit',()=>{dialog.close();editing=card;draw();view.querySelector('textarea')?.focus();}));
  if(card.suspended)actions.append(button('Resume',()=>{dialog.close();return transaction(s=>({...s,cards:s.cards.map(c=>c.id===card.id?{...c,suspended:false}:c)}),'Card resumed.');}));
  actions.append(button('Delete',()=>{
   if(confirm('Delete this card?')){
    dialog.close();
    return transaction(s=>({...s,cards:s.cards.filter(c=>c.id!==card.id)}),'Card deleted.');
   }
  }));
 }
 dialog.append(actions,content);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 view.append(dialog);
 render();
 dialog.showModal();
}
function drawCardBrowser(){
 const section=el('section'), decks=group(), q=el('input'), list=el('div');
 decks.className='card-decks row';
 q.type='search';q.value=filter;
 list.className='browse-grid';
 const courseSlot=el('div');
 section.append(decks,courseSlot,label('Find cards in this deck',q),list);
 view.append(section);
 function render(){
  const choices=state.decks.map(name=>({key:name,label:name,cards:state.cards.filter(c=>c.deck===name)}));
  const vocab=choices.findIndex(d=>d.key==='English Vocabulary');
  choices.splice(vocab<0?choices.length:vocab+1,0,...IMAGE_DECKS.map(deck=>({key:deck,label:deck.label,cards:visibleDeckCards(state,deck)})));
  if(!choices.some(d=>d.key===browseDeck))browseDeck=choices[vocab]?.key??choices.find(d=>d.cards.length)?.key??choices[0].key;
  decks.replaceChildren(...choices.map(d=>{
   const tab=button(d.label+' ('+d.cards.length+')',()=>{browseDeck=d.key;filter='';q.value='';render();},d.key===browseDeck);
   tab.setAttribute('aria-pressed',String(d.key===browseDeck));return tab;
  }));
  const deck=choices.find(d=>d.key===browseDeck);
  courseSlot.replaceChildren(...(deck.key===COURSE_DECK?[drawCourseChecklist()]:[]));
  const builtIn=IMAGE_DECKS.includes(deck.key);
  const query=filter.trim().toLowerCase();
  const tiles=[];
  for(const card of deck.cards){
   const front=builtIn?null:rich(card.front);
   const title=builtIn?cardEdit(deck.key,card).title??card.term??card.name:front.querySelector('[title="RG Vocabulary Term"]')?.textContent??front.textContent;
   const searchable=builtIn?[title,card.definition]:[title,query?displayedCardSide(card,true).textContent:'',...card.tags];
   if(!searchable.join(' ').toLowerCase().includes(query))continue;
   const tile=el('article');
   for(const answer of [false,true]){
    const side=answer?'Back':'Front';
    const part=button('',()=>openCardPreview(deck.key,card,title,answer));
    part.setAttribute('aria-label',side+' of '+title);
    part.append(el('small',side));
    part.append(...cardPictures(deck.key,card,answer,true).map(frame=>frame.firstElementChild));
    if(!builtIn||isBiology(deck.key)||answer)part.append(el('span',!builtIn&&answer?'Show answer':title));
    tile.append(part);
   }
   tiles.push(tile);
  }
  list.replaceChildren(...(tiles.length?tiles:[el('p','No matching cards.')]));
 }
 function refreshCards(){if(section.isConnected)render();}
 view.oncardsupdated=refreshCards;
 q.oninput=()=>{filter=q.value;render();};
 render();
}
let overviewOpen=true;
function drawStudyOverview(){
 const daily=dailyProgress(state);
 const {rows,total,left,seen,today,days,pace,hasHistory}=studyOverview(state,IMAGE_DECKS,imageProgress,daily);
 const panel=el('details');
 panel.className='study-overview';panel.open=overviewOpen;
 panel.addEventListener('toggle',()=>{if(panel.isConnected)overviewOpen=panel.open;});
 function estimate(value){
  return value===null?'Estimate pending':value===0?'All seen':value+' '+(value===1?'day':'days');
 }
 panel.append(el('summary','Deck progress · '+seen+' / '+total+' seen · '+estimate(days)));
 function coverageBar(total,seen,today,label){
  const track=el('div');track.className='coverage-bar';
  track.setAttribute('role','img');
  track.setAttribute('aria-label',label+' · '+(seen-today)+' earlier, '+today+' new today, '+(total-seen)+' left');
  for(const [name,count] of [['earlier',seen-today],['today',today]]){
   if(!count)continue;
   const segment=el('span');segment.className='coverage-'+name;
   segment.style.width=(count/total*100)+'%';
   track.append(segment);
  }
  return track;
 }
 const legend=el('p');legend.className='coverage-legend';
 for(const [name,caption] of [['earlier',(seen-today)+' seen earlier'],['today',today+' new today']]){
  const item=el('span',caption);item.className='coverage-key-'+name;legend.append(item);
 }
 panel.append(coverageBar(total,seen,today,'Overall coverage'),legend);
 panel.append(el('p',daily.turns.length+' / '+cardsForMinutes(daily.minutes)+' Daily Mix reviews today'));
 panel.append(el('p',left+' cards left to see · '+pace.toLocaleString(undefined,{maximumFractionDigits:1})+' new cards/day estimated'));
 const table=el('table'), head=el('thead'), header=el('tr'), body=el('tbody');
 for(const name of ['Deck','Seen','Left','Est. time']){
  const cell=el('th',name);cell.scope='col';header.append(cell);
 }
 head.append(header);table.append(head,body);
 for(const row of rows){
  const line=el('tr'), name=el('th',row.label);name.scope='row';
  if(row.total)name.append(coverageBar(row.total,row.seen,row.today,row.label));
  const count=el('td',row.seen+' / '+row.total);
  if(row.today){const todayCount=el('small','+'+row.today+' today');todayCount.className='coverage-count-today';count.append(todayCount);}
  line.append(name,count,el('td',String(row.left)),
   el('td',row.total?estimate(row.days):'Empty'));
  body.append(line);
 }
 const note=hasHistory?'Estimates use your recent mix of new cards and reviews.':'Starting estimate assumes half your time goes to new cards.';
 const extra=' New today counts first reviews in Daily Mix. Completion means seeing every card once. Locked tiers and cards saved for later can add time.';
 panel.append(table,el('small',note+extra));
 return panel;
}
let allocationOpen=false;
function drawDailyControls(){
 const plan=dailyQueue(state,IMAGE_DECKS,imageProgress);
 if(plan.next&&dailyShowing)plan.next=dailyShowing;
 const {daily,target,count,remaining,next,targets,completed,capacity,due,fresh}=plan;
 const controls=el('section');controls.className='daily-controls';
 if(daily.stickerDays?.includes(daily.day)){
  const reward=button('🐴 Today’s pony unlocked',()=>{route='stickers';draw();});
  reward.className='pony-reward';controls.append(reward);
 }
 function adjust(offset){
  return transaction(s=>{
   const progress=dailyProgress(s);
   const minutes=Math.min(MAX_MINUTES,Math.max(1,progress.minutes+offset));
   if(minutes===progress.minutes)return null;
   if(daily.turns.length>=cardsForMinutes(minutes)){showing=false;imageShowing=false;dailyShowing=null;editPin=null;}
   return {...s,dailyStudy:awardDailySticker({...progress,minutes})};
  },'Daily time updated.');
 }
 const minus=button('−',()=>adjust(-1)), plus=button('+',()=>adjust(1));
 minus.setAttribute('aria-label','Decrease daily minutes');
 plus.setAttribute('aria-label','Increase daily minutes');
 minus.disabled=daily.minutes===1;plus.disabled=daily.minutes===MAX_MINUTES;
 controls.append(group(minus,el('strong',daily.minutes+' min / day'),plus));
 controls.append(el('p',daily.turns.length+' / '+target+' done · '+Math.min(count,remaining)+' available in this session'));
 const allocation=el('details');allocation.className='daily-allocation';
 allocation.open=allocationOpen;
 allocation.addEventListener('toggle',()=>{if(allocation.isConnected)allocationOpen=allocation.open;});
 allocation.append(el('summary',(daily.targetMode==='manual'?'Custom':'Automatic')+' deck balance · '+Object.values(targets).reduce((sum,n)=>sum+n,0)+' / '+target+' planned'));
 allocation.append(el('p','Automatic balance aims for 60% new cards and 40% due reviews. Extra places are shared according to availability. Increase a deck to study upcoming reviews if needed.'));
 if(daily.targetMode==='manual')allocation.append(button('Reset to automatic',()=>transaction(s=>{
  const {targets:oldTargets,targetMode,...progress}=dailyProgress(s);
  return {...s,dailyStudy:progress};
 },'Automatic deck balance restored.')));
 const list=el('div');list.className='daily-allocation-list';
 for(const [key,value] of Object.entries(targets)){
  const builtin=IMAGE_DECKS.find(deck=>deck.field===key),name=builtin?.label??key.replace(/^text:/,'').replaceAll('::',' / ');
  const row=el('div');row.className='daily-allocation-row';
  const labelNode=el('span',name);labelNode.className='daily-allocation-name';
  labelNode.append(el('small',(due[key]??0)+' due · '+(fresh[key]??0)+' unseen'));
  const minusDeck=button('−',()=>transaction(s=>adjustMixTarget(s,IMAGE_DECKS,imageProgress,key,-1),'Daily deck balance updated.'));
  const countNode=el('strong',(completed[key]??0)+' / '+value);countNode.className='daily-allocation-count';
  const plusDeck=button('+',()=>transaction(s=>adjustMixTarget(s,IMAGE_DECKS,imageProgress,key,1),'Daily deck balance updated.'));
  minusDeck.setAttribute('aria-label','Decrease '+name+' daily cards');plusDeck.setAttribute('aria-label','Increase '+name+' daily cards');
  minusDeck.disabled=value<=(completed[key]??0)||!Object.keys(targets).some(other=>other!==key&&targets[other]<capacity[other]);
  plusDeck.disabled=value>=capacity[key]||(Object.values(targets).reduce((sum,n)=>sum+n,0)>=target&&!Object.keys(targets).some(other=>other!==key&&targets[other]>(completed[other]??0)));
  row.append(labelNode,minusDeck,countNode,plusDeck);list.append(row);
 }
 allocation.append(list);controls.append(allocation);
 if(next)controls.append(el('p',(next.deck?.label??next.card.deck)+(next.early?' · Upcoming review brought forward':'')));
 else controls.append(el('p',remaining?'No cards available right now.':'Daily session complete.'));
 const turn=daily.turns.at(-1);
 if(turn){
  const deck=IMAGE_DECKS.find(d=>d.field===turn.key);
  const progress=deck?imageProgress(state,deck):null;
  const last=state.reviews.at(-1);
  const canUndo=deck
   ?progress.undo?.id===turn.id&&progress.entries[turn.id]?.schedule.last_review===turn.at
   :last?.cardId===turn.id&&last.at===turn.at;
  if(canUndo)controls.append(button('Undo last daily review',()=>{
   showing=false;imageShowing=false;dailyShowing=null;editPin=null;
   return transaction(s=>undoDailyCount(deck?undoImageCard(s,deck):undoReview(s)),'Last review undone.');
  }));
 }
 return {...plan,controls};
}
function cardEditKey(deck,card){return (deck?.field??'text')+':'+card.id;}
function cardEdit(deck,card){return state.cardEdits?.[cardEditKey(deck,card)]??{};}
function answerNotes(deck,card){
 const {definition,examples}=cardEdit(deck,card);
 const notes=el('div');notes.className='image-edit-notes';
 const summary=definition??card.definition;
 if(summary)notes.append(el('p',summary));
 const list=(examples??card.examples??[]).filter(Boolean);
 if(list.length){
  const ol=el('ol');
  for(const example of list)ol.append(el('li',example));
  notes.append(ol);
 }
 return notes;
}

function editStudyCard(deck,card,mixed){
 pronunciation.stop();
 const original=cardEdit(deck,card);
 const dialog=el('dialog');dialog.className='card-preview study-editor';
 dialog.setAttribute('aria-label','Edit card');
 const form=el('form'), fields={}, files={};
 const title=el('h2','Edit card');
 function field(key,name,value,tag='textarea',required=false){
  const input=el(tag);input.setAttribute('aria-label',name);
  input.value=value??'';input.required=required;fields[key]=input;
  form.append(label(name,input));
 }
 if(deck){
  field('title',isBiology(deck)?'Term':'Answer',original.title??card.term??card.name,'input',true);
  field('definition','Explanation',original.definition??card.definition);
  const examples=original.examples??card.examples??[];
  field('example1','Example 1',examples[0]);
  field('example2','Example 2',examples[1]);
 }else{
  field('front','Front text',plain(card.front),'textarea',true);
  field('back','Back text',rich(card.back).innerHTML.replace(/<\/(?:div|p|h[1-3]|li|small|ol|ul)>|<br\s*\/?>/gi,'$&\n').split('\n').map(plain).filter(Boolean).join('\n'),'textarea',true);
 }
 for(const [side,name] of [['frontImage','Front image'],['backImage','Back image']]){
  const input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';
  const reset=el('input');reset.type='checkbox';
  files[side]={input,reset};
  form.append(label(name,input));
  if(original[side])form.append(label('Restore original '+name.toLowerCase(),reset));
 }
 const error=el('p');error.setAttribute('role','status');
 const saveButton=el('button','Save changes');saveButton.type='submit';saveButton.className='primary';
 form.append(error,group(saveButton,button('Cancel',()=>dialog.close())));
 dialog.append(title,form);
 document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.onsubmit=async event=>{
  event.preventDefault();
  if(saveButton.disabled)return;
  saveButton.disabled=true;error.textContent='';
  const values=Object.fromEntries(Object.entries(fields).map(([name,input])=>[name,input.value.trim()]));
  if((deck&&!values.title)||(!deck&&(!values.front||!values.back))){
   error.textContent='Fill in the required text fields.';saveButton.disabled=false;return;
  }
  const edit={...original};
  try{
   for(const [side,{input,reset}] of Object.entries(files)){
    if(input.files[0])edit[side]=await prepareCardImage(input.files[0]);
    else if(reset.checked)delete edit[side];
   }
  }catch(e){error.textContent=e.message;saveButton.disabled=false;return;}
  if(!dialog.open)return;
  if(deck){
   edit.title=values.title;edit.definition=values.definition;edit.examples=[values.example1,values.example2];
  }
  const key=cardEditKey(deck,card);
  const frontChanged=!deck&&values.front!==fields.front.defaultValue;
  const backChanged=!deck&&values.back!==fields.back.defaultValue;
  const saved=await transaction(s=>{
   const cardEdits={...s.cardEdits};
   if(Object.keys(edit).length)cardEdits[key]=edit;else delete cardEdits[key];
   if(deck)return {...s,cardEdits};
   const cards=s.cards.map(c=>c.id===card.id?{
    ...c,front:frontChanged?textHTML(values.front):c.front,back:backChanged?textHTML(values.back):c.back,
   }:c);
   return {...s,cards,cardEdits};
  },null,{quiet:true});
  if(saved){
   dialog.close();
   const current=deck?card:state.cards.find(c=>c.id===card.id);
   editPin={deck,card:current};
   if(mixed)dailyShowing={...mixed,card:current};
   announce('Card changes saved.');draw();
  }else{error.textContent='Changes couldn’t be saved. Try again.';saveButton.disabled=false;}
 };
 for(const input of Object.values(fields))input.defaultValue=input.value;
 dialog.showModal();
}
function undoImageCard(s,deck){
 const progress=imageProgress(s,deck);
 const id=progress.undo?.id;
 if(!id)return s;
 const at=progress.entries[id]?.schedule.last_review;
 return uncountOtherCard({...s,[deck.field]:undoCountryReview(progress)},cardEditKey(deck,{id}),at);
}
function laterButton(deck,card){
 const control=button('Save for later',()=>{
  pronunciation.stop();
  const dialog=el('dialog');
  dialog.className='card-preview';
  dialog.setAttribute('aria-label','Save for later');
  dialog.append(el('h2','How difficult is this card?'));
  for(const {label:option,target} of LATER_OPTIONS){
   const choose=button(option+' · '+target+' other cards',async()=>{
    choose.disabled=true;
    const saved=await transaction(s=>{
     showing=false;imageShowing=false;dailyShowing=null;editPin=null;
     return setLater(s,cardEditKey(deck,card),true,target);
    },'Saved for later. It comes back after '+target+' different cards.');
    if(saved)dialog.close();else choose.disabled=false;
   });
   dialog.append(group(choose));
  }
  dialog.append(button('Cancel',()=>dialog.close()));
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
 });
 control.className='save-for-later';
 return control;
}
function drawLaterCards(){
 const deferred=[];
 const add=(deck,card,title)=>{
  const key=cardEditKey(deck,card);
  if(savedForLater(state,key))deferred.push({key,title,left:laterRemaining(state,key)});
 };
 if(!state.laterCards||!Object.keys(state.laterCards).some(key=>savedForLater(state,key)))return;
 for(const card of state.cards)if(savedForLater(state,cardEditKey(null,card)))add(null,card,plain(card.front));
 for(const deck of IMAGE_DECKS)for(const card of visibleDeckCards(state,deck))add(deck,card,cardEdit(deck,card).title??card.name??card.term);
 if(!deferred.length)return;
 const details=el('details');
 details.append(el('summary','Saved for later ('+deferred.length+')'));
 for(const {key,title,left} of deferred){
  details.append(el('p',title+' · '+left+' more cards'),button('Bring back now',()=>transaction(s=>setLater(s,key,false),'Card returned to study.')));
 }
 view.append(details);
}
function draw(){
 pronunciationFront=null;
 renderView();
 pronunciation.show(pronunciationFront);
 if(route!=='study')return;
 const card=view.querySelector(':scope > :is(.study-card,.country-card,.biology-card)');
 if(card)while(view.firstElementChild!==card)view.append(view.firstElementChild);
}
const ponyNames=['Peach','Bluebell','Mint','Lavender','Honey','Rose','Mocha','Cloud','Clover','Sunbeam','Berry','Sapphire'];
const ponyCoats=['#ffd5b8','#c7e7ff','#c8f0d5','#dfcef6','#ffe6a3','#f9c4db','#d9bfa5','#f2f3f6','#d4e8a8','#ffcf9d','#f2b9cf','#b8d1f9'];
const ponyManes=['#d66a7f','#5379be','#248b85','#7653a9','#b87937','#b64276','#684b42','#6b88a2','#698a41','#da8b43','#8c4f95','#4d64b0'];
function ponySticker(index,locked){
 const coat=locked?'#b6bec7':ponyCoats[index%ponyCoats.length];
 const mane=locked?'#919da9':ponyManes[(index+Math.floor(index/12))%ponyManes.length];
 const palette=locked?'#cbd2d9':ponyCoats[(index+4)%ponyCoats.length];
 const accent=locked?'#e1e4e8':(['#ffd260','#e7a8df','#9edfc5','#f7b7a2'][Math.floor(index/12)%4]);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect x="10" y="10" width="140" height="140" rx="28" fill="'+palette+'" opacity=".42"/><circle cx="80" cy="80" r="58" fill="#fff" opacity=".72"/><g stroke="#fff" stroke-width="5" stroke-linejoin="round"><path d="M112 91 Q146 73 143 104 Q134 124 111 117Z" fill="'+mane+'"/><path d="M45 94 Q62 70 107 81 Q126 90 114 115 L112 135 H98 L94 116 H69 L64 135 H50 L52 115 Q37 110 45 94Z" fill="'+coat+'"/><path d="M65 88 Q43 87 38 66 Q37 46 51 37 L48 20 Q65 17 74 37 Q87 32 97 45 L109 64 Q116 80 99 87Z" fill="'+coat+'"/><path d="M45 40 Q52 25 72 32 Q95 23 102 48 Q90 57 77 49 Q70 68 53 74 Q38 65 45 40Z" fill="'+mane+'"/></g><ellipse cx="88" cy="62" rx="5.5" ry="8" fill="#253347"/><circle cx="90" cy="59" r="2" fill="#fff"/><circle cx="98" cy="76" r="4" fill="#d67f89"/><path d="M96 83 Q102 85 107 80" fill="none" stroke="#81555c" stroke-width="1.7" stroke-linecap="round"/><path d="M91 92 L94 98 L101 99 L96 104 L97 111 L91 108 L85 111 L86 104 L81 99 L88 98Z" fill="'+accent+'" stroke="#fff" stroke-width="1.5"/><path d="M25 22 L28 30 L36 33 L28 36 L25 44 L22 36 L14 33 L22 30Z M135 34 L138 40 L144 43 L138 46 L135 52 L132 46 L126 43 L132 40Z" fill="'+accent+'"/></svg>';
 const image=el('img');image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);image.alt=locked?'Locked pony sticker':'Pony sticker';return image;
}
function drawPonyStickers(){
 heading('Pony stickers');
 const daily=dailyProgress(state),days=daily.stickerDays??[],today=days.includes(daily.day),target=cardsForMinutes(daily.minutes);
 const intro=el('article');intro.className='pony-intro';
 intro.append(el('h2',days.length+' stickers collected'),el('p',today?'You earned today’s pony! Come back tomorrow for the next one.':'Complete your Daily Mix target to unlock a pony sticker. One new pony each day.'),el('small',daily.turns.length+' / '+target+' reviews today'),button('Go to Daily Mix',()=>{route='study';selected=DAILY;showing=false;imageShowing=false;dailyShowing=null;draw();},true));view.append(intro);
 const grid=el('div');grid.className='pony-grid';
 const count=Math.max(12,Math.ceil((days.length+1)/12)*12);
 for(let i=0;i<count;i++){
  const locked=i>=days.length,tile=el('div');tile.className='pony-tile'+(locked?' pony-locked':'');
  tile.append(ponySticker(i,locked),el('strong',locked?'🔒 Locked':ponyNames[i%ponyNames.length]),el('small',locked?'Day '+(i+1):days[i]));
  grid.append(tile);
 }
 view.append(grid);
}

function renderView(){view.replaceChildren();view.classList.remove('world-map-study'); for(const b of document.querySelectorAll('[data-view]')){if(b.dataset.view===route)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}if(!state)return;
 if(route==='study'){
  if(selected!==DAILY)drawLaterCards();
  if(IMAGE_DECKS.includes(selected)){view.append(studyDeckPicker());drawImageDeck(selected);if(selected===COURSE_DECK)view.append(drawCourseChecklist());return;}
  if(selected!==DAILY){heading('Study');view.append(studyDeckPicker());}
  const daily=selected===DAILY?drawDailyControls():null;
  if(daily&&!daily.next){view.append(daily.controls);heading('Study');view.append(studyDeckPicker());return;}
  if(daily?.next.deck){drawImageDeck(daily.next.deck,daily.next);view.append(daily.controls);heading('Study');view.append(studyDeckPicker());return;}
  const due=daily?[]:dueCards(state,new Date(),selected||null), c=daily?daily.next.card:editPin?.card??due[0];
  if(!daily)view.append(el('p',due.length+' due'));
  if(!c){view.append(el('p','No cards due in this deck.'));}else{
   const a=displayedCardSide(c,showing,el('article'));a.className='study-card';a.append(...cardPictures(null,c,showing));if(!showing)pronunciationControls(a,null,c);view.append(a);
   if(!showing){const reveal=group(button('Show answer',()=>{showing=true;dailyShowing=daily?.next??null;draw();},true));reveal.classList.add('study-primary');view.append(reveal);}
   else{const options=choices(c);const ratings=group(...GRADES.map((grade,i)=>{
    const b=button(['Again','Hard','Good','Easy'][i],()=>transaction(s=>{
     const now=new Date(), next=applyReview(s,c.id,grade,now);
     return daily?recordDaily(next,daily.next,now):next;
    },'Review saved.'));const due=new Date(options[grade].card.due),mins=Math.max(1,Math.round((+due-Date.now())/60000));b.className='rating';b.append(el('small',mins<60?mins+' min':mins<1440?Math.round(mins/60)+' hr':Math.round(mins/1440)+' d'));b.addEventListener('click',()=>{showing=false;dailyShowing=null;editPin=null;},{capture:true});return b;
   }));ratings.classList.add('study-ratings');view.append(ratings);view.append(group(button('Bury until tomorrow',()=>{const tomorrow=new Date();tomorrow.setHours(24,0,0,0);showing=false;dailyShowing=null;editPin=null;return transaction(s=>({...s,cards:s.cards.map(x=>x.id===c.id?{...x,buriedUntil:tomorrow.toISOString()}:x)}),'Buried until tomorrow.');}),button('Suspend',()=>{showing=false;dailyShowing=null;editPin=null;return transaction(s=>({...s,cards:s.cards.map(x=>x.id===c.id?{...x,suspended:true}:x)}),'Card suspended.');})));
   }
   view.append(group(button('Edit card',()=>editStudyCard(null,c,daily?.next)),laterButton(null,c)));
  }
  if(!daily&&state.reviews.length)view.append(button('Undo last review',()=>{showing=false;return transaction(undoReview,'Last review undone.');}));
  const today=new Date().toDateString();if(!daily)view.append(el('p',state.reviews.filter(r=>new Date(r.at).toDateString()===today).length+' reviews today'));
  if(daily){view.append(daily.controls);heading('Study');view.append(studyDeckPicker());}
 }else if(route==='stickers'){drawPonyStickers();
 }else if(route==='cards'){
  heading('Cards');
  view.append(drawStudyOverview());
  drawCardBrowser();
  const tools=el('details');tools.className='card-tools';
  tools.open=Boolean(editing);tools.append(el('summary','Manage cards and decks'));view.append(tools);
  const form=el('form'), deck=menu(state.decks,editing?.deck??state.decks[0],()=>{}), front=el('textarea'), back=el('textarea'), tags=el('input');front.required=back.required=true;front.value=editing?plain(editing.front):'';back.value=editing?plain(editing.back):'';tags.value=editing?.tags?.join(' ')??'';form.className='panel';
  const submit=el('button',editing?'Save changes':'Add card');submit.className='primary';
  form.append(el('h2',editing?'Edit card':'New card'),label('Deck',deck),label('Front',front),label('Back',back),label('Tags (optional, separated by spaces)',tags),group(submit,...(editing?[button('Cancel',()=>{editing=null;draw();})]:[])));
  form.onsubmit=(ev)=>{ev.preventDefault();const old=editing; const f=front.value.trim(), b=back.value.trim();if(!f||!b)return announce('Enter both sides.');const card={...old,id:old?.id??crypto.randomUUID(),type:'basic',schedule:old?.schedule??null,front:f===plain(old?.front??'')?old.front:textHTML(f),back:b===plain(old?.back??'')?old.back:textHTML(b),deck:deck.value,tags:[...new Set(tags.value.trim().split(/\s+/).filter(Boolean))]};editing=null;return transaction(s=>({...s,cards:old?s.cards.map(c=>c.id===old.id?card:c):[...s.cards,card]}),'Card saved.',{queue:!old});};
  tools.append(form);const deckForm=el('form'), name=el('input');name.required=true;deckForm.append(label('New deck (use :: for a subdeck)',name),group(el('button','Create deck')));deckForm.onsubmit=ev=>{ev.preventDefault();const n=name.value.split('::').map(x=>x.trim()).join('::');if(!n||n.split('::').some(x=>!x))return announce('Enter a name for every deck level.');if(state.decks.includes(n))return announce('That deck already exists.');return transaction(s=>({...s,decks:[...s.decks,n]}),'Deck created.');};tools.append(deckForm);
 }else{heading('Import / export');view.append(el('p','Cards from the public GitHub deck are added automatically when you open Recall Grove online.'),button('Check for new GitHub cards',()=>refreshRepo(true)));const i=el('input');i.type='file';i.accept='.csv,.tsv';let summary='';view.append(el('p','Import basic cards with Front and Back columns. Original Recall Grove CSV exports are supported for basic text cards.'),label('CSV or TSV',i),button('Import cards',async()=>{if(!i.files[0])return announce('Choose a CSV or TSV file.');return transaction(async s=>{const r=importText(s,await i.files[0].text(),clean);summary=r.added+' added, '+r.skipped+' skipped.';return r.state;},()=>summary,{queue:true});},true));
 const j=el('input');j.type='file';j.accept='.json';view.append(el('h2','Backups'),el('p','Full JSON backups preserve schedules and reviews for this rebuild. Restore replaces the current collection.'),group(button('Download full backup',()=>download('recall-grove-backup.json',backup(state),'application/json')),button('Download cards CSV',()=>download('recall-grove-cards.csv',exportCSV(state),'text/csv'))),label('Restore a backup from this rebuild',j),button('Restore backup',async()=>{if(!j.files[0])return announce('Choose a backup file.');return transaction(async()=>{const s=parseBackup(await j.files[0].text(),clean);return confirm('Replace the current local collection with this backup?')?s:null;},'Backup restored.');}));
 const panel=el('section');panel.className='panel';const endpoint=el('input'),key=el('input');endpoint.type='url';endpoint.autocomplete='off';endpoint.placeholder='https://your-sync-worker.example';endpoint.value=state.publicSync?.endpoint??'';key.type='password';key.autocomplete='off';panel.append(el('h2','Public GitHub sync'),el('p','When enabled, new cards and CSV imports are published to your public repo. Reviews and backup files are excluded. Cards wait on this device when offline. Enter your sync key after reopening the app to resume publishing.'),label('Sync service URL',endpoint),label('Sync key (this session only)',key),group(button('Enable or unlock sync',async()=>{
  try{const u=new URL(endpoint.value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error();if(!key.value) return announce('Enter the sync key.');
  const prev=state.publicSync;if(prev?.pending?.length&&prev.endpoint!==u.href)return announce('Sync the queued cards or disable sync before changing its destination.');
  const same=prev?.endpoint===u.href;if(!same&&!confirm('Publish future new cards to your public GitHub repo?'))return;
  const nextKey=key.value;key.value='';
  if(await transaction(s=>({...s,publicSync:{endpoint:u.href,pending:prev?.pending??[]}}),'Public GitHub sync enabled.')){syncKey=nextKey;scheduleSync();}
  }catch{announce('Enter a valid HTTPS sync service URL.');}
 }),button('Disable sync',()=>{if(state.publicSync&&confirm('Disable sync and clear its pending queue? Cards already published stay on GitHub.')){syncKey='';transaction(s=>{const {publicSync,...rest}=s;return rest;},'Public GitHub sync disabled.');}})),el('p',(state.publicSync?.pending?.length??0)+' cards waiting to sync'));view.append(panel);
 }}
function download(name,value,type){const url=URL.createObjectURL(new Blob([value],{type}));const a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{route=b.dataset.view;if(route==='study')selected=DAILY;showing=false;imageShowing=false;dailyShowing=null;editPin=null;editing=null;draw();};
try{state=await load()??blank();draw();refreshRepo();}catch(e){announce('Local storage could not be opened: '+e.message);}
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register(new URL('./sw.js',location.href)).catch(()=>announce('Offline setup failed. Keep a backup.'));
