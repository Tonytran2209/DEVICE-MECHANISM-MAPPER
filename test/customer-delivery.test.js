import test from 'node:test';
import assert from 'node:assert/strict';
import {customerReport,publicMap} from '../src/customer-report.js';
import {decorateMap,buildReport,reportText,reportHtml,catalog} from '../src/reports.js';
import {decide} from '../src/rules.js';
import {evidencePlan,retrySeconds} from '../src/report-plan.js';
import {validatePlan} from '../src/ai.js';
import {startWorker} from '../src/worker.js';
import {patch,patchPlan} from './fixtures.js';
test('all customer surfaces exclude private file names, excerpts, provenance and fact IDs including legacy reports',()=>{
 for(const main of Object.keys(catalog.concepts)){
  const map=decorateMap(decide(patch.answers,patch.extraction));map.main=main;
  const internal=buildReport(patch.answers,map,patch.extraction,patchPlan),publicReport=customerReport(internal);
  assert.equal(Object.keys(publicReport.sections).length,9);
  for(const surface of [JSON.stringify(publicReport),reportText(internal),reportHtml(internal),JSON.stringify(publicMap(map))]){
   assert.ok(!/\.md|sourceHashes|sourceSection|sourceId|factIds|UNDERSTANDING FAILURE LIBRARY|knowledgeVersion/.test(surface));
   assert.ok(!surface.includes(catalog.concepts[main].definition));
   assert.ok(!surface.includes(catalog.concepts[main].solution));
   assert.ok(!surface.includes(catalog.cases['UV Smart'].problem));
  }
  assert.deepEqual(customerReport(publicReport),publicReport);
 }
});
test('fallback outline uses only supplied evidence and preserves missing application',()=>{
 const plan=evidencePlan(patch.extraction);assert.equal(validatePlan(plan,patch.extraction),plan);
 assert.equal(plan.scenes.length,6);assert.deepEqual(plan.scenes[0].factIds,[]);
 assert.equal(evidencePlan({facts:[]}).scenes.every(s=>s.factIds.length===0),true);
});
test('slow report lane cannot delay a queued email in another lane',async()=>{
 let release;const pending=new Promise(resolve=>release=resolve);let sent=false;const finished=[];
 const store={async claim(kind){return {id:kind,kind,attempts:1};},async jobData(){return {id:'r',created_at:new Date(),answers:patch.answers,extraction:patch.extraction,result:decorateMap(decide(patch.answers,patch.extraction))};},async complete(job){finished.push(job.kind);},async fail(){assert.fail('Unexpected failure');}};
 const worker=startWorker(store,{outline:async()=>{await pending;return patchPlan;}},{},{sendReport:async()=>{sent=true;return 'provider';},syncSheet:async()=>{}});
 const drafting=worker.tick('report');await worker.tick('email');assert.equal(sent,true);assert.deepEqual(finished,['email']);release();await drafting;await worker.stop();
});
test('email API retries are prompt and independent of slow Sheets retry policy',()=>{
 assert.deepEqual([1,2,3].map(n=>retrySeconds(n,'email')),[5,15,30]);assert.equal(retrySeconds(3,'sheet'),240);
});
