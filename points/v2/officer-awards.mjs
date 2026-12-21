// The existing owner feed stays authoritative. Only approved public award fields are consumed here.
import {validateOwnerFeed,combineOwnerFeed} from './owner-feed.mjs';
const url='https://dcap-officers.hal-intania92.workers.dev/public/awards.json';
const cacheKey='dcap.points.officer-awards.1';
const manual=new Set(['octovine','legendary-ley-line-anomaly','chak-gerent']);
function slot(a){
 let role=a.roleId;
 if(a.eventId==='dbs'&&['derv-escort','doordash-feed','commander'].includes(role))role='command';
 if(['bfla','dragons-end','cm-convergence'].includes(a.eventId)&&['commander','sub-lane-lead'].includes(role))role='lead';
 return [a.eventDate,a.eventId,a.memberId,role].join('|');
}
export function includeAwards(base,registry,delta){

 if(delta?.version!==1||Object.keys(delta).length!==2||!Array.isArray(delta.awards)||delta.awards.length>7500)throw Error('INVALID_AWARDS');
 if(!delta.awards.length)return registry;
 const present=new Map(registry.awards.map(a=>[slot(a),a]));
 const rows=[],ids=new Set();
 let throughDate=registry.source.throughDate;
 const today=new Date().toISOString().slice(0,10);
 for(const row of delta.awards){
  if(!/^a-c-f5dc00[a-f0-9]{18}$/.test(row.id)||ids.has(row.id)||row.eventDate<'2026-11-04'||row.eventDate>today||
    (row.provenanceType==='OWNER_MANUAL_OTHER_COMMANDER'&&(!manual.has(row.eventId)||row.points!==2)))throw Error('INVALID_AWARD');
  ids.add(row.id);
  const key=slot(row),existing=present.get(key);
  if(!existing){present.set(key,row);rows.push(row)}
  else if(existing.roleId!==row.roleId||existing.points!==row.points||existing.ruleId!==row.ruleId)throw Error('AWARD_CONFLICT');
  if(row.eventDate>throughDate)throughDate=row.eventDate;
 }
 const source={...registry.source,throughDate};
 // Validate even duplicate inputs before discarding overlaps with the registry.
 validateOwnerFeed({...registry,source,awards:registry.awards.concat(delta.awards)},base);
 return {...registry,source,awards:registry.awards.concat(rows)};
}
async function requestAwards(readBytes){
 const response=await fetch(url,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
 const bytes=await readBytes(response);
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function withOfficerAwards(base,registry,result,readBytes){
 let cached;
 try{
  const old=JSON.parse(localStorage.getItem(cacheKey));
  if(old&&Number.isFinite(old.time)&&old.time<=Date.now()){
   includeAwards(base,registry,old.delta);
   cached=old;
  }
 }catch{}
 const merged=delta=>{
  const feed=includeAwards(base,registry,delta);
  return feed===registry?result:{...result,data:combineOwnerFeed(base,feed)};
 };
 try{
  if(cached&&Date.now()-cached.time<30000)return merged(cached.delta);
  const delta=await requestAwards(readBytes);
  if(cached){
   const current=new Map(delta.awards.map(x=>[x.id,JSON.stringify(x)]));
   if(cached.delta.awards.some(x=>current.get(x.id)!==JSON.stringify(x)))throw Error('MISSING_PREVIOUS_AWARDS');
  }
  const updated=merged(delta);
  try{localStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),delta}))}catch{}
  return updated;
 }catch{
  const fallback=cached?merged(cached.delta):result;
  return {...fallback,state:'last-available',officerUnavailable:true};
 }
}
