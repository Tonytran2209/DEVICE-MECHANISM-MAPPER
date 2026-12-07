import test from 'node:test';
import assert from 'node:assert/strict';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportText,reportHtml,escapeHtml} from '../src/reports.js';
import {customerReport,publicMap} from '../src/customer-report.js';
import {evidencePlan} from '../src/report-plan.js';
import {gapQuestions} from '../src/narrative.js';
import {applyEditorial} from '../src/editorial.js';
import {patch,pen,patchPlan} from './fixtures.js';

for(const mode of ['accepted','rejected','number','unknown','invalid-review'])test('narrative repair: '+mode,async()=>{
 const target=mode==='unknown'?'layer-3':'story-2';
 const ai=new OpenAI();
 let repairReviewed=false;
 ai.structured=async(name,schema,instructions,input)=>{
  if(name==='device_outline')assert.fail('Full outline ran before email.');
  if(name==='device_editorial_narrative'){
   const item=s=>({text:s.text,proposal:'Proposed visual: Show the confirmed connection.',confirmation:s.confirmation||'',question:s.question||''});
   return {layers:input.base.layers.map(l=>({text:l.text})),story:input.base.story.map(item)};
  }
  if(name==='device_editorial_narrative_review')return {accepted:input.fields.filter(f=>f.id!==target).map(f=>f.id),rejected:[{id:target,reason:'Rewrite this field.'}]};
  if(name==='device_editorial_narrative_repair')return {fields:[{id:target,value:{text:mode==='number'?'Data arrives after 30 days.':mode==='unknown'?'A doctor diagnoses a patient.':'A diagram links the data to the cardiologist.',proposal:'Show the data connection.',confirmation:'',question:''}}]};
  assert.equal(name,'device_editorial_narrative_repair_review');
  repairReviewed=true;
  return mode==='invalid-review'?{approved:true}:{accepted:mode==='rejected'?[]:[target],rejected:mode==='rejected'?[{id:target,reason:'Still unsupported.'}]:[]};
 };
 const map=await ai.summary(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction);
 assert.equal(repairReviewed,true);
 assert.equal(map.sceneData[0].guidance,'Add the moment doctors reach for your device. This is usually what convinces them.');
 if(mode==='accepted'){
  assert.equal(map.sceneData[2].text,'A diagram links the data to the cardiologist.');
  assert.match(map.sceneData[2].proposal,/^Proposed/);
  assert.equal(map.summary.quality.status,'reviewed');
 }else{
  assert.equal(map.summary.quality.status,'partial');
  assert.equal(map.sceneData[2].text,'sends the data to the cardiologist');
 }
 assert.ok(map.summary.layers[3].text.startsWith('['));
 assert.equal(map.summary.outline,undefined);
 assert.equal(map.narrative,undefined);
 assert.ok(!JSON.stringify(map).includes('30 days'));
 const report=buildReport(patch.answers,map,patch.extraction,evidencePlan(patch.extraction));
 assert.equal(report.sections.outline.length,8);
 assert.ok(report.sections.questions.some(q=>/claims.*approved/i.test(q)));
});

test('unknown scenes retain linked questions even when generated confirmation fields are empty',()=>{
 const questions=gapQuestions([
  {number:1,title:'Why it matters',text:'[The intended setting]',confirmation:'',question:''},
  {number:4,title:'What happens',text:'[The approved response]',confirmation:'The approved response',question:'What should users do?'},
  {number:5,title:'What happens',text:'[The approved response]',confirmation:'The approved response',question:'What should users do?'}
 ],['How does the device connect?','What should users do?','Which claims are approved?']);
 assert.deepEqual(questions[0].scenes,[1]);
 assert.deepEqual(questions[1].scenes,[4,5]);
 assert.ok(questions.some(q=>q.text==='How does the device connect?'));
 assert.equal(questions.filter(q=>q.text==='What should users do?').length,1);
});

test('editor cannot drop required questions for unknowns, process, misunderstanding or claims',()=>{
 const map=decorateMap(decide(pen.answers,pen.extraction));
 const report=buildReport(pen.answers,map,pen.extraction,evidencePlan(pen.extraction));
 const draft={scenario:report.sections.problem.scenario,advice:'Show the confirmed steps.',scenes:report.sections.outline.map(({number,text,direction})=>({number,text,direction})),questions:Array.from({length:5},(_,i)=>'New question '+i+'?')};
 const edited=applyEditorial(report,draft);
 for(const q of report.sections.questions)assert.ok(edited.sections.questions.includes(q));
 for(const scene of edited.sections.outline.filter(s=>s.text.startsWith('[')))assert.ok(edited.sections.questions.includes(scene.question));
 assert.ok(edited.sections.questions.some(q=>/reported misunderstanding/.test(q)));
 assert.ok(edited.sections.questions.some(q=>/components.*connect/.test(q)));
});

test('prototype cases reach the map, report, email and TXT without private library content',()=>{
 for(const [audience,name] of [['Doctors or surgeons','UV Smart'],['Patients',"ExEm Women's Health"],['Investors','Cargoful'],['Procurement or hospital management','Cargoful']]){
  const answers={...patch.answers,q2:audience};
  const map=decorateMap(decide(answers,patch.extraction));
  const report=buildReport(answers,map,patch.extraction,evidencePlan(patch.extraction));
  const safe=customerReport(report);
  assert.equal(map.client,name);
  assert.equal(publicMap(map).caseSummary.name,name);
  assert.equal(safe.sections.client.name,name);
  assert.ok(safe.sections.client.made);
  assert.ok(safe.sections.client.url);
  assert.ok(reportText(report).includes(name));
  assert.ok(reportHtml(report).includes(escapeHtml(name)));
  assert.deepEqual(customerReport(safe),safe);
  assert.ok(!/Medical Device Map\.html|sourceHashes|\.md|factIds/.test(JSON.stringify(safe)));
  if(name==="ExEm Women's Health")assert.equal(safe.sections.client.quote,undefined);
 }
 const report=buildReport(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction,patchPlan);
 report.sections.client={name:'Vocareum',approved:true};
 assert.equal(customerReport(report).sections.client.name,'Vocareum');
 report.sections.client={name:'__proto__',approved:true};
 assert.equal(customerReport(report).sections.client,null);
});

test('locked frames keep differences in their evidence layer and exclude unsupported prototype claims',()=>{
 const answers={...patch.answers,q7:'A lighter, reusable housing.'};
 const extraction={facts:[...patch.extraction.facts,{id:'difference',question:'q7',quote:answers.q7,part:'What it is',role:'difference'}]};
 const report=buildReport(answers,decorateMap(decide(answers,extraction)),extraction,evidencePlan(extraction));
 const closing=report.sections.outline.at(-2);
 assert.equal(closing.part,'What it is');
 assert.deepEqual(closing.factIds,['difference']);
 assert.equal(report.sections.outline[1].factIds.includes('difference'),false);
 assert.ok(!/chest|continuously|reviews the data/i.test(reportText(report)));
 assert.match(report.sections.outline[3].direction,/14 days.*timeline/);
 const shuffled={facts:[...extraction.facts].reverse()};
 const reordered=buildReport(answers,decorateMap(decide(answers,shuffled)),shuffled,evidencePlan(shuffled));
 assert.deepEqual(reordered.sections.outline.slice(3,5).map(s=>s.factIds),[['record'],['send']]);
 const training=buildReport(pen.answers,decorateMap(decide(pen.answers,pen.extraction)),pen.extraction,evidencePlan(pen.extraction));
 assert.equal(training.sections.outline.length,7);
 assert.equal(training.sections.outline.at(-2).title,'If something goes wrong');
 assert.ok(training.sections.outline.at(-2).text.startsWith('['));
 assert.ok(training.sections.outline.at(-1).text.startsWith('['));
 assert.ok(!training.sections.outline.some(s=>s.factIds.includes('misunderstanding')));
 assert.deepEqual([training.sections.format.price.low,training.sections.format.price.high],[13310,21200]);
});
