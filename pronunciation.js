// On-device pronunciation. No network speech provider, audio uploads or API key.
const PREF='recall-grove:auto-pronunciation';
const eligibleTextDeck=name=>name==='English Vocabulary'||name?.startsWith('English Vocabulary::');
const eligibleImageField=field=>field==='biologySociety'||field==='biologyFoundation';
export function eligibleForPronunciation(deck,card){
 if(card?.pronunciation===false)return false;
 if(card?.tags?.includes("rg_vocab_approved_jan")&&!card.tags.includes("pronounce"))return false;
 return deck ? eligibleImageField(deck.field) : eligibleTextDeck(card?.deck);
}
export function safeTerm(value){
 const original=String(value??'').trim();
 const text=original.replace(/\s+/g,' ');
 // Do not read a question, full exercise, answer, or a sentence as a fallback.
 if(!text||text.length>150||/[?\r\n]/.test(original)||text.split(' ').length>16||/^(?:what|why|when|where|which|who|how|explain|describe|define|compare|can|is|are|does|do)\s/i.test(text))return '';
 return text;
}
export function textCardTerm(frontNode){
 const direct=frontNode.querySelector('[title="RG Vocabulary Term"]');
 if(direct)return safeTerm(direct.textContent);
 // Custom cards without the established label may be simple term-only fronts.
 // If there is explanatory/question text in the card, do not guess its term.
 const heading=frontNode.querySelector('h1,h2,h3');
 if(heading)return safeTerm(heading.textContent);
 return safeTerm(frontNode.textContent);
}
export function spokenTerm(raw){
 return safeTerm(raw)
  .replace(/\bvs\.?\s*/gi,' versus ')
  .replace(/\bmTORC([12])\b/gi,'M TOR complex $1')
  .replace(/\bmTOR\b/gi,'M TOR')
  .replace(/\bPGC-1α/gi,'P G C one alpha')
  .replace(/\bAMPK\b/g,'A M P K')
  .replace(/\b([mtr])RNA\b/g,(_,prefix)=>prefix.toUpperCase()+' R N A')
  .replace(/\bNAD⁺|\bNAD\+/g,'N A D plus')
  .replace(/\b(?:DNA|RNA|ATP|ADP|AMP|NADH|NADPH|FADH₂|FADH2|GTP|GDP|UTP|CTP|AMP|SEM|TEM|PCR|CRISPR|AIDS|HIV|GMO|SNP|SNPs)\b/g,word=>word==='CRISPR'?'crisper':word==='AIDS'?'aids':word.replace(/([A-Z])/g,'$1 ').trim())
  .replace(/\bpH\b/g,'P H')
  .replace(/\bCO₂(?![\w])/g,'C O two')
  .replace(/\bH₂O\b/g,'H two O')
  .replace(/\bO₂(?![\w])/g,'O two')
  .replace(/α/g,' alpha').replace(/β/g,' beta').replace(/γ/g,' gamma')
  .replace(/\s+/g,' ').trim();
}
export function chooseEnglishVoice(voices){
 const local=(voices??[]).filter(v=>v.localService===true&&/^en(?:[-_]|$)/i.test(v.lang??''));
 function rank(v){
  const name=v.name??'', lang=v.lang??'';
  // Prefer downloaded high-quality natural voices over the basic default.
  return (/premium|enhanced|natural|neural|siri/i.test(name)?100:0)
   + (/^en[-_](US|GB)$/i.test(lang)?15:0)
   + (v.default?2:0);
 }
 return local.sort((a,b)=>rank(b)-rank(a))[0]??null;
}
export function createPronunciationController({synth,Utterance,storage,onStatus=()=>{}}){
 let auto=false, armed=false, current=null, utterance=null;
 try{auto=storage?.getItem(PREF)==='1';}catch{}
 const supported=Boolean(synth&&typeof synth.getVoices==='function'&&typeof synth.speak==='function'&&typeof Utterance==='function');
 const stop=()=>{
  if(!utterance)return;
  utterance=null;
  try{synth.cancel();}catch{}
 };
 function speak(front){
  if(!supported){onStatus('Pronunciation is unavailable in this browser.');return false;}
  const word=spokenTerm(front?.term);
  if(!word)return false;
  // Never fall back to a remote synthesis service.
  const voice=chooseEnglishVoice(synth.getVoices());
  if(!voice){onStatus('No installed English voice is available. Choose or download an English voice in your device settings, then try again.');return false;}
  stop();
  const u=new Utterance(word);utterance=u;u.lang=voice.lang;u.voice=voice;u.rate=.91;u.pitch=1;
  u.onend=()=>{if(utterance===u)utterance=null;};
  u.onerror=event=>{
   if(utterance!==u)return;
   utterance=null;
   if(!['interrupted','canceled'].includes(event.error))onStatus('Pronunciation could not play. Tap the speaker to try again.');
  };
  try{synth.speak(u);return true;}catch{utterance=null;onStatus('Pronunciation could not play. Tap the speaker to try again.');return false;}
 }
 function show(front){
  if(current?.key===front?.key&&current?.term===front?.term)return;
  stop();current=front;
  if(auto&&armed&&current)speak(current);
 }
 function manual(){armed=true;return speak(current);}
 function toggle(){
  armed=true;auto=!auto;
  try{storage?.setItem(PREF,auto?'1':'0');}catch{}
  if(auto&&current)speak(current);else stop();
  return auto;
 }
 return {supported,show,manual,toggle,stop,arm:()=>{armed=true;},get auto(){return auto;},get armed(){return armed;}};
}
