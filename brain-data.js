export const BRAIN_CARDS = Object.freeze(`01|1|Cerebrum
02|1|Cerebellum
03|1|Brainstem
04|2|Frontal Lobe
05|2|Parietal Lobe
06|2|Temporal Lobe
07|2|Occipital Lobe
08|3|Insula
09|4|Cingulate Gyrus
10|4|Thalamus
11|4|Hypothalamus
12|5|Corpus Callosum
13|5|Hippocampus
14|5|Amygdala
15|5|Midbrain
16|5|Pons
17|5|Medulla Oblongata`.split('\n').map(row=>{
 const [id,stage,name]=row.split('|');
 return Object.freeze({id,stage:Number(stage),name,tier:1});
}));
