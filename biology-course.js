import {COURSE_LESSONS,COURSE_CARDS} from './biology-course-data.js';
const validLessons=new Set(COURSE_LESSONS.map(lesson=>lesson.videoId));
export const COURSE_FIELD='biologyFoundation';
export const COURSE_WATCHED='biologyFoundationWatched';
export function restoreCourseWatched(raw){
 return Array.isArray(raw)?[...new Set(raw.filter(id=>validLessons.has(id)))]:[];
}
export function courseCardEligible(state,card){
 return (state[COURSE_WATCHED]??[]).includes(card.videoId);
}
export function setCourseWatched(state,videoId,watched){
 if(!validLessons.has(videoId))throw Error('Unknown course lesson.');
 const ids=new Set(restoreCourseWatched(state[COURSE_WATCHED]));
 if(watched)ids.add(videoId);else ids.delete(videoId);
 return {...state,[COURSE_WATCHED]:COURSE_LESSONS.filter(l=>ids.has(l.videoId)).map(l=>l.videoId)};
}
export const COURSE_DECK={label:'Biology Foundation Course',field:COURSE_FIELD,cards:COURSE_CARDS,eligible:courseCardEligible};
export const visibleDeckCards=(state,deck)=>deck.eligible?deck.cards.filter(c=>deck.eligible(state,c)):deck.cards;
export const courseCardCount=videoId=>COURSE_CARDS.filter(c=>c.videoId===videoId).length;
