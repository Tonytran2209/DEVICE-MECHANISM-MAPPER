import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {buildReport,decorateMap,reportText} from '../src/reports.js';
import {isEditorialProse} from '../src/editorial.js';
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
function model(fixture,changeCore=()=>{}){
 const calls=[];
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async(_,request)=>{
  const body=JSON.parse(request.body),name=body.text.format.name,input=JSON.parse(body.input[0].content);calls.push({name,body,input});
  let output;
  if(name==='device_map'){output=core(fixture);changeCore(output);}
  else assert.fail('Unexpected or repeated AI generation: '+name);
  assert.equal(new Ajv().compile(body.text.format.schema)(output),true,name+' schema');
  return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]})};
 });
 return {ai,calls};
}

for(const fixture of [patch,pen])test('one provider request builds the '+(fixture===patch?'patch':'pen')+' web story and the emailed report reuses it',async()=>{
 const {ai,calls}=model(fixture),store=new TestStore();
 const {extraction,result}=await ai.analyze(fixture.answers);
 assert.deepEqual(calls.map(c=>c.name),['device_map']);
 assert.equal(calls[0].body.reasoning.effort,'low');
 assert.equal(result.summary.version,2);assert.ok(result.summary.plan);assert.ok(result.summary.questions.length>=5);
 assert.equal(result.summary.outline,undefined);assert.equal(publicMap(result).summary,undefined);
 const snapshot=structuredClone(result);
 const map=await store.saveMap('key','token',fixture.answers,extraction,result);
 assert.equal(store.jobs.length,0);
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 const worker=startWorker(store,{});
 try{await worker.tick('report');}finally{await worker.stop();}
 const saved=store.reports.get(request.id).report;
 assert.equal(store.reports.get(request.id).state,'generated');
 assert.deepEqual(calls.map(c=>c.name),['device_map'],'no model call after the email is submitted');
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
 assert.equal(calls.length,1);assert.equal(store.jobs.length,0);
 assert.equal([...store.maps.values()][0].result.summary.version,2);
});

test('stock copy or a filled unknown is rejected locally without a second model review',async()=>{
 const {ai,calls}=model(patch,data=>{
  data.summary.story[1].text='Unlock the full potential of this game-changing solution.';
  data.summary.layers[3].text='A doctor diagnoses a patient.';
 });
 const {result}=await ai.analyze(patch.answers);
 assert.equal(calls.length,1);
 assert.equal(result.sceneData[1].text,'A wearable patch');
 assert.equal(result.summary.layers[3].text,'[Not described yet]');
 assert.equal(result.summary.quality.status,'partial');
 assert.ok(!/game-changing/.test(JSON.stringify(result)));
});

test('combined analysis rejects fabricated evidence before it can become web copy',async()=>{
 const {ai,calls}=model(patch,data=>{data.facts[0].quote='FDA approved';});
 await assert.rejects(()=>ai.analyze(patch.answers),/verbatim/);assert.equal(calls.length,1);
});

test('prose gate accepts concrete device descriptions and rejects boilerplate and excessive length',()=>{
 assert.equal(isEditorialProse('Show the 14-day recording on a timeline, then connect its data to the cardiologist.',45),true);
 assert.equal(isEditorialProse('A reusable pen has a large dose display. Confirm how its completion mechanism works.',45),true);
 assert.equal(isEditorialProse('This cutting-edge solution plays a pivotal role in a seamless experience.',45),false);
 assert.equal(isEditorialProse(Array(46).fill('word').join(' '),45),false);
});
