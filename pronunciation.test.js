import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eligibleForPronunciation,safeTerm,spokenTerm,textCardTerm,chooseEnglishVoice,createPronunciationController} from './pronunciation.js';

const voice=(name,lang='en-US',localService=true,def=false)=>({name,lang,localService,default:def});
function harness(initial='0',voices=[voice('Basic'),voice('Samantha Enhanced')]){
 const actions=[], data=new Map([['recall-grove:auto-pronunciation',initial]]), statuses=[];
 const synth={getVoices:()=>voices,speak:u=>actions.push(['speak',u.text,u.voice.name]),cancel:()=>actions.push(['cancel'])};
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const controller=createPronunciationController({synth,Utterance:class {constructor(text){this.text=text;}},storage,onStatus:m=>statuses.push(m)});
 return {controller,actions,data,statuses};
}
test('scope follows actual card deck, including mix but not unrelated decks',()=>{
 for(const field of ['biologySociety','biologyFoundation'])assert.equal(eligibleForPronunciation({field},{}),true);
 for(const field of ['brainAnatomy','geographyPhotos','unknown'])assert.equal(eligibleForPronunciation({field},{}),false);
 for(const deck of ['English Vocabulary','English Vocabulary::Advanced'])assert.equal(eligibleForPronunciation(null,{deck}),true);
 for(const deck of ['Default','Multiplayer Game Development::Photon Fusion 2','English Vocabulary 2'])assert.equal(eligibleForPronunciation(null,{deck}),false);
});
test('term only: explicit labels preferred, question/sentence prompts rejected, acronyms spoken clearly',()=>{
 assert.equal(safeTerm('Mitosis'),'Mitosis');
 assert.equal(safeTerm('What is Mitosis?'),'');
 assert.equal(safeTerm('Explain DNA replication'),'');
 assert.equal(spokenTerm('DNA vs RNA'),'D N A versus R N A');
 assert.equal(spokenTerm('mTORC1'),'M TOR complex 1');
 assert.equal(spokenTerm('CO₂'),'C O two');
 assert.equal(spokenTerm('mRNA'),'M R N A');
 const marked={querySelector:s=>s.includes('RG Vocabulary Term')?{textContent:'Affluence'}:null,textContent:'ENGLISH VOCABULARY Affluence What does it mean?'};
 assert.equal(textCardTerm(marked),'Affluence');
 const question={querySelector:()=>null,textContent:'What is cell division?'};
 assert.equal(textCardTerm(question),'');
});
test('highest quality local English voice wins; no remote/non-English fallback',()=>{
 assert.equal(chooseEnglishVoice([voice('Default','en-US',true,true),voice('English Natural','en-GB'),voice('Cloud Neural','en-US',false)]).name,'English Natural');
 assert.equal(chooseEnglishVoice([voice('Cloud Neural','en-US',false),voice('Urdu','ur-PK')]),null);
});
test('front-only pronunciation, persisted opt-in, no repeated rereads, cancel on flip',()=>{
 const {controller:c,actions,data}=harness();
 const first={key:'vocab:1',term:'Affluence'};
 c.show(first);assert.deepEqual(actions,[]);
 assert.equal(c.manual(),true);assert.deepEqual(actions,[['speak','Affluence','Samantha Enhanced']]);
 assert.equal(c.toggle(),true);assert.equal(data.get('recall-grove:auto-pronunciation'),'1');
 assert.deepEqual(actions.slice(-2),[['cancel'],['speak','Affluence','Samantha Enhanced']]);
 const before=actions.length;c.show({...first});assert.equal(actions.length,before);
 c.show(null);assert.deepEqual(actions.at(-1),['cancel']);
 c.show({key:'bio:2',term:'Mitosis'});assert.deepEqual(actions.at(-1),['speak','Mitosis','Samantha Enhanced']);
 assert.equal(c.toggle(),false);assert.deepEqual(actions.at(-1),['cancel']);
 c.show({key:'bio:3',term:'Meiosis'});assert.deepEqual(actions.at(-1),['cancel']);
});
test('restored Auto setting waits for a user gesture before reading a new term',()=>{
 const {controller:c,actions}=harness('1');
 c.show({key:'bio:1',term:'Mitosis'});assert.deepEqual(actions,[]);
 c.arm();c.show({key:'bio:2',term:'Meiosis'});assert.deepEqual(actions,[['speak','Meiosis','Samantha Enhanced']]);
});
test('missing local voice, missing API, and restricted preference storage fail safely',()=>{
 const {controller:c,actions,statuses}=harness('0',[voice('Remote','en-US',false)]);
 c.show({key:'bio:1',term:'Mitosis'});assert.equal(c.manual(),false);assert.deepEqual(actions,[]);assert.match(statuses[0],/No installed English voice/);
 const unsupported=createPronunciationController({storage:{getItem(){throw Error();}}});
 assert.equal(unsupported.supported,false);assert.equal(unsupported.manual(),false);assert.doesNotThrow(()=>unsupported.toggle());
});
