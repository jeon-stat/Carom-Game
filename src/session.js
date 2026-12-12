import {resolveShot} from './matchRules.js';
export const defaultSettings=Object.freeze({look:.00154,walk:1.15,aimWalk:.345,cueYaw:.2,cueAngle:12,tip:.35,stroke:.0018,quality:'high',volume:1});
export function cleanSettings(value={}){
 const result={...defaultSettings};for(const key of Object.keys(result)){
  if(key==='quality'){if(['low','medium','high'].includes(value[key]))result[key]=value[key];}
  else if(Number.isFinite(value[key])&&value[key]>=0&&(key==='volume'?value[key]<=1:value[key]>0))result[key]=Math.min(value[key],defaultSettings[key]*5);
 }return result;
}
export function players(names=['흰 공','노란 공']){return names.map((name,i)=>({id:i,name:String(name).trim().slice(0,24)||['흰 공','노란 공'][i],cueBall:i?'yellow':'white',color:i?'#e7b72d':'#ffffff'}));}
export function finishSessionShot(mode, match, events) {
  const next = resolveShot(match, events);
  if (mode !== "practice") return next;
  return { ...next, turn: match.turn, winner: null,
    scores: next.last.cueFoul ? match.scores : next.scores,
    streak: next.last.outcome === "score" ? match.streak + 1 : 0 };
}
