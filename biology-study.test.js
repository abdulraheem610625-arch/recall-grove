import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readdir,readFile} from 'node:fs/promises';
import {BIOLOGY_CARDS} from './biology-data.js';
import {blank,backup,parseBackup,choices,GRADES} from './core.js';
import {emptyGeography,nextCountry,saveCountryReview,undoCountryReview} from './country-study.js';

test('all 53 Biology & Society terms have distinct stable IDs, two examples, and answer illustrations',async()=>{
 const ids='amygdala hippocampus homozygous heterozygous diploid haploid monohybrid-cross dihybrid-cross prokaryotic-cells eukaryotic-cells transcription ribosomes amino-acid gregor-mendel zygosity anthropology estrus egalitarian dimorphism internal-fertilization clitoris vulva ovary ovulation ovum estrogen uterus infanticide copulation paternity lactating promiscuous fecundity-vs-fertility pathogen agrarian exogamy contraception epidemic pandemic demographics paganism anarchy kinship polyandry nuptiality matrilineal matriarchal matrilocality patrilocality coverture descent-in-kinship environmental-footprint epilepsy'.split(' ');
 assert.deepEqual(BIOLOGY_CARDS.slice(0,53).map(c=>c.id),ids);
 assert.equal(new Set(BIOLOGY_CARDS.map(c=>c.term)).size,BIOLOGY_CARDS.length);
 assert.deepEqual(BIOLOGY_CARDS.filter(c=>c.anatomy).map(c=>c.id),['amygdala','hippocampus']);
 const folder=new URL('./public/biology-society/',import.meta.url);
 assert.deepEqual((await readdir(folder)).sort(),BIOLOGY_CARDS.map(c=>c.id+'.svg').sort());
 for(const card of BIOLOGY_CARDS){
  assert.ok(card.definition.length>60&&card.alt);
  assert.equal(card.examples.length,2);
  assert.equal(new Set(card.examples.filter(Boolean)).size,2);
  assert.match(await readFile(new URL(card.id+'.svg',folder),'utf8'),/^<svg .+<\/svg>\n$/);
 }
});

test('Biology & Society keeps independent review schedules, undo and JSON backup compatibility',()=>{
 const cards=BIOLOGY_CARDS.map(card=>({...card,tier:1}));
 const now=new Date('2026-12-18T16:00:00Z'), progress=emptyGeography();
 const first=nextCountry(progress,cards,now);
 assert.equal(first.id,'amygdala');
 const schedule=JSON.parse(JSON.stringify(choices({schedule:null},now)[GRADES[2]].card));
 const biologySociety=saveCountryReview(progress,cards,first,'good',schedule,now);
 assert.equal(nextCountry(biologySociety,cards,now).id,'hippocampus');
 assert.deepEqual(undoCountryReview(biologySociety),progress);
 const oldState={...blank(),brainAnatomy:emptyGeography(),geographyPhotos:emptyGeography()};
 assert.deepEqual(parseBackup(backup(oldState),x=>x),oldState);
 assert.deepEqual(parseBackup(backup({...oldState,biologySociety}),x=>x),{...oldState,biologySociety:{unlocked:1,entries:biologySociety.entries}});
});
