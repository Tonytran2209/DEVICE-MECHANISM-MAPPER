import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {Store} from '../src/store.js';
import {createServer} from '../src/http.js';
import {startWorker} from '../src/worker.js';
import {applySummary} from '../src/narrative.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportHtml} from '../src/reports.js';
import {validWorkEmail} from '../public/mapper.js';
import {patch,patchPlan} from './fixtures.js';
import {TestStore} from './store-fixture.js';
const env={PUBLIC_APP_URL:'http://localhost',RESEND_API_KEY:'test',EMAIL_FROM:'reports@example.com',EMAIL_REPLY_TO:'reply@example.com'};

test('map returns only summary; email queues lead immediately and worker expands the saved story once',async t=>{
 const store=new TestStore(),calls={extract:0,summary:0,outline:0,edit:0,sheet:0,email:0};
 const ai={ready:()=>true,
  async extract(){calls.extract++;return patch.extraction;},
  async summary(a,map){calls.summary++;const layers=Object.entries(map.described).map(([part,text])=>({part,text:text||'[Not described yet]'}));layers[0].text='A wearable heart-rhythm patch.';const story=map.sceneData.map(s=>({...s}));story[1]={...story[1],text:'A wearable patch records heart rhythm.',confirmation:'The attachment location',question:'Where is the patch attached?'};return applySummary(map,{version:1,layers,story,quality:{status:'reviewed',rejected:[]}});},
  async outline(a,map){calls.outline++;assert.equal(map.sceneData[1].text,'A wearable patch records heart rhythm.');return patchPlan;},
  async edit(report){calls.edit++;assert.equal(report.sections.layers[0].text,'A wearable heart-rhythm patch.');return {scenario:report.sections.problem.scenario,advice:'Reveal the confirmed recording and data connection.',scenes:report.sections.outline.map(({number,text,direction})=>({number,text,direction})),questions:report.sections.questions};}
 };
 const server=createServer({store,ai,env});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(()=>new Promise(r=>server.close(r)));
 const url='http://127.0.0.1:'+server.address().port,token=randomBytes(32).toString('hex');
 const headers={'Content-Type':'application/json',Authorization:'Bearer '+token};
 const requestKey=randomUUID();
 const requestMap=()=>fetch(url+'/api/maps',{method:'POST',headers,body:JSON.stringify({answers:patch.answers,requestKey})});
 const response=await requestMap();assert.equal(response.status,201);const map=await response.json();
 assert.equal(map.result.summary,undefined);assert.equal(map.result.narrative,undefined);
 assert.equal(map.result.sceneData[1].text,'A wearable patch records heart rhythm.');
 assert.deepEqual(calls,{extract:1,summary:1,outline:0,edit:0,sheet:0,email:0});
 assert.equal(store.reports.size,0);assert.equal(store.jobs.length,0);
 assert.equal((await requestMap()).status,200);assert.equal(calls.summary,1);
 const submit=email=>fetch(url+'/api/reports',{method:'POST',headers,body:JSON.stringify({mapId:map.id,email,firstName:'Test',consent:true})});
 assert.equal((await submit('person@gmail.com')).status,400);assert.equal(store.reports.size,0);
 const queued=await submit('lead@example.com');assert.equal(queued.status,202);const request=await queued.json();
 assert.equal((await (await submit('lead@example.com')).json()).id,request.id);
 assert.deepEqual(store.jobs.map(j=>j.kind),['report','sheet']);
 const stored=structuredClone([...store.maps.values()][0].result);
 const worker=startWorker(store,ai,env,{async sendReport(){calls.email++;return 'receipt';},async syncSheet(row){calls.sheet++;assert.equal(row.report,undefined);assert.equal(row.email,'lead@example.com');}});
 t.after(()=>worker.stop());
 await worker.tick('sheet');assert.equal(calls.sheet,1);assert.equal(calls.outline,0);
 await worker.tick('report');await worker.tick('email');await worker.tick('sheet');
 assert.deepEqual(calls,{extract:1,summary:1,outline:1,edit:1,sheet:1,email:1});
 assert.deepEqual([...store.maps.values()][0].result,stored);
 const status=await (await fetch(url+'/api/reports/'+request.id,{headers})).json();
 assert.equal(status.state,'sent');assert.equal(status.report.sections.outline.length,8);
 assert.equal(status.report.sections.layers[0].text,'A wearable heart-rhythm patch.');
 assert.ok(status.report.sections.questions.includes('Where is the patch attached?'));
});

for(const failed of [false,true])test('PostgreSQL request transaction includes both jobs'+(failed?' and rolls back if enqueue fails':''),async()=>{
 const queries=[];let released=false;
 const client={async query(sql){queries.push(sql);if(sql.startsWith('INSERT INTO mapper_reports'))return {rows:[{id:'report'}]};if(failed&&sql.startsWith('INSERT INTO mapper_jobs'))throw Error('Queue unavailable');return {rows:[]};},release(){released=true;}};
 const store=Object.create(Store.prototype);store.pool={connect:async()=>client};
 const result=store.requestReport(randomUUID(),'lead@example.com','Test');
 if(failed)await assert.rejects(result,/Queue unavailable/);else await result;
 assert.equal(queries[0],'BEGIN');
 assert.match(queries.find(sql=>sql.startsWith('INSERT INTO mapper_jobs')),/VALUES\(\$1,'report'\),\(\$1,'sheet'\).*ON CONFLICT DO NOTHING/);
 assert.equal(queries.at(-1),failed?'ROLLBACK':'COMMIT');assert.equal(released,true);
});

test('a report persistence failure leaves the request and independent lead job available',async()=>{
 const store=new TestStore(),map=await store.saveMap('key','token',patch.answers,patch.extraction,decorateMap(decide(patch.answers,patch.extraction)));
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 const complete=store.complete.bind(store);store.complete=async(job,...args)=>{if(job.kind==='report')throw Error('Persistence failed');return complete(job,...args);};
 let synced=0;
 const worker=startWorker(store,{outline:async()=>patchPlan},env,{sendReport:async()=>assert.fail('Email cannot run before report exists'),syncSheet:async()=>{synced++;}});
 try{await worker.tick('report');await worker.tick('sheet');}finally{await worker.stop();}
 assert.equal(synced,1);assert.equal(store.reports.get(request.id).email,'lead@example.com');
 assert.equal(store.failed.code,'JOB_ERROR');assert.equal(store.jobs.some(j=>j.kind==='email'),false);
});

test('work email policy matches the prototype without treating every address as corporate',()=>{
 for(const email of ['person@gmail.com','person@YAHOO.co.uk','person@hotmail.com','person@outlook.com','person@icloud.com','bad','a@b','a\nb@example.com'])assert.equal(validWorkEmail(email),false,email);
 for(const email of ['person@example.com',' person@hospital.org ','name+report@medical.example'])assert.equal(validWorkEmail(email),true,email);
});

test('email preserves all nine parts, unknowns, the coverage caveat and approved case after visual changes',()=>{
 const map=decorateMap(decide(patch.answers,patch.extraction));
 const report=buildReport(patch.answers,map,patch.extraction,patchPlan),html=reportHtml(report,'<unsafe>','https://mapper.example');
 assert.equal((html.match(/Part [1-9] of 9/g)||[]).length,9);
 assert.ok(html.includes('&lt;unsafe&gt;'));assert.ok(!html.includes('<unsafe>'));
 assert.ok(html.includes('Audience needs it'));assert.ok(html.includes('No gap inferred'));
 assert.ok(html.includes('inferred from your selected formats'));
 assert.ok(html.includes('UV Smart'));assert.ok(/which claims/i.test(html));
 assert.ok(html.includes('[The one approved takeaway'));
 assert.ok(!html.includes('&rarr;'));
});
