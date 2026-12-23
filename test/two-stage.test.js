import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {OpenAI,applyReportDraft} from '../src/ai.js';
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
 const summary={device:'',layers:Object.entries(map.described).map(([part,text])=>({text:text||'[Not described yet]'})),story:map.sceneData.map(s=>({text:s.text})),works:'Show the device first, then each supplied step in order.'};
 summary.story[1].text=fixture===patch?'A wearable patch records heart rhythm.':'A reusable insulin pen has a large dose display and a dose confirmation mechanism.';
 const see={record:'A timeline fills over 14 days as the patch records heart rhythm'};
 return {facts:structuredClone(fixture.extraction.facts).map(f=>({...f,see:see[f.id]||''})),summary};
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
 assert.equal(result.summary.version,2);assert.ok(result.summary.plan);assert.ok(result.summary.questions.length>=(fixture===patch?5:4));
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
 if(fixture===patch)assert.equal(saved.sections.outline[3].text,'A timeline fills over 14 days as the patch records heart rhythm','report scenes use the checked visual line');
 assert.equal(saved.sections.outline[1].locked,true);
 assert.deepEqual(saved.sections.format.price,result.price);
 assert.equal(saved.sections.problem.verdict,result.verdict);
 assert.deepEqual(saved.sections.layers.map(l=>l.text),result.summary.layers.map(l=>l.text));
 assert.match(saved.sections.outline[0].text,/ \[\w+ to confirm\]$/);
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

test('background report pass rewrites open scenes and questions; failing fields keep rule-based text',async()=>{
 const store=new TestStore(),map=await store.saveMap('key','token',patch.answers,patch.extraction,decorateMap(decide(patch.answers,patch.extraction)));
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'});const names=[];
 ai.structured=async(name,schema,instructions,input)=>{names.push(name);return {
  scenes:[
   {number:1,text:'A cardiologist meets a patient whose symptoms come and go'},
   {number:4,text:'A timeline grows from day 1 to day 14 as the patch records heart rhythm'},
   {number:5,text:'The data travels from the patch to the cardiologist after 30 days'},
   {number:6,text:'[What happens after the recording, once confirmed] shown as the final step'}
  ],
  confirms:[],
  questions:[...input.gaps.filter(g=>!/claims/i.test(g.text)).map(g=>({text:g.text.replace('patch','heart-rhythm patch'),covers:[g.number]})),{text:'What should the video say happens after the 14-day recording?',covers:[]}]
 };};
 const worker=startWorker(store,{},undefined,ai);
 try{await worker.tick('report');}finally{await worker.stop();}
 const {report,state}=store.reports.get(request.id);
 assert.equal(state,'generated');assert.deepEqual(names,['device_report']);
 assert.match(report.sections.problem.scenario,/^Think of the last time a doctor/);
 assert.match(report.sections.outline[0].text,/\[situation to confirm\]$/,'an unknown cannot be filled in');
 assert.equal(report.sections.outline[3].text,'A timeline grows from day 1 to day 14 as the patch records heart rhythm');
 assert.equal(report.sections.outline[4].text,'sends the data to the cardiologist','an unsupported number keeps the rule-based line');
 assert.match(report.sections.outline[5].text,/\[result to confirm\]$/);
 assert.ok(report.sections.questions.some(q=>/heart-rhythm patch/.test(q)));
 assert.ok(report.sections.questions.some(q=>/claims.*approved/i.test(q)),'the approved-claims question always stays');
});

test('a failed background report pass still sends the rule-based report',async()=>{
 const store=new TestStore(),map=await store.saveMap('key','token',patch.answers,patch.extraction,decorateMap(decide(patch.answers,patch.extraction)));
 const request=await store.requestReport(map.id,'lead@example.com','Test');
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'});ai.structured=async()=>{throw Object.assign(new Error('down'),{code:'AI_UNAVAILABLE'});};
 const worker=startWorker(store,{},undefined,ai);
 try{await worker.tick('report');}finally{await worker.stop();}
 const row=store.reports.get(request.id);
 assert.equal(row.state,'generated');assert.match(row.report.sections.problem.scenario,/^Think of the last time a doctor/);
 assert.ok(store.jobs.some(j=>j.kind==='email'));
});

test('merged model questions replace the rule questions they cover and leave the rest',()=>{
 const rule=Array.from({length:8},(_,i)=>`Rule question number ${i}?`);
 const report={answers:{...patch.answers},sections:{outline:[],problem:{scenario:'Rule scenario.'},questions:rule}};
 const merged=['Which clinician decides a patient needs the patch?','How does the patch record heart rhythm?','How does the data reach the cardiologist?','What makes the patch different from the alternatives?','Which claims are approved for use in the video?'];
 assert.deepEqual(applyReportDraft(report,{scenes:[],confirms:[],questions:merged.map((text,i)=>({text,covers:i<3?[2*i+1,2*i+2]:[i+4]}))}).sections.questions,merged);
 assert.deepEqual(applyReportDraft(report,{scenes:[],confirms:[],questions:[{text:merged[1],covers:[2,3,4]},{text:merged[4],covers:[8]}]}).sections.questions,[rule[0],merged[1],...rule.slice(4,7),merged[4]]);
 assert.deepEqual(applyReportDraft(report,{scenes:[],confirms:[],questions:[]}).sections.questions,[...rule]);
});

test('OPENAI_MAP_MODEL is used for the quiz map only; the report keeps OPENAI_MODEL',async()=>{
 const sent=[];
 const fetcher=async(url,opts)=>{sent.push(JSON.parse(opts.body).model);return {ok:true,status:200,json:async()=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{}'}]}]})};};
 const ai=new OpenAI({OPENAI_API_KEY:'k',OPENAI_MODEL:'report-model',OPENAI_MAP_MODEL:'map-model'},fetcher);
 for(const name of ['device_map','device_report'])await ai.structured(name,{type:'object'},'i',{}).catch(()=>{});
 assert.deepEqual(sent,['map-model','report-model']);
});
test('without the model, a long description is sorted into its story parts instead of one card',async()=>{
 const {ruleMap}=await import('../src/ai.js');
 const q1='Intuitive\'s da Vinci Surgical System allows surgeons to perform various minimally invasive procedures with clinically supported precision and accuracy. . The system applies to a wide array of operations, including cardiac, colorectal and general surgeries. The surgeon operates via the Surgeon Console that controls the Patient Cart’s robotic devices, including instruments and a camera';
 const {result}=ruleMap({q1,q2:'Doctors or surgeons',q3:'Training people to use it',q4:['How it works inside the device'],q5:['Filmed video'],q6:'Hard to use',q7:''});
 assert.equal(result.fallback,true);assert.equal(result.client,'Prof. Manish Chand');
 const [setting,what,happens]=result.sceneData;
 assert.match(setting.text,/^The system applies to/);assert.match(what.text,/^Intuitive's da Vinci/);assert.match(happens.text,/^The surgeon operates via/);
 assert.match(what.text,/precision and accuracy$/);
 for(const c of [setting,what,happens])assert.ok(q1.includes(c.text),'every card is verbatim');
 // One-sentence descriptions keep the prototype behaviour.
 const one=ruleMap({q1:'A wearable patch that records heart rhythm for 14 days.',q2:'Patients',q3:'Patient information',q4:['What it does inside the body'],q5:['Brochure'],q6:'',q7:''}).result;
 assert.deepEqual(one.sceneData.filter(c=>!c.missing).map(c=>c.title),['What it is']);
});
