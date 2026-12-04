import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patch,pen} from './fixtures.js';
import {decide,normalizeAnswers} from '../src/rules.js';
import {decorateMap,buildReport} from '../src/reports.js';
import {evidencePlan} from '../src/report-plan.js';
const examples=JSON.parse(readFileSync(new URL('./prototype-examples.json',import.meta.url)));
for(const [key,fixture] of Object.entries({patch,pen}))test('prototype '+key+' matches exact input and core recommendations',()=>{
 const e=examples[key],input=normalizeAnswers(e.input);
 assert.deepEqual(input,fixture.answers);
 const map=decide(input,fixture.extraction);
 for(const k of ['main','verdict','missing','style','detail','minutes','requirements'])assert.deepEqual(map[k],e[k],k);
 const report=buildReport(input,decorateMap(map),fixture.extraction,evidencePlan(fixture.extraction));
 assert.equal(Object.keys(report.sections).length,9);
 const order={'What it is':0,'How it connects':1,'What happens':2,'Why it matters':3};
 const middle=report.sections.outline.slice(1).map(s=>order[s.part]);
 assert.deepEqual(middle,[...middle].sort((a,b)=>a-b));
 assert.equal(report.sections.outline.length,key==='pen'?7:8);
 assert.deepEqual(report.sections.layers.filter(l=>l.priority).map(l=>l.part),['What happens']);
 assert.deepEqual(report.sections.layers.filter(l=>l.materialStatus.startsWith('Likely')).map(l=>l.part),key==='pen'?['What it is','What happens']:['What happens']);
 if(key==='pen'){
  assert.ok(report.sections.outline.some(s=>s.title==='If something goes wrong'&&s.text.startsWith('[')));
  assert.ok(!report.sections.outline.some(s=>s.factIds.includes('misunderstanding')));
 }
});
