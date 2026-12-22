import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PARTS,QUESTIONS,blankAnswers} from '../public/mapper.js';
import {normalizeAnswers,decide,LAYER} from '../src/rules.js';
import {validateExtraction,validatePlan} from '../src/ai.js';
import {decorateMap,buildReport,catalog,reportHtml,reportSections} from '../src/reports.js';
import {estimate} from '../public/pricing.js';
import {patch,pen,patchPlan} from './fixtures.js';
test('validates all seven answers and rejects contradictory, duplicate or unknown choices',()=>{
 assert.deepEqual(normalizeAnswers(patch.answers),patch.answers);
 for(const a of [blankAnswers(),{...patch.answers,q5:['Nothing yet','Brochure']},{...patch.answers,q4:['bad']},{...patch.answers,q2:'unknown'},{...patch.answers,q1:' '.repeat(10)},{...patch.answers,q4:[...patch.answers.q4,patch.answers.q4[0]]},{...patch.answers,q7:'x'.repeat(1501)}])assert.throws(()=>normalizeAnswers(a));
});
test('heart patch reproduces brief diagnosis, missing layer, scenes and format',()=>{
 const m=decorateMap(decide(patch.answers,validateExtraction(patch.extraction,patch.answers)));
 assert.equal(m.main,'False Certainty');assert.deepEqual(m.missing,['What happens']);assert.match(m.verdict,/brochure and deck list the steps/);assert.equal(m.style,'3D');assert.equal(m.minutes,2);assert.equal(m.detail,'Standard');assert.equal(m.client,'UV Smart');assert.equal(m.secondary,null);
 assert.deepEqual(m.sceneData.map(s=>s.missing),[true,false,false,false,true]);assert.equal(m.sceneData[3].tag,"Your brochure and deck don't show this");assert.equal(m.sceneData[0].tag,null);assert.deepEqual([m.price.low,m.price.high],[9540,14800]);
 assert.equal(JSON.stringify(m).includes('chest'),false);assert.equal(JSON.stringify(m).includes('continuously'),false);
});
test('pen preserves misconception without inventing correct dose timing or instructions',()=>{
 const m=decide(pen.answers,validateExtraction(pen.extraction,pen.answers));
 assert.equal(m.main,'Transfer Failure');assert.equal(m.style,'3D');assert.equal(m.minutes,3);assert.equal(m.client,"ExEm Women's Health");assert.equal(m.sceneData[3].missing,false);assert.match(m.sceneData[3].text,/^Slow down here\. People often say or think: “Patients think/);assert.equal(m.sceneData[4].missing,true);assert.equal(m.sceneData[4].tag,null);assert.equal(m.described['Why it matters'],'');
 assert.equal(m.sceneData[2].text.includes('wait'),false);
});
test('first-match priority: training before static verdict, 3D before patient style, secondary order',()=>{
 const a={...patch.answers,q2:QUESTIONS[1].options[1],q4:[...QUESTIONS[3].options]};assert.equal(decide(a,patch.extraction).secondary,'Transfer Failure');
 const b={...a,q3:'Training people to use it'};assert.equal(decide(b,patch.extraction).secondary,'Concept Fragmentation');
 assert.equal(decide({...patch.answers,q3:'Patient information'},patch.extraction).style,'3D');
});
test('animation takes precedence over medium limitations; fallback uses Q1 only',()=>{
 const a={...patch.answers,q5:['Brochure','Animation','Filmed video']};const m=decide(a,patch.extraction);assert.deepEqual(m.missing,['Why it matters']);assert.equal(m.sceneData.some(s=>s.tag),false);
 const extra={facts:[...patch.extraction.facts,{id:'app',question:'q7',quote:'A wearable patch',part:'Why it matters',role:'difference'}]};
 assert.deepEqual(decide(a,extra).missing,['Why it matters']);
});
test('all verdict rows including no missing layer are deterministic',()=>{
 const full={facts:PARTS.map((part,i)=>({id:'f'+i,question:'q1',quote:'A wearable patch',part,role:'description'}))};
 assert.match(decide({...patch.answers,q5:['Animation']},full).verdict,/all four parts/);
 assert.match(decide({...patch.answers,q5:['Nothing yet']},patch.extraction).verdict,/starting fresh/);
 assert.match(decide({...patch.answers,q5:['Filmed video']},patch.extraction).verdict,/inside the body/);
 assert.match(decide({...patch.answers,q5:['Animation']},{facts:[]}).verdict,/full picture/);
});
test('rejects fabricated quotes, duplicated IDs, misconception-as-fact and missing outline layers',()=>{
 for(const e of [{facts:[{...patch.extraction.facts[0],quote:'FDA approved'}]},{facts:[patch.extraction.facts[0],patch.extraction.facts[0]]},{facts:[{...pen.extraction.facts[3],role:'description'}]}])assert.throws(()=>validateExtraction(e,pen.answers));
 assert.throws(()=>validatePlan({scenes:patchPlan.scenes.map(s=>({...s,part:'What happens'}))},patch.extraction));
 assert.throws(()=>validatePlan({scenes:patchPlan.scenes.map((s,i)=>i===0?{...s,factIds:['device']}:s)},patch.extraction));
 assert.equal(validatePlan(patchPlan,patch.extraction),patchPlan);
});
test('report has nine sections, starts Application, covers every layer, preserves placeholders and source IDs',()=>{
 const m=decorateMap(decide(patch.answers,patch.extraction));const r=buildReport(patch.answers,m,patch.extraction,patchPlan);
 assert.equal(reportSections(r).length,9);assert.equal(r.sections.outline[0].layer,'Application');assert.equal(new Set(r.sections.outline.map(s=>s.layer)).size,4);
 assert.ok(r.sections.questions.some(q=>q.includes('claims are approved')));
 assert.ok(r.sections.questions.some(q=>/take away/.test(q)));assert.ok(!r.sections.questions.some(q=>/Scene \d+:/.test(q)));
 assert.equal(r.sections.problem.research,catalog.concepts['False Certainty'].research);assert.equal(r.sections.client.name,'UV Smart');assert.equal(r.sections.client.page,20);
 assert.equal(LAYER['What it is'],'System');assert.equal(LAYER['How it connects'],'Structure');
});
test('price matches public calculator formula for every supported style/tier/length',()=>{
 assert.deepEqual([estimate('3D','Standard',2).low,estimate('3D','Standard',2).high],[9540,14800]);
 assert.deepEqual([estimate('2D character','Standard',3).low,estimate('2D character','Standard',3).high],[6210,7800]);
 assert.equal(estimate('Motion graphics','Premium',1).low,3770);
 assert.throws(()=>estimate('bogus','Standard',2));assert.throws(()=>estimate('3D','Standard',1.5));
});
test('all audience, purpose and material combinations remain consistent',()=>{
 for(const q2 of QUESTIONS[1].options)for(const q3 of QUESTIONS[2].options)for(const q5 of QUESTIONS[4].options){const m=decide({...patch.answers,q2,q3,q5:[q5]},patch.extraction);assert.equal(m.scenes.length,5);assert.ok(m.missing.length<=2);assert.equal(m.client,['Investors','Procurement or hospital management'].includes(q2)?'Cargoful':q2==='Patients'?"ExEm Women's Health":'UV Smart');assert.equal(m.detail,['Fundraising','A launch or trade show'].includes(q3)?'Premium':'Standard');}
});
test('email escapes both user and model-sourced text',()=>{
 const m=decorateMap(decide(patch.answers,patch.extraction));const r=buildReport({...patch.answers,q1:'<img src=x onerror=alert(1)>'},m,patch.extraction,patchPlan);r.sections.layers[0].text=r.answers.q1;const html=reportHtml(r,'<script>bad</script>','https://example.com');assert.ok(html.includes('&lt;img'));assert.equal(html.includes('<script>'),false);
});
test('the client case follows the device topic first, then the audience',()=>{
 const client=(q1,q2='Doctors or surgeons')=>decide({...patch.answers,q1,q2},patch.extraction).client;
 for(const q2 of ['Doctors or surgeons','Investors','Patients'])assert.equal(client('The da Vinci Surgical System lets surgeons perform minimally invasive procedures with robotic arms.',q2),'Prof. Manish Chand');
 assert.equal(client('A foam that checks the fallopian tubes.'),"ExEm Women's Health");
 assert.equal(client('A cabinet that disinfects ENT scopes with UV-C light.','Investors'),'UV Smart');
 assert.equal(client(patch.answers.q1),'UV Smart');
 assert.equal(client('A rehabilitation robot for the hand.','Patients'),"ExEm Women's Health",'a robot alone is not surgery');
});
test('training verdict puts patients at home and everyone else in a ward or clinic',()=>{
 for(const q2 of QUESTIONS[1].options)assert.match(decide({...pen.answers,q2},pen.extraction).verdict,q2==='Patients'?/need to see it at home\.$/:/need to see it in a real ward or clinic\.$/);
});
