export function studyImage(path,alt,lazy=false) {
 const frame=document.createElement('div');
 frame.className='country-map-frame';
 const img=document.createElement('img');
 img.alt=alt;
 if(lazy)img.loading='lazy';
 img.src=import.meta.env.BASE_URL+path;
 frame.append(img);
 return frame;
}
