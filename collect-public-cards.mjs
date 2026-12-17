import { readdir,readFile,writeFile } from 'node:fs/promises';
import Papa from 'papaparse';
import {publicCard} from './public-sync.js';
const folder=process.argv[2]??'cards', out=process.argv[3]??'github-cards.csv';
const names=(await readdir(folder)).filter(n=>n.endsWith('.json')).sort();
const rows=[];
for(const name of names){
 const c=publicCard(JSON.parse(await readFile(folder+'/'+name,'utf8')));
 rows.push([c.front,c.back,c.tags.join(' '),c.deck,c.type]);
}
await writeFile(out,'"Front","Back","Tags","Deck","Type"\r\n'+Papa.unparse(rows,{quotes:true,escapeFormulae:true}));
console.log('Exported '+rows.length+' GitHub cards. Import this CSV plus known-vocabulary.csv to recover the full published set.');
