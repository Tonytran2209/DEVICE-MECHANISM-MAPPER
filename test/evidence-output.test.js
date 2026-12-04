import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {classifyEvidence,evidenceText} from '../src/evidence.js';
import {pen} from './fixtures.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportSections,reportText,reportHtml} from '../src/reports.js';
import {evidencePlan} from '../src/report-plan.js';
import {customerReport} from '../src/customer-report.js';
import {reportContent,formatReportText} from '../public/report-content.js';
test('classification leaves missing context/relationships empty but preserves explicit relationships and use situations',()=>{
 const facts=[
 {id:'a',quote:'allows patients to select a prescribed dose and administer insulin through a subcutaneous injection',part:'Why it matters',role:'description'},
 {id:'b',quote:'select a prescribed dose and administer insulin',part:'How it connects',role:'description'},
 {id:'c',quote:'sends the data to the cardiologist',part:'How it connects',role:'description'},
 {id:'d',quote:'when symptoms come and go',part:'Why it matters',role:'description'},
 {id:'e',quote:'at home before a meal',part:'Why it matters',role:'description'}
 ];
 assert.deepEqual(classifyEvidence({facts}).facts.map(f=>f.id),['c','d','e']);
});
test('deduplication preserves qualifications and emits each Q7 difference once',()=>{
 assert.equal(evidenceText([{quote:'a large display'},{quote:'a large display'},{quote:'a large display and a confirmation mechanism'}]),'a large display and a confirmation mechanism');
 assert.equal(evidenceText([{quote:'does not diagnose'},{quote:'records for 14 days'}]),'does not diagnose; records for 14 days');
 const map=decorateMap(decide(pen.answers,pen.extraction)),r=buildReport(pen.answers,map,pen.extraction,evidencePlan(pen.extraction));
 assert.equal(r.sections.outline[1].text.split(pen.answers.q7.replace(/\.$/,'' )).length-1,1);
});
test('browser preview and download use the same customer-safe report as backend text/email',async()=>{
 const report=buildReport(pen.answers,decorateMap(decide(pen.answers,pen.extraction)),pen.extraction,evidencePlan(pen.extraction)),safe=customerReport(report);
 assert.deepEqual(reportContent(safe),reportSections(report));
 assert.equal(formatReportText(safe),reportText(report));
 let blob,preview;
 const doc={button:{},querySelector(s){return s==='#download'?this.button:{append(el){preview=el.innerHTML}}},createElement(t){return t==='a'?{click(){}}:{innerHTML:''}}};
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),a=source.indexOf('function renderReport('),b=source.indexOf('\nfunction ',a+1);
 const context={document:doc,reportContent,formatReportText,esc:s=>String(s).replaceAll('<','&lt;'),Blob,URL:{createObjectURL(b){blob=b;return 'blob:test'},revokeObjectURL(){}},setTimeout:()=>{}};
 vm.runInNewContext(source.slice(a,b),context);
 context.renderReport(safe);doc.button.onclick();
 assert.equal(await blob.text(),reportText(report));
 for(const scene of safe.sections.outline){assert.ok(preview.includes(scene.title));assert.ok(preview.includes(scene.direction));assert.ok(reportHtml(report).includes(scene.title));}
 assert.ok(!/factIds|sourceHashes|\.md/.test(await blob.text()));
});
test('process clauses split without dropping conditions, uncertainty or negation',()=>{
 const input=quote=>({facts:[{id:'p',quote,part:'What happens',role:'description'}]});
 const split=classifyEvidence(input('allows patients to select a prescribed dose and administer insulin through a subcutaneous injection'));
 assert.deepEqual(split.facts.map(f=>f.quote),['allows patients to select a prescribed dose','administer insulin through a subcutaneous injection']);
 assert.equal(new Set(split.facts.map(f=>f.id)).size,2);
 for(const q of ['Do not select a dose and inject','If instructed, select a dose and inject','It may record and send data'])assert.equal(classifyEvidence(input(q)).facts[0].quote,q);
});
test('bundled or repeated planner evidence becomes distinct process steps in source order',()=>{
 const extraction=classifyEvidence({facts:[
 {id:'d',quote:'A reusable insulin pen',part:'What it is',role:'description'},
 {id:'p',quote:'select a prescribed dose and administer insulin through a subcutaneous injection',part:'What happens',role:'description'}
 ]});
 const map=decorateMap(decide(pen.answers,extraction)),plan=evidencePlan(extraction);
 plan.scenes[3].factIds=[...plan.scenes[4].factIds,...plan.scenes[3].factIds];plan.scenes[4].factIds=[];
 const report=buildReport(pen.answers,map,extraction,plan);
 assert.equal(report.sections.outline[3].text,'select a prescribed dose');
 assert.equal(report.sections.outline[4].text,'administer insulin through a subcutaneous injection');
});
