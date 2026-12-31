const IMAGE_LIMIT=2_000_000;
export function validCardImage(value){
 return typeof value==='string'&&value.length<=IMAGE_LIMIT&&/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function readCardEdits(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).flatMap(([key,value])=>{
  if(!/^(text|geographyPhotos|brainAnatomy|biologySociety|biologyFoundation):.+$/.test(key)||!value||typeof value!=='object')return [];
  const edit={};
  for(const field of ['title','definition'])if(typeof value[field]==='string')edit[field]=value[field];
  if(Array.isArray(value.examples)&&value.examples.length===2&&value.examples.every(x=>typeof x==='string'))edit.examples=value.examples;
  for(const field of ['frontImage','backImage'])if(validCardImage(value[field]))edit[field]=value[field];
  return Object.keys(edit).length?[[key,edit]]:[];
 }));
}

export async function prepareCardImage(file){
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>20_000_000)throw Error('Choose a PNG, JPEG, or WebP image under 20 MB.');
 const url=URL.createObjectURL(file);
 const image=new Image();
 try{
  image.src=url;
  try{await image.decode();}catch{throw Error('This image could not be opened.');}
  const scale=Math.min(1,1536/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=canvas.getContext('2d',{alpha:false});
  context.fillStyle='#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const data=canvas.toDataURL('image/jpeg',0.94);
  if(!validCardImage(data))throw Error('The converted image is too large. Try a smaller file.');
  return data;
 }finally{URL.revokeObjectURL(url);}
}
