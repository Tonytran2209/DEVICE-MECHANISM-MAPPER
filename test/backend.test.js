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
async function setup(t){const store=new TestStore();let calls=0;const ai={ready:()=>true,analyze:async()=>{calls++;const extraction=structuredClone(patch.extraction);return {extraction,result:decorateMap(decide(patch.answers,extraction))};}};const server=createServer({store,ai,env});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));return {store,ai,url:`http://127.0.0.1:${server.address().port}`,calls:()=>calls};}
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
 const worker=startWorker(store,env,{sendReport:async()=>{sent++;return 'email-id';},syncSheet:async()=>{synced++;}});await worker.tick();await worker.tick();await worker.tick();await worker.stop();assert.equal(sent,1);assert.equal(synced,1);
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
 const make=(body,status=200)=>new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test-model'},async()=>({ok:status===200,status,headers:new Headers(),json:async()=>body}));
 await assert.rejects(make({status:'incomplete'}).analyze(patch.answers),/completed/);
 await assert.rejects(make({status:'completed',output:[{content:[{type:'refusal'}]}]}).analyze(patch.answers),/describe/);
 await assert.rejects(make({error:{code:'invalid_api_key'}},401).analyze(patch.answers),/temporarily unavailable/);
 assert.throws(()=>validateExtraction({facts:[{...patch.extraction.facts[0],quote:'clinically proven'}]},patch.answers));
 await assert.rejects(new OpenAI({}).analyze(patch.answers),/configured/);
});
test('provider rate limits are retried with backoff before giving up',async()=>{
 let calls=0;const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test-model'},async()=>{calls++;return calls<3?{ok:false,status:429,headers:new Headers({'retry-after':'0.01'}),json:async()=>({})}:{ok:true,status:200,json:async()=>({status:'incomplete'})};});
 await assert.rejects(ai.analyze(patch.answers),/completed/);assert.equal(calls,3);
});
test('no more than six model calls run at once; the rest wait their turn',async()=>{
 let now=0,peak=0,total=0,open;const gate=new Promise(r=>open=r);
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test-model'},async()=>{now++;total++;peak=Math.max(peak,now);await gate;now--;return {ok:true,status:200,json:async()=>({status:'incomplete'})};});
 const runs=Array.from({length:10},()=>ai.analyze(patch.answers).catch(e=>e));
 await new Promise(r=>setTimeout(r,20));assert.equal(total,6);
 open();await Promise.all(runs);assert.equal(peak,6);assert.equal(total,10);
});
test('a failed, slow or over-budget model call still returns a rule-based map',async t=>{
 const store=new TestStore();let calls=0;
 const ai={ready:()=>true,analyze:async()=>{calls++;throw Object.assign(new Error('down'),{code:'AI_UNAVAILABLE'});}};
 const server=createServer({store,ai,env});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const post=answers=>fetch(`http://127.0.0.1:${server.address().port}/api/maps`,{method:'POST',headers:headers(randomBytes(32).toString('hex')),body:JSON.stringify({answers,requestKey:randomUUID()})});
 const response=await post(patch.answers);assert.equal(response.status,201);
 const map=await response.json();assert.equal(map.result.fallback,true);assert.equal(map.result.main,'False Certainty');
 assert.equal(map.result.sceneData[1].text,patch.answers.q1.replace(/\.$/,''));assert.ok(map.result.sceneData[0].missing);
 assert.equal((await post(patch.answers)).status,201);assert.equal(calls,2,'fallback maps are not cached');
 store.limits.set('map-global',100);
 assert.equal((await post({...patch.answers,q7:'Lighter.'})).status,201);assert.equal(calls,2,'over budget skips the model');
});
test('identical answers reuse a saved model result instead of calling the model again',async t=>{
 const {url,calls}=await setup(t);
 for(const token of [randomBytes(32).toString('hex'),randomBytes(32).toString('hex')])assert.equal((await fetch(url+'/api/maps',{method:'POST',headers:headers(token),body:JSON.stringify({answers:patch.answers,requestKey:randomUUID()})})).status,201);
 assert.equal(calls(),1);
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
test('worker builds the report from the saved map without a model and schedules one email',async()=>{
 const store=new TestStore(),id=randomUUID();store.reports.set(id,{id,answers:patch.answers,result:decorateMap(decide(patch.answers,patch.extraction)),extraction:patch.extraction});store.jobs.push({id:1,kind:'report',report_id:id,attempts:1});
 const worker=startWorker(store,env);await worker.tick();await worker.stop();assert.equal(store.reports.get(id).state,'generated');assert.equal(store.reports.get(id).report.sections.outline.length,8);assert.deepEqual(store.jobs.map(j=>j.kind),['email','sheet']);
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
test('style example images are served and the Cargoful case links to its case study',async t=>{
 const {url}=await setup(t);
 for(const n of ['3d','2d-character','motion-graphics']){const r=await fetch(url+`/assets/style-${n}.webp`);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');}
 const answers={...patch.answers,q2:'Investors'};
 const html=(await import('../src/reports.js')).reportHtml(buildReport(answers,decorateMap(decide(answers,patch.extraction)),patch.extraction,patchPlan),'P');
 assert.match(html,/href="https:\/\/flearningstudio\.com\/case-study\/making-cargofuls[^"]*"[^>]*>Read the case study</);
});

test('every case the tool can suggest shows a logo that is served, on the page and in the email',async t=>{
 const {url}=await setup(t),{reportHtml}=await import('../src/reports.js'),{publicMap}=await import('../src/customer-report.js'),{QUESTIONS}=await import('../public/mapper.js');
 const devices=[patch.answers.q1,'A surgical robot for minimally invasive surgery.','A foam that checks the fallopian tubes.','A UV-C disinfection device.'],seen=new Set();
 for(const q1 of devices)for(const q2 of QUESTIONS[1].options){
  const answers={...patch.answers,q1,q2},map=decorateMap(decide(answers,{facts:[]})),{name,logo}=publicMap(map).caseSummary;
  assert.ok(logo,name+' needs a logo');seen.add(name);
  const image=await fetch(url+logo);assert.equal(image.status,200,name);assert.equal(image.headers.get('content-type'),'image/png');
  assert.ok(reportHtml(buildReport(answers,map,{facts:[]},{scenes:[]}),'P','https://mapper.example').includes(`src="https://mapper.example${logo}"`));
 }
 assert.deepEqual([...seen].sort(),['Cargoful',"ExEm Women's Health",'Prof. Manish Chand','UV Smart']);
});

test('only the embedded quiz allows both F.Learning parent origins', async t => {
 const {url}=await setup(t);
 for(const path of ['/','/?embed=0','/calculator?embed=1','/?embed=1','/?utm_source=wp&embed=1']){
  const res=await fetch(url+path);
  assert.equal(res.status,200);
  const allowed=path.startsWith('/?') && path.includes('embed=1');
  const ancestors=res.headers.get('content-security-policy').match(/frame-ancestors ([^;]+)/)[1];
  assert.equal(ancestors,allowed?"'self' https://flearningstudio.com https://www.flearningstudio.com":"'self'");
 }
 assert.equal((await fetch(url+'/embed.js')).status,200);
});
