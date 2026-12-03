import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXAMPLE,QUESTIONS,validAnswers,mapDevice,fullOutline,clinicalQuestions,blankAnswers} from '../public/mapper.js';
test('complete quiz validates, incomplete and contradictory choices fail',()=>{
 assert.equal(validAnswers(EXAMPLE),true);assert.equal(validAnswers(blankAnswers()),false);
 assert.equal(validAnswers({...EXAMPLE,q5:['Nothing yet','Brochure']}),false);
 assert.equal(validAnswers({...EXAMPLE,q2:'unknown'}),false);
});
test('heart patch follows brief format and never invents clinical detail',()=>{
 const r=mapDevice(EXAMPLE);assert.equal(r.main,'False Certainty');assert.equal(r.style,'3D');assert.equal(r.minutes,2);assert.deepEqual(r.missing,['What happens']);assert.match(r.verdict,/brochure and deck list the steps/);assert.equal(r.described['What happens'],'');assert.equal(r.client,'UV Smart');
});
test('training wins diagnosis and internal mechanism wins style',()=>{
 const r=mapDevice({...EXAMPLE,q3:QUESTIONS[2].options[1],q4:[QUESTIONS[3].options[0]]});assert.equal(r.main,'Transfer Failure');assert.equal(r.style,'3D');assert.equal(r.minutes,3);
});
test('animation supersedes static and filmed material limitations',()=>{
 const r=mapDevice({...EXAMPLE,q5:['Animation','Filmed video','Brochure']});assert.equal(r.verdict.includes('video shows the outside'),false);
});
test('report has eight scenes, every layer, placeholders and approved-claims question',()=>{
 const r=mapDevice(EXAMPLE),outline=fullOutline(EXAMPLE,r);assert.equal(outline.length,8);assert.equal(outline[0].layer,'Application');assert.equal(new Set(outline.map(s=>s.layer)).size,4);assert.ok(outline.some(s=>s.text.includes('[')));assert.ok(clinicalQuestions(EXAMPLE,r).some(q=>q.includes('claims are approved')));
});
test('all audience/purpose combinations produce coherent format without undefined',()=>{
 for(const q2 of QUESTIONS[1].options)for(const q3 of QUESTIONS[2].options){const a={...EXAMPLE,q2,q3},r=mapDevice(a);assert.equal(r.scenes.length,5);assert.equal(JSON.stringify(r).includes('undefined'),false);assert.equal(r.detail,['Fundraising','A launch or trade show'].includes(q3)?'Premium':'Standard');}
});
