import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,backup,parseBackup} from './core.js';
import {validCardImage} from './card-edit.js';

test('card customizations round-trip in local backups and block active image formats',()=>{
 const image='data:image/jpeg;base64,QUJD';
 const key='biologySociety:amygdala';
 const s={...blank(),cardEdits:{
  [key]:{title:'Amygdala',definition:'My explanation',examples:['One','Two'],backImage:image},
  'text:mine':{frontImage:'data:image/svg+xml;base64,QUJD'},
 }};
 assert.equal(validCardImage(image),true);
 assert.deepEqual(parseBackup(backup(s),x=>x).cardEdits,{[key]:s.cardEdits[key]});
 assert.equal(parseBackup(backup(blank()),x=>x).cardEdits,undefined);
});
