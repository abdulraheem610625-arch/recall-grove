export function countryMap(country) {
 const frame=document.createElement('div');
 frame.className='country-map-frame';
 const img=document.createElement('img');
 img.alt='World map with one country highlighted in blue.';
 img.src=import.meta.env.BASE_URL+'world-maps/'+country.id+'.webp';
 frame.append(img);
 return frame;
}
