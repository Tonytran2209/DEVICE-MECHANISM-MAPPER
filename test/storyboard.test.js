import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {OpenAI} from '../src/ai.js';
import {patch,pen,patchPlan} from './fixtures.js';
import {storyboard,clinicalQuestions} from '../src/storyboard.js';
import {decide} from '../src/rules.js';
import {evidencePlan} from '../src/report-plan.js';
test('schema excludes misconception IDs and forbids cross-layer references before generation',async()=>{
 let schema;
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'},async(url,options)=>{
 schema=JSON.parse(options.body).text.format.schema;
 return {ok:true,json:async()=>({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(evidencePlan(pen.extraction))}]}]})};
 });
 await ai.outline(pen.answers,decide(pen.answers,pen.extraction),pen.extraction);
 const check=new Ajv().compile(schema);
 const rich=p=>({...p,scenes:p.scenes.map(s=>({...s,title:s.part,goal:'Introduce this part',unknown:'Confirm details'}))});
 assert.equal(check(rich(evidencePlan(pen.extraction))),true);
 const crossed=rich(evidencePlan(pen.extraction));crossed.scenes[0].factIds=['device'];assert.equal(check(crossed),false);
 const misconception=rich(evidencePlan(pen.extraction));misconception.scenes[3].factIds=['misunderstanding'];assert.equal(check(misconception),false);
});
test('storyboard expands evidence into visual proposals without inventing clinical facts',()=>{
 const map=decide(patch.answers,patch.extraction),scenes=storyboard(patch.answers,map,patch.extraction,patchPlan);
 assert.equal(scenes.length,8);
 assert.ok(scenes.every(s=>s.direction));
 assert.ok(!JSON.stringify(scenes).includes('continuously'));
 assert.ok(scenes[0].text.startsWith('['));
 assert.ok(scenes[5].text.startsWith('['));
 const training=decide(pen.answers,pen.extraction),p=storyboard(pen.answers,training,pen.extraction,evidencePlan(pen.extraction));
 assert.equal(p.length,7);
 assert.ok(p[4].direction.includes('misunderstanding'));
 assert.ok(p[5].text.startsWith('['));
 assert.ok(!p.some(s=>s.text.includes('needle stays')));
 assert.ok(clinicalQuestions(pen.answers,training,p).some(q=>q.includes('confirmation mechanism')));
});
