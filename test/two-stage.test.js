import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {buildReport,decorateMap,reportText} from '../src/reports.js';
import {validateEditorial,isEditorialProse,applyEditorial} from '../src/editorial.js';
import {publicMap} from '../src/customer-report.js';
import {startWorker} from '../src/worker.js';
import {createServer} from '../src/http.js';
import {randomBytes,randomUUID} from 'node:crypto';
import {TestStore} from './store-fixture.js';
import {patch,pen} from './fixtures.js';
import {evidencePlan} from '../src/report-plan.js';

function core(fixture){
 const map=decide(fixture.answers,fixture.extraction);
 const scene=s=>({text:s.text,proposal:'Proposed visual: Show the supplied details.',confirmation:'',question:''});
 const summary={layers:Object.entries(map.described).map(([part,text])=>({text:text||'[Not described yet]'})),story:map.sceneData.map(scene)};
 summary.story[1].text=fixture===patch?'A wearable patch records heart rhythm.':'A reusable insulin pen has a large dose display and a dose confirmation mechanism.';
 summary.story[1].proposal=fixture===patch?'Proposed visual: Introduce the patch, then show the recording period on a timeline.':'Proposed visual: Highlight the large dose display and label the confirmation mechanism.';
 return {facts:structuredClone(fixture.extraction.facts),summary};
}
function edited(report){return {scenario:report.sections.problem.scenario,advice:'Show the supplied components before the process. Pause on the part the current material cannot show.',scenes:report.sections.outline.map(({number,text,direction})=>({number,text,direction})),questions:report.sections.questions};}
function model(fixture,changeCore=()=>{},review={approved:true,reason:'Grounded and concise.'}){
 const calls=[];
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async(_,request)=>{
  const body=JSON.parse(request.body),name=body.text.format.name,input=JSON.parse(body.input[0].content);calls.push({name,body,input});
  let output;
  if(name==='device_map'){output=core(fixture);changeCore(output);}
  else if(name==='device_editorial_narrative_review')output={accepted:input.fields.map(f=>f.id),rejected:[]};
  else if(name==='device_editorial')output={scenario:'Imagine '+(fixture===patch?'a doctor explaining the patch to a colleague after a sales meeting. The recording period is clear; the intended use and difference still need confirmation.':'a patient using the pen without a trainer nearby. The video needs an approved explanation of the reported button-press misunderstanding.'),advice:fixture===patch?'Start with the patch. Use a timeline for the supplied recording period, then a separate diagram for data sent to the cardiologist. Confirm the clinical use and difference before writing the opening and closing.':'Introduce the pen and its large display, then show only the confirmed selection and injection steps. Pause on the reported misunderstanding. Keep completion cues and exception instructions open until the clinical team confirms them.',scenes:input.scenes.map(({number,text,direction})=>({number,text,direction})),questions:input.questions};
  else if(name==='device_editorial_review')output=review;
  else assert.fail('Unexpected or repeated AI generation: '+name);
  assert.equal(new Ajv().compile(body.text.format.schema)(output),true,name+' schema');
  return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]})};
 });
 return {ai,calls};
}

for(const fixture of [patch,pen])test('two stages keep the '+(fixture===patch?'patch':'pen')+' web story fixed and use four provider requests',async()=>{
 const {ai,calls}=model(fixture),store=new TestStore();
 const {extraction,result}=await ai.analyze(fixture.answers);
 assert.deepEqual(calls.map(c=>c.name),['device_map','device_editorial_narrative_review']);
 assert.equal(calls[0].body.reasoning.effort,'low');
 assert.equal(result.summary.version,2);assert.ok(result.summary.plan);assert.ok(result.summary.questions.length>=5);
 assert.equal(result.summary.outline,undefined);assert.equal(publicMap(result).summary,undefined);
 const snapshot=structuredClone(result);
 const map=await store.saveMap('key','token',fixture.answers,extraction,result);
 assert.equal(store.jobs.length,0);
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 ai.outline=async()=>assert.fail('The report stage must reuse the saved plan.');
 const worker=startWorker(store,ai,{});
 try{await worker.tick('report');}finally{await worker.stop();}
 const saved=store.reports.get(request.id).report;
 assert.equal(store.reports.get(request.id).state,'generated');
 assert.deepEqual(calls.map(c=>c.name),['device_map','device_editorial_narrative_review','device_editorial','device_editorial_review']);
 assert.deepEqual(result,snapshot);
 assert.equal(saved.sections.outline[1].text,result.sceneData[1].text);
 assert.equal(saved.sections.outline[1].direction,result.sceneData[1].proposal);
 assert.equal(saved.sections.outline[1].locked,true);
 assert.deepEqual(saved.sections.format.price,result.price);
 assert.equal(saved.sections.problem.verdict,result.verdict);
 assert.deepEqual(saved.sections.layers.map(l=>l.text),result.summary.layers.map(l=>l.text));
 assert.ok(saved.sections.outline[0].text.startsWith('['));
 assert.ok(saved.sections.questions.some(q=>/claims.*approved/i.test(q)));
 assert.ok(!/chest|continuously|keep the needle in|pressing starts the dose/i.test(reportText(saved)));
 const schema=calls.find(c=>c.name==='device_editorial').body.text.format.schema;
 const changed=edited(saved);changed.scenes[1].text='Different web copy.';
 assert.equal(new Ajv().compile(schema)(changed),false);
 assert.throws(()=>validateEditorial(changed,saved),/saved web scene/);
});

test('new map API uses combined analysis and idempotently saves the reviewed core',async t=>{
 const {ai,calls}=model(patch),store=new TestStore(),server=createServer({store,ai,env:{}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 ai.extract=async()=>assert.fail('Separate extraction call should not run.');
 ai.summary=ai.summary.bind(ai);
 const url='http://127.0.0.1:'+server.address().port+'/api/maps',headers={'Content-Type':'application/json',Authorization:'Bearer '+randomBytes(32).toString('hex')};
 const body=JSON.stringify({answers:patch.answers,requestKey:randomUUID()});
 const first=await fetch(url,{method:'POST',headers,body});assert.equal(first.status,201);
 const map=await first.json();assert.equal(map.result.summary,undefined);
 assert.equal((await fetch(url,{method:'POST',headers,body})).status,200);
 assert.equal(calls.length,2);assert.equal(store.jobs.length,0);
 assert.equal([...store.maps.values()][0].result.summary.version,2);
});

test('stock copy or a filled unknown is rejected locally even if the summary reviewer accepts it',async()=>{
 const {ai,calls}=model(patch,data=>{
  data.summary.story[1].text='Unlock the full potential of this game-changing solution.';
  data.summary.layers[3].text='A doctor diagnoses a patient.';
 });
 const {result}=await ai.analyze(patch.answers);
 assert.equal(calls.length,2);
 assert.equal(result.sceneData[1].text,'A wearable patch');
 assert.equal(result.summary.layers[3].text,'[Not described yet]');
 assert.equal(result.summary.quality.status,'partial');
 assert.ok(!/game-changing/.test(JSON.stringify(result)));
});

test('combined analysis rejects fabricated evidence before it can become web copy',async()=>{
 const {ai,calls}=model(patch,data=>{data.facts[0].quote='FDA approved';});
 await assert.rejects(()=>ai.analyze(patch.answers),/verbatim/);assert.equal(calls.length,1);
});

test('prose gate accepts concrete device descriptions and rejects boilerplate, excessive length and copied scenes',()=>{
 assert.equal(isEditorialProse('Show the 14-day recording on a timeline, then connect its data to the cardiologist.',45),true);
 assert.equal(isEditorialProse('A reusable pen has a large dose display. Confirm how its completion mechanism works.',45),true);
 assert.equal(isEditorialProse('This cutting-edge solution plays a pivotal role in a seamless experience.',45),false);
 assert.equal(isEditorialProse(Array(46).fill('word').join(' '),45),false);
 const map=decorateMap(decide(patch.answers,patch.extraction)),report=buildReport(patch.answers,map,patch.extraction,evidencePlan(patch.extraction));
 for(const change of [d=>{d.advice='Unlock the full potential of this revolutionary solution.';},d=>{d.scenes[4]={...d.scenes[3],number:5};},d=>{d.scenario=Array(81).fill('word').join(' ');}]){
  const draft=edited(report);change(draft);assert.throws(()=>validateEditorial(draft,report));
 }
 assert.deepEqual(applyEditorial(report,edited(report)).sections.format,report.sections.format);
});

test('failed report prose review falls back once, preserving locked web copy and delivery jobs',async()=>{
 const {ai,calls}=model(patch,()=>{},{approved:false,reason:'Generic advice.'});
 const {extraction,result}=await ai.analyze(patch.answers),store=new TestStore();
 const map=await store.saveMap('key','token',patch.answers,extraction,result);
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 const worker=startWorker(store,ai,{});
 try{await worker.tick('report');}finally{await worker.stop();}
 const row=store.reports.get(request.id);
 assert.equal(row.state,'generated');assert.equal(calls.length,4);
 assert.equal(row.report.sections.outline[1].text,result.sceneData[1].text);
 assert.ok(store.jobs.some(j=>j.kind==='email'));assert.ok(store.jobs.some(j=>j.kind==='sheet'));
});

test('report review fails closed when an approval does not match the review schema',async()=>{
 const map=decorateMap(decide(patch.answers,patch.extraction));
 const report=buildReport(patch.answers,map,patch.extraction,evidencePlan(patch.extraction));
 const ai=new OpenAI();let calls=0;
 ai.structured=async name=>{calls++;return name==='device_editorial'?edited(report):{approved:true};};
 await assert.rejects(()=>ai.edit(report,patch.extraction),/review did not match/);
 assert.equal(calls,2);
});
