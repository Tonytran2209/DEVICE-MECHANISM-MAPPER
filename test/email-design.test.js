import test from 'node:test';
import assert from 'node:assert/strict';
import {patch,pen} from './fixtures.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportHtml,reportText,escapeHtml} from '../src/reports.js';
import {evidencePlan} from '../src/report-plan.js';
import {customerReport} from '../src/customer-report.js';
import {reportContent} from '../public/report-content.js';

for(const [name,fixture] of Object.entries({patch,pen}))test(`${name}: email follows the popup chapters, outline table and case-study treatment`,()=>{
 const report=buildReport(fixture.answers,decorateMap(decide(fixture.answers,fixture.extraction)),fixture.extraction,evidencePlan(fixture.extraction));
 const safe=customerReport(report),html=reportHtml(report,'Preview');
 for(const [i,[title]] of reportContent(safe).entries())assert.ok(html.includes(`${i+1}. ${escapeHtml(title)}</h2>`));
 assert.equal(html.split(safe.sections.problem.verdict.replaceAll("'",'&#39;')).length-1,1,'show the verdict only at a glance');
 assert.equal((html.match(/class="outline-row"/g)||[]).length,safe.sections.outline.length,'outline is one table row per scene');
 assert.match(html,/\.stack\{display:block!important;width:100%!important/);
 assert.equal((html.match(/class="stack part-cell"/g)||[]).length,Math.ceil(safe.sections.layers.length/2)*2,'story parts as column cards, two per row');
 assert.equal((html.match(/class="fact"/g)||[]).length,3,'three format facts');
 assert.ok(html.includes('Each question closes a gap in the outline.'));
 assert.ok(html.includes('padding:18px 20px;background:#FFEADA'),'case card uses the device map peach');
 const client=safe.sections.client,plain=reportText(report);
 for(const value of [client.kind,client.problem,client.made,...(client.quote?[client.quote,client.attribution]:[])]){assert.ok(html.includes(escapeHtml(value)),value);assert.ok(plain.includes(value),value);}
 assert.match(html,/<b>The problem:<\/b>[\s\S]*<b>What we made:<\/b>[\s\S]*Read the case study/);
 assert.equal(html.includes('<blockquote'),Boolean(client.quote),'a quote is shown only when the client gave one');
 assert.ok(html.includes('Recommended style'),'format shows the same card as the tool');
 assert.ok(!/download/i.test(html),'no download button');
 assert.ok(html.includes('Every statement in your video is confirmed by your own clinical and regulatory team.'));
 for(const scene of safe.sections.outline){assert.ok(html.includes(`>${scene.number}</td>`));assert.ok(html.includes(scene.title));assert.ok(html.includes(scene.layer));}
});

test('email carries the brief details: estimate button, gap reason, contact link and the Cargoful quote',()=>{
 const html=reportHtml(buildReport(patch.answers,decorateMap(decide(patch.answers,patch.extraction)),patch.extraction,evidencePlan(patch.extraction)),'P','https://mapper.example');
 assert.match(html,/href="https:\/\/flearningstudio\.com\/animation-cost-calculator\/\?style=3d&amp;detail=standard&amp;minutes=\d+&amp;script=1&amp;voice=1"[^>]*>Adjust in the calculator</);
 assert.ok(html.includes(escapeHtml("Static pages can list the steps, but can't show them happening.")));
 assert.match(html,/href="https:\/\/flearningstudio\.com\/contact\/"[^>]*>Tell us more</);
 assert.ok(html.includes('Thanks for mapping your device with us.'));
 assert.ok(html.includes('Custom and polished, right for client-facing content.'));
 assert.ok(html.includes('src="https://mapper.example/assets/clients/uv-smart.png"'),'case shows the client logo');
 assert.ok(html.includes('src="https://mapper.example/assets/style-3d.jpg"'));
 const answers={...patch.answers,q2:'Investors'};
 const investor=reportHtml(buildReport(answers,decorateMap(decide(answers,patch.extraction)),patch.extraction,evidencePlan(patch.extraction)),'P');
 assert.match(investor,/<blockquote[^>]*>“F\.Learning Studio quickly understood our vision/);
});
test('maps saved with the old relative calculator link open the public calculator',async()=>{
 const {publicMap}=await import('../src/customer-report.js');
 assert.equal(publicMap({style:'Motion graphics',detail:'Premium',minutes:3,calculatorUrl:'/calculator?style=Motion+graphics'}).calculatorUrl,'https://flearningstudio.com/animation-cost-calculator/?style=motion_graphic&detail=premium&minutes=3&script=1&voice=1');
});
test('report story parts follow the prototype: highlighted when missing, described when the tool card has a line',()=>{
 for(const answers of [patch.answers,{...patch.answers,q5:['Animation']},{...pen.answers}]){
  const map=decorateMap(decide(answers,patch.extraction)),report=buildReport(answers,map,patch.extraction,evidencePlan(patch.extraction));
  for(const layer of report.sections.layers){
   const card=map.sceneData.find(c=>c.part===layer.part);if(!card)continue;
   assert.equal(layer.priority,map.missing.includes(layer.part),`${layer.part}: highlighted when in map.missing`);
   assert.equal(layer.descriptionStatus==='Tell us more',card.missing,`${layer.part}: missing on the tool and in the report`);
  }
 }
});
