import {COUNTRIES} from './map-data.js';

// Keep the owner's rank order even though the files came alphabetically.
const images=Object.freeze({
 PAK:new URL('./pilot-PAK.webp',import.meta.url).href,
 USA:new URL('./pilot-USA.webp',import.meta.url).href,
 AUS:new URL('./pilot-AUS.webp',import.meta.url).href,
 JPN:new URL('./pilot-JPN.webp',import.meta.url).href,
 FRA:new URL('./pilot-FRA.webp',import.meta.url).href,
 NZL:new URL('./pilot-NZL.webp',import.meta.url).href,
 ZAF:new URL('./pilot-ZAF.webp',import.meta.url).href,
 EGY:new URL('./pilot-EGY.webp',import.meta.url).href,
 BRA:new URL('./pilot-BRA.webp',import.meta.url).href,
 MDV:new URL('./pilot-MDV.webp',import.meta.url).href,
});
export const TRIAL_COUNTRIES=Object.freeze(COUNTRIES.filter(c=>Object.hasOwn(images,c.id)).map(c=>Object.freeze({...c,tier:1,image:images[c.id]})));
export function trialCountryMap(country){
 const img=document.createElement('img');
 img.alt='World map with one country highlighted in blue.';
 img.width=4096;img.height=2094;
 img.src=country.image;
 return img;
}
