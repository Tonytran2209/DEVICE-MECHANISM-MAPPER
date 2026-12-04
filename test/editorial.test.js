import test from 'node:test';
import assert from 'node:assert/strict';
import {validateEditorial,applyEditorial} from '../src/editorial.js';
import {OpenAI} from '../src/ai.js';
import {patch} from './fixtures.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport} from '../src/reports.js';
import {evidencePlan} from '../src/report-plan.js';
const report=()=>buildReport(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction,evidencePlan(patch.extraction));
const draft=r=>({scenario:r.sections.problem.scenario,advice:'Show the recording period on a timeline.',scenes:r.sections.outline.map(({number,text,direction})=>({number,text,direction})),questions:r.sections.questions});
test('editor preserves missing scenes and rejects unsupported numbers, reordered scenes and private sources',()=>{
 const r=report(),good=draft(r);assert.equal(validateEditorial(good,r),good);
 for(const mutate of [
 d=>d.scenes[0].text='A doctor diagnoses a patient.',
 d=>d.scenes[3].direction='Show a 30 day recording.',
 d=>d.scenes[3].direction='Hold for 5 seconds.',
 d=>d.scenes[0].number=2,
 d=>d.scenes[0].direction='Read concept-ownership-library.md'
 ]){
 const bad=structuredClone(good);mutate(bad);assert.throws(()=>validateEditorial(bad,r));
 }
 const edited=applyEditorial(r,good);assert.deepEqual(edited.sections.format,r.sections.format);assert.deepEqual(edited.sections.layers,r.sections.layers);
});
test('editor refuses prose when the independent evidence reviewer rejects it',async()=>{
 const r=report();let calls=0;
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async()=>{
 calls++;
 const output=calls%2===1?draft(r):{approved:false,reason:'Unsupported device behavior'};
 return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]})};
 });
 await assert.rejects(()=>ai.edit(r,patch.extraction));assert.equal(calls,4);
});
test('editor applies approved prose without replacing recommendations or evidence metadata',async()=>{
 const r=report();let calls=0;const d=draft(r);d.scenes[3].direction='Use a 14-day timeline to show the recording period.';
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async()=>({ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(++calls===1?d:{approved:true,reason:'Supported'})}]}]})}));
 const edited=applyEditorial(r,await ai.edit(r,patch.extraction));assert.equal(edited.sections.outline[3].direction,d.scenes[3].direction);
 assert.deepEqual(edited.sections.outline[3].factIds,r.sections.outline[3].factIds);
});
test('approved editor cannot drop the required approved-claims question',()=>{
 const r=report(),d=draft(r);d.questions=d.questions.map(q=>/claims/i.test(q)?'What closing message should doctors remember?':q);
 const out=applyEditorial(r,d);
 assert.ok(out.sections.questions.some(q=>/claims.*approved/i.test(q)));
});
test('worker retains safe report and queues delivery if editorial review is unavailable',async()=>{
 const {TestStore}=await import('./store-fixture.js');
 const {startWorker}=await import('../src/worker.js');
 const store=new TestStore(),r=report();
 const row=await store.saveMap('key','token',patch.answers,patch.extraction,r.map);
 const request=await store.requestReport(row.id,'test@example.com','Test');
 const worker=startWorker(store,{outline:async()=>evidencePlan(patch.extraction),edit:async()=>{throw Error('editor unavailable');}},{});
 try{await worker.tick('report','test');}finally{await worker.stop();}
 const saved=store.reports.get(request.id);
 assert.equal(saved.state,'generated');
 assert.ok(saved.report.sections.outline[0].text.startsWith('['));
 assert.deepEqual(store.jobs.map(j=>j.kind),['email','sheet']);
});
