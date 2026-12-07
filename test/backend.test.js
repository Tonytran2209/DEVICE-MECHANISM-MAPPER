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
import {TestStore} from './store-fixture.js';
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
 const m=decorateMap(decide(patch.answers,patch.extraction)),report=buildReport(patch.answers,m,patch.extraction,patchPlan);const row={id:randomUUID(),created_at:new Date(),email:'owner@example.com',first_name:'Tester',report};let key,payload;
 const fetcher=async(_url,request)=>{key=request.headers['Idempotency-Key'];payload=JSON.parse(request.body);return {ok:true,json:async()=>({id:'mail'})};};
 assert.equal(await sendReport(row,env,fetcher),'mail');assert.equal(key,`device-report/${row.id}`);assert.ok(payload.from.startsWith('F.Learning Studio <'));assert.ok(payload.html.includes('src="cid:flearning-logo"'));assert.equal(payload.attachments[0].content_id,'flearning-logo');assert.equal(Buffer.from(payload.attachments[0].content,'base64').subarray(1,4).toString(),'PNG');assert.equal((payload.html.match(/Part [1-9] of 9/g)||[]).length,9);
 await assert.rejects(sendReport({...row,created_at:new Date(Date.now()-24*3600000)},env,fetcher),/manual review/);
});
test('worker recovers from planner failure with a grounded outline and schedules one email',async()=>{
 const store=new TestStore(),id=randomUUID();store.reports.set(id,{id,answers:patch.answers,result:decorateMap(decide(patch.answers,patch.extraction)),extraction:patch.extraction});store.jobs.push({id:1,kind:'report',report_id:id,attempts:1});
 const worker=startWorker(store,{outline:async()=>{throw new Error('down');}},env);await worker.tick();await worker.stop();assert.equal(store.reports.get(id).state,'generated');assert.equal(store.reports.get(id).report.sections.outline.length,8);assert.deepEqual(store.jobs.map(j=>j.kind),['email','sheet']);
});
test('owned SVG assets can animate while scripts and external resources stay blocked',async t=>{
 const {url}=await setup(t);
 const svg=await fetch(url+'/assets/mechanism-map-loop.svg');assert.equal(svg.status,200);
 const policy=svg.headers.get('content-security-policy');assert.ok(policy.includes("style-src 'unsafe-inline'"));assert.ok(policy.includes("script-src 'none'"));assert.ok(policy.includes("default-src 'none'"));
 const animation=await svg.text();assert.ok(animation.includes('@keyframes card'));assert.ok(animation.includes('class="step st5"'));assert.ok(animation.includes('viewBox="0 0 800 380"'));assert.ok(animation.includes('prefers-reduced-motion:reduce'));
 const outline=await fetch(url+'/assets/device-map-outline.svg');assert.equal(outline.status,200);assert.equal(outline.headers.get('content-type'),'image/svg+xml');assert.ok((await outline.text()).includes('@keyframes hl'));
 const outlineStill=await fetch(url+'/assets/device-map-outline-still.svg');assert.equal(outlineStill.status,200);assert.ok(!/@keyframes|<animate\b/.test(await outlineStill.text()));
 const page=await fetch(url+'/');assert.ok(!page.headers.get('content-security-policy').includes('unsafe-inline'));
 const still=await fetch(url+'/assets/mechanism-map-still.svg');assert.equal(still.status,200);const stillImage=await still.text();assert.ok(!stillImage.includes('@keyframes'));assert.ok(stillImage.includes('class="step st5"'));assert.ok(!/animation:|opacity:0|stroke-dashoffset:270/.test(stillImage));
});
