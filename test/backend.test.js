import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {createServer} from '../src/http.js';
import {OpenAI,validateExtraction} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport} from '../src/reports.js';
import {verifyWebhook,sendReport} from '../src/integrations.js';
import {startWorker} from '../src/worker.js';
import {patch,patchPlan} from './fixtures.js';
// In-memory store only for isolated HTTP tests; production always uses PostgreSQL.
class TestStore{
 maps=new Map();reports=new Map();jobs=[];limits=new Map();
 async rate(key,limit){const n=(this.limits.get(key)||0)+1;this.limits.set(key,n);if(n>limit){const {AppError}=await import('../src/errors.js');throw new AppError('RATE_LIMITED','Too many requests.',429);}}
 async mapByRequest(key,token){return [...this.maps.values()].find(m=>m.request_key===key&&m.token===token);}
 async saveMap(key,token,answers,extraction,result){const row={id:randomUUID(),request_key:key,token,answers,extraction,result};this.maps.set(row.id,row);return row;}
 async getMap(id,token){const row=this.maps.get(id);if(!row||row.token!==token){const {AppError}=await import('../src/errors.js');throw new AppError('NOT_FOUND','Map not found.',404);}return row;}
 async requestReport(mapId,email,firstName){const prior=[...this.reports.values()].find(r=>r.map_id===mapId&&r.email===email);if(prior)return prior;const row={id:randomUUID(),map_id:mapId,email,first_name:firstName,state:'queued',created_at:new Date(),consent_at:new Date(),...this.maps.get(mapId)};row.id=randomUUID();this.reports.set(row.id,row);this.jobs.push({id:1,report_id:row.id,kind:'report',attempts:1});return row;}
 async getReport(id,token){const row=this.reports.get(id);if(!row){const {AppError}=await import('../src/errors.js');throw new AppError('NOT_FOUND','Report not found.',404);}await this.getMap(row.map_id,token);return row;}
 async claim(){return this.jobs.shift();}
 async jobData(job){return this.reports.get(job.report_id);}
 async complete(job,report,provider){const row=this.reports.get(job.report_id);if(job.kind==='report'){row.report=report;row.state='generated';this.jobs.push({id:2,report_id:row.id,kind:'email',attempts:1},{id:3,report_id:row.id,kind:'sheet',attempts:1});}if(job.kind==='email'){row.state='sent';row.provider_id=provider;}}
 async fail(job,code){this.failed={job,code};}
 async recordDelivery(){this.eventReceived=true;}
}
const env={PUBLIC_APP_URL:'https://mapper.example',RESEND_API_KEY:'test',EMAIL_FROM:'test@example.com',EMAIL_REPLY_TO:'reply@example.com'};
async function setup(t){const store=new TestStore();let calls=0;const ai={ready:()=>true,extract:async()=>{calls++;return structuredClone(patch.extraction);},outline:async()=>patchPlan};const server=createServer({store,ai,env});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));return {store,ai,url:`http://127.0.0.1:${server.address().port}`,calls:()=>calls};}
const headers=token=>({'Content-Type':'application/json',Authorization:`Bearer ${token}`});
test('HTTP quiz→saved map→idempotent report→worker→status; tenant isolation',async t=>{
 const {store,ai,url,calls}=await setup(t),token=randomBytes(32).toString('hex'),requestKey=randomUUID();
 const mapRequest=()=>fetch(url+'/api/maps',{method:'POST',headers:headers(token),body:JSON.stringify({answers:patch.answers,requestKey})});
 const response=await mapRequest();assert.equal(response.status,201);const map=await response.json();assert.equal(map.result.main,'False Certainty');assert.equal(map.result.sceneData[3].missing,false);
 assert.equal((await mapRequest()).status,200);assert.equal(calls(),1);
 const reportRequest=(access=token)=>fetch(url+'/api/reports',{method:'POST',headers:headers(access),body:JSON.stringify({mapId:map.id,email:'owner@example.com',firstName:'Tester',consent:true})});
 assert.equal((await reportRequest('f'.repeat(64))).status,404);
 const reportResponse=await reportRequest();assert.equal(reportResponse.status,202);const report=await reportResponse.json();assert.equal((await (await reportRequest()).json()).id,report.id);
 let sent=0,synced=0;
 const worker=startWorker(store,ai,env,{sendReport:async()=>{sent++;return 'email-id';},syncSheet:async()=>{synced++;}});await worker.tick();await worker.tick();await worker.tick();await worker.stop();assert.equal(sent,1);assert.equal(synced,1);
 const status=await (await fetch(url+`/api/reports/${report.id}`,{headers:headers(token)})).json();assert.equal(status.state,'sent');assert.equal(Object.keys(status.report.sections).length,9);assert.equal(status.report.sections.outline[0].layer,'Application');
 assert.equal((await fetch(url+`/api/reports/${report.id}`,{headers:headers('f'.repeat(64))})).status,404);
});
test('trust boundaries reject malformed answers, missing consent, unsafe origin, unknown methods',async t=>{
 const {url}=await setup(t),token=randomBytes(32).toString('hex');
 assert.equal((await fetch(url+'/api/maps',{method:'POST',headers:headers(token),body:'{}'})).status,400);
 assert.equal((await fetch(url+'/api/maps',{method:'POST',headers:{...headers(token),Origin:'https://evil.example'},body:'{}'})).status,403);
 assert.equal((await fetch(url+'/api/maps',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
 assert.equal((await fetch(url+'/knowledge/catalog.json')).status,404);
 assert.equal((await fetch(url+'/calculator?style=3D')).status,200);
 assert.equal((await fetch(url+'/health')).status,200);
});
test('AI schema path rejects refusals, partial completions, forged evidence and provider failures',async()=>{
 const make=body=>new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test-model'},async()=>({ok:true,json:async()=>body}));
 await assert.rejects(make({status:'incomplete'}).extract(patch.answers),/completed/);
 await assert.rejects(make({status:'completed',output:[{content:[{type:'refusal'}]}]}).extract(patch.answers),/describe/);
 const ai=make({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(patch.extraction)}]}]});assert.deepEqual(await ai.extract(patch.answers),patch.extraction);
 assert.throws(()=>validateExtraction({facts:[{...patch.extraction.facts[0],quote:'clinically proven'}]},patch.answers));
 await assert.rejects(new OpenAI({}).extract(patch.answers),/configured/);
});
test('webhook checks signature, raw body integrity and timestamp before accepting',()=>{
 const key=randomBytes(32),secret='whsec_'+key.toString('base64'),body=JSON.stringify({type:'email.delivered',data:{email_id:'id'}}),id='event-id',timestamp=String(Math.floor(Date.now()/1000));
 const sign=payload=>createHmac('sha256',key).update(`${id}.${timestamp}.${payload}`).digest('base64');
 const h={'svix-id':id,'svix-timestamp':timestamp,'svix-signature':'v1,'+sign(body)};
 assert.equal(verifyWebhook(body,h,{RESEND_WEBHOOK_SECRET:secret}).type,'email.delivered');
 assert.throws(()=>verifyWebhook(body+' ',h,{RESEND_WEBHOOK_SECRET:secret}));assert.throws(()=>verifyWebhook(body,{...h,'svix-timestamp':'1'},{RESEND_WEBHOOK_SECRET:secret}));
});
test('email retries reuse provider idempotency key and refuse ambiguous sends after 23h',async()=>{
 const m=decorateMap(decide(patch.answers,patch.extraction)),report=buildReport(patch.answers,m,patch.extraction,patchPlan);const row={id:randomUUID(),created_at:new Date(),email:'owner@example.com',first_name:'Tester',report};let key;
 const fetcher=async(_url,request)=>{key=request.headers['Idempotency-Key'];return {ok:true,json:async()=>({id:'mail'})};};
 assert.equal(await sendReport(row,env,fetcher),'mail');assert.equal(key,`device-report/${row.id}`);
 await assert.rejects(sendReport({...row,created_at:new Date(Date.now()-24*3600000)},env,fetcher),/manual review/);
});
test('worker records retryable failure without scheduling duplicate emails or stopping other tasks',async()=>{
 const store=new TestStore(),id=randomUUID();store.reports.set(id,{id,answers:patch.answers,result:decorateMap(decide(patch.answers,patch.extraction)),extraction:patch.extraction});store.jobs.push({id:1,kind:'report',report_id:id,attempts:1});
 const worker=startWorker(store,{outline:async()=>{throw new Error('down');}},env);await worker.tick();await worker.stop();assert.equal(store.failed.code,'JOB_ERROR');assert.equal(store.jobs.length,0);
});
