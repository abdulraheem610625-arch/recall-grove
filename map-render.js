import {GEOMETRY,TERRITORIES} from './map-geometry.js';
const ns='http://www.w3.org/2000/svg';
const baseline=TERRITORIES+Object.values(GEOMETRY).map(([d])=>d).join('');
function node(name, attrs){const el=document.createElementNS(ns,name); for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;}
const style={'fill-rule':'evenodd','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'};
export function countryMap(id){
 const map=node('svg',{viewBox:'0 0 1000 520',width:'100%',role:'img','aria-label':'World map with one country highlighted in blue.',class:'country-map'});
 const [d,marker]=GEOMETRY[id]??[];
 map.append(node('rect',{width:1000,height:520,fill:'#fff'}),node('path',{d:baseline,fill:'#eeeeee',stroke:'#222b28','stroke-width':.5,...style}));
 if(d)map.append(node('path',{d,fill:'#087dec',stroke:'#172b37','stroke-width':.65,...style}));
 if(marker)map.append(node('circle',{cx:marker[0],cy:marker[1],r:9,fill:'#087dec','fill-opacity':.18,stroke:'#087dec','stroke-width':1.35,'vector-effect':'non-scaling-stroke'}));
 return map;
}
