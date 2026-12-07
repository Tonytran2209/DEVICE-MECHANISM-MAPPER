import test from 'node:test';
import assert from 'node:assert/strict';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportHtml,reportText} from '../src/reports.js';
import {customerReport,publicMap} from '../src/customer-report.js';
import {storyboard} from '../src/storyboard.js';
import {gapQuestions} from '../src/narrative.js';
import {patch,patchPlan} from './fixtures.js';
test('server fixes scene roles while preserving selected evidence',()=>{
 const plan={scenes:patchPlan.scenes.map((s,i)=>({...s,title:'Role '+i,goal:'Visual '+i,unknown:'Confirm this role'}))};
 const scenes=storyboard(patch.answers,decide(patch.answers,patch.extraction),patch.extraction,plan);
 assert.deepEqual(scenes.map(s=>s.title),['Why it matters','What it is','How it connects','What happens','What happens','What happens','What to remember','What to remember']);
 assert.deepEqual(scenes.slice(0,5).map(s=>s.factIds),patchPlan.scenes.slice(0,5).map(s=>s.factIds));
 assert.ok(!JSON.stringify(scenes).includes('Visual '));
});
test('shared gap questions retain explicit scene links and claims',()=>{
 const q=gapQuestions([{number:1,title:'Why it matters',confirmation:'setting',question:'Which setting applies?'},{number:4,title:'What happens',confirmation:'setting',question:'Which setting applies?'}],['Which claims are approved?']);
 assert.deepEqual(q[0].scenes,[1,4]);assert.equal(q.length,2);assert.equal(q[1].topic,'Claims');
});
test('a rejected field preserves other approved prose and one stored narrative supplies all reports',async()=>{
 let calls=0;
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async(_,options)=>{
  calls++;const body=JSON.parse(options.body),input=JSON.parse(body.input[0].content);
  let output;
  if(body.text.format.name==='device_outline')output=patchPlan;
  else if(body.text.format.name==='device_editorial_narrative'){
   const scene=s=>({text:s.text,proposal:'Proposed connection view; confirm the setting.',confirmation:'The setting',question:'Which setting applies?'});
   output={layers:input.base.layers.map(l=>({text:l.text})),story:input.base.story.map(scene),outline:input.base.outline.map(scene),scenario:'Imagine doctors explaining this device.',advice:'Show the recording period on a timeline.'};
   output.story[1].text='A wearable patch comes into view.';
   output.story[2].text='Unapproved behavior';
  }else if(body.text.format.name==='device_editorial_narrative_review'){
   output={accepted:input.fields.filter(f=>f.id!=='story-2').map(f=>f.id),rejected:[{id:'story-2',reason:'Unsupported'}]};
  }
  else throw Error('Repair unavailable');
  return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]})};
 });
 const map=await ai.story(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction);
 assert.equal(calls,4);assert.equal(map.sceneData[1].text,'A wearable patch comes into view.');
 assert.equal(map.sceneData[2].text,'sends the data to the cardiologist');
 assert.equal(map.narrative.quality.status,'partial');
 const report=buildReport(patch.answers,map,patch.extraction,{scenes:[]});
 assert.deepEqual(report.sections.outline.map(s=>s.text),map.narrative.outline.map(s=>s.text));
 assert.equal(report.sections.layers[0].text,map.narrative.layers[0].text);
 assert.ok(reportText(report).includes('Which setting applies?'));
 assert.ok(reportHtml(report).includes('Which setting applies?'));
 assert.ok(!JSON.stringify(publicMap(map)).includes('rejected'));
 assert.deepEqual(customerReport(customerReport(report)),customerReport(report));
});
test('report worker reuses the stored narrative and does not regenerate different prose',async()=>{
 const {TestStore}=await import('./store-fixture.js');
 const {startWorker}=await import('../src/worker.js');
 const {narrativeBase,applyNarrative}=await import('../src/narrative.js');
 const store=new TestStore(),original=decorateMap(decide(patch.answers,patch.extraction));
 const base=narrativeBase(patch.answers,original,patch.extraction,buildReport(patch.answers,original,patch.extraction,patchPlan));
 base.advice='Show a 14-day timeline.';
 const map=applyNarrative(original,base);
 const row=await store.saveMap('shared','token',patch.answers,patch.extraction,map);
 const req=await store.requestReport(row.id,'test@example.com','Test');
 const ai={outline:async()=>assert.fail('Canonical outline was regenerated'),edit:async()=>assert.fail('Canonical prose was regenerated')};
 const worker=startWorker(store,ai,{});
 try{await worker.tick('report','test');}finally{await worker.stop();}
 assert.deepEqual(store.reports.get(req.id).report.sections.outline,base.outline.map(s=>({...s,layer:({'What it is':'System','How it connects':'Structure','What happens':'Process','Why it matters':'Application'})[s.part]})));
});
