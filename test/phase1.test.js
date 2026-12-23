import test from 'node:test';
import assert from 'node:assert/strict';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportText,reportHtml,escapeHtml} from '../src/reports.js';
import {customerReport,publicMap} from '../src/customer-report.js';
import {evidencePlan} from '../src/report-plan.js';
import {gapQuestions} from '../src/narrative.js';
import {patch,pen,patchPlan} from './fixtures.js';

for(const mode of ['accepted','number','unknown','layer','shifted'])test('summary keeps only fields that pass local checks, with one model call: '+mode,async()=>{
 const ai=new OpenAI();const names=[];
 ai.structured=async(name,schema,instructions,input)=>{
  names.push(name);
  const out={device:'',layers:input.base.layers.map(l=>({text:l.text})),story:input.base.story.map(s=>({text:s.text})),works:'Doctors remember what they have seen work. Show the patch, then the data link to the cardiologist.'};
  if(mode==='accepted')out.story[2].text='A diagram links the data to the cardiologist.';
  if(mode==='number')out.story[2].text='Data arrives after 30 days.';
  if(mode==='unknown')out.layers[3].text='A doctor diagnoses a patient.';
  if(mode==='shifted'){out.layers[0].text='[Not described yet]';out.story[1].text='Why it matters: [Not described yet]';}
  if(mode==='layer'){out.layers[0].text='[Not described yet]';out.story[1].text='The patch, the heart rhythm and the cardiologist shown as one system.';}
  return out;
 };
 const map=await ai.summary(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction);
 assert.deepEqual(names,['device_editorial_narrative']);
 assert.equal(map.sceneData[0].guidance,'Add the moment doctors reach for your device. This is usually what convinces them.');
 if(mode==='accepted'){
  assert.equal(map.sceneData[2].text,'A diagram links the data to the cardiologist.');
  assert.equal(map.summary.quality.status,'reviewed');
 }else if(mode==='shifted'){
  assert.equal(map.summary.layers[0].text,map.described['What it is'],'a labelled or mixed line is never borrowed');
  assert.ok(!map.sceneData[1].text.includes('Why it matters:'));
 }else if(mode==='layer'){
  assert.equal(map.summary.layers[0].text,'The patch, the heart rhythm and the cardiologist shown as one system.','a rejected layer borrows the accepted card line');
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

test('prototype cases reach the map, report, email and TXT without private library content',()=>{
 for(const [audience,name] of [['Doctors or surgeons','UV Smart'],['Patients',"ExEm Women's Health"],['Investors','Cargoful'],['Procurement or hospital management','Cargoful']]){
  const answers={...patch.answers,q2:audience};
  const map=decorateMap(decide(answers,patch.extraction));
  const report=buildReport(answers,map,patch.extraction,evidencePlan(patch.extraction));
  const safe=customerReport(report);
  assert.equal(map.client,name);
  assert.equal(publicMap(map).caseSummary.name,name);
  assert.equal(safe.sections.client.name,name);
  assert.ok(safe.sections.client.summary.startsWith(name));
  assert.match(safe.sections.client.url,/^https:\/\/flearningstudio\.com\/case-study\/.+/);
  assert.ok(reportText(report).includes(name));
  assert.ok(reportHtml(report).includes(escapeHtml(name)));
  assert.deepEqual(customerReport(safe),safe);
  assert.ok(!/Medical Device Map\.html|sourceHashes|\.md|factIds/.test(JSON.stringify(safe)));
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
 assert.equal(training.sections.outline.length,8);
 assert.equal(training.sections.outline.at(-2).title,'If something goes wrong');
 assert.equal(training.sections.outline.at(-2).text,'What to do if something goes wrong [steps to confirm]');
 assert.equal(training.sections.outline.at(-1).text,'The one sentence a patient should repeat [message to confirm]');
 assert.ok(!training.sections.outline.some(s=>s.factIds.includes('misunderstanding')));
 assert.deepEqual([training.sections.format.price.low,training.sections.format.price.high],[13310,21200]);
});
