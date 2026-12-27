export function studyImage(path,alt,lazy=false) {
 const frame=document.createElement('div');
 frame.className='country-map-frame';
 const img=document.createElement('img');
 img.alt=alt;
 img.decoding='async';
 if(lazy)img.loading='lazy';
 const base=import.meta.env.BASE_URL;
 if(path.startsWith('data:'))img.src=path;
 else if(path.endsWith('.webp')){
  const version=path.startsWith('world-maps/')?'?locators=1':'';
  img.dataset.full=base+path+version;
  img.src=base+'image-previews/'+(lazy?'thumb/':'study/')+path+version;
 }else img.src=base+path;
 frame.append(img);
 return frame;
}

export async function showFullImage(img) {
 const url=img.dataset.full;
 if(!url||img.src===new URL(url,location.href).href)return true;
 const full=new Image();
 full.src=url;
 try{await full.decode();}catch{return false;}
 if(img.isConnected)img.src=url;
 return true;
}
