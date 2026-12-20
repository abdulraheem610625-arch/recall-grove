import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,backup,parseBackup,dueCards,applyReview,undoReview,GRADES} from './core.js';
import {setLater,countOtherCard,savedForLater,LATER_TARGET} from './later-study.js';

test('saved cards return after 30 distinct other reviews, including across backups',()=>{
 const now=new Date('2026-12-18T12:00:00Z');
 const card=id=>({id,front:id,back:id,deck:'Default',type:'basic',tags:[],schedule:null});
 let state=setLater({...blank(),cards:[card('advanced'),card('easy')]},'text:advanced',true);
 assert.deepEqual(dueCards(state,now).map(c=>c.id),['easy']);
 for(let i=0;i<40;i++)state=countOtherCard(state,'brainAnatomy:01',now);
 assert.equal(state.laterCards['text:advanced'].length,1);
 for(let i=1;i<LATER_TARGET-1;i++)state=countOtherCard(state,'biologySociety:'+i,now);
 state=parseBackup(backup(state),x=>x);
 assert.equal(savedForLater(state,'text:advanced'),true);
 state=applyReview(state,'easy',GRADES[2],now);
 assert.deepEqual(dueCards(state,now).map(c=>c.id),['advanced']);
 state=undoReview(state);
 assert.equal(savedForLater(state,'text:advanced'),true);
 assert.equal(savedForLater(setLater(state,'text:advanced',false),'text:advanced'),false);
});
