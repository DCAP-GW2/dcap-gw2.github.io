import test from 'node:test';
import assert from 'node:assert/strict';
import {includeAwards,withOfficerAwards} from '../points/v2/officer-awards.mjs';
import {combineOwnerFeed} from '../points/v2/owner-feed.mjs';
import {CONTRACT,HISTORICAL_SHA256} from '../points/v2/config.mjs';
import {monthlyResults} from '../points/v2/seasons.mjs';
const base={kind:'HISTORICAL_PUBLIC_SNAPSHOT',schemaVersion:2,season:{rawCycleId:0,displayLabel:'Test Run'},
 members:[{id:'m-0000000000000001',displayName:'Example',candidatePoints:0,awardCandidateCount:0}],
 events:[{id:'example'}],rules:[{id:'EX-1',roleId:'commander',eventId:'example',points:2}],awards:[],
 population:{sourceCount:0,candidatePoints:0,approvedRuleCount:0,approvedRulePoints:0,canonicalMemberCount:1}};
const registry={schemaVersion:2,contractVersion:CONTRACT,kind:'CONTINUING_PUBLIC_OWNER_FEED',baselineRevision:'r000',baselineSha256:HISTORICAL_SHA256,
 source:{startDate:'2026-10-22',throughDate:'2026-10-22',evidenceType:'OWNER_ATTESTED_DATE_ONLY'},
 season:{...base.season,automaticReset:false},rewardsEnabled:false,members:[],events:[],ruleVersions:[],awards:[]};
const row={cycleId:0,eventDate:'2026-11-04',eventId:'example',memberId:base.members[0].id,id:'a-c-f5dc00202611040000010000',
 points:2,roleId:'commander',ruleId:'EX-1',provenanceType:'APPROVED_RULE'};
const delta={version:1,awards:[row]};
test('public additions update the correct season and all-time scores once',()=>{
 const combined=includeAwards(base,registry,delta);
 const doc=combineOwnerFeed(base,combined);
 assert.equal(monthlyResults(doc)('2026-11').points,2);
 assert.equal(doc.members[0].candidatePoints,2);
 assert.equal(registry.awards.length,0);
 const mirror={...combined,awards:[{...row,id:'a-c-'+'0'.repeat(24)}]};
 assert.deepEqual(includeAwards(base,mirror,delta),mirror);
 assert.equal(includeAwards(base,registry,{version:1,awards:[]}),registry);
});
test('malformed and private data are rejected',()=>{
 for(const patch of [{raw:'example'},{points:999},{id:'bad'},{memberId:'unknown'},{ruleId:'unknown'}]){
  assert.throws(()=>includeAwards(base,registry,{version:1,awards:[{...row,...patch}]}));
 }
 assert.throws(()=>includeAwards(base,registry,{version:1,awards:[row,row]}));
});
test('an outage retains validated awards and marks the result stale',async t=>{
 let stored;
 const local=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>stored,setItem:(k,v)=>{stored=v}}});
 t.after(()=>{if(local)Object.defineProperty(globalThis,'localStorage',local);else delete globalThis.localStorage});
 const result={state:'primary',data:combineOwnerFeed(base,registry)};
 const bytes=async r=>new Uint8Array(await r.arrayBuffer());
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json(delta));
 const good=await withOfficerAwards(base,registry,result,bytes);
 assert.equal(good.data.awards.length,1);
 stored=JSON.stringify({...JSON.parse(stored),time:1});
 request.mock.mockImplementation(async()=>{throw Error('Offline')});
 const old=await withOfficerAwards(base,registry,result,bytes);
 assert.equal(old.state,'last-available');
 assert.equal(old.data.awards.length,1);
 stored=null;
 assert.equal((await withOfficerAwards(base,registry,result,bytes)).data,result.data);
});
