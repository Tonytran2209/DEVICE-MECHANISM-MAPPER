import assert from 'node:assert/strict';
import {OpenAI} from '../src/ai.js';
import {Store} from '../src/store.js';
import {normalizeAnswers} from '../src/rules.js';
import {buildReport} from '../src/reports.js';
import {applyEditorial} from '../src/editorial.js';
const patch={q1:'A wearable patch that records heart rhythm for 14 days and sends the data to the cardiologist.',q2:'Doctors or surgeons',q3:'Sales meetings and reps',q4:['What it does inside the body','The results or data it produces'],q5:['Brochure','Slide deck'],q6:'',q7:''};
const pen={q1:'A reusable insulin pen that allows patients to select a prescribed dose and administer insulin through a subcutaneous injection.',q2:'Patients',q3:'Training people to use it',q4:['How it works inside the device'],q5:['Brochure','Filmed video'],q6:'Patients think pressing the injection button means the full dose has been delivered immediately.',q7:'A large dose display and a dose confirmation mechanism.'};
const store=new Store(process.env.DATABASE_URL),ai=new OpenAI();
try{
 await store.ready();
 for(const [name,input] of [['patch',patch],['pen',pen]]){
  const started=Date.now(),answers=normalizeAnswers(input);
  const {extraction,result:map}=await ai.analyze(answers,AbortSignal.timeout(45000));
  assert.equal(map.summary.version,2);
  assert.equal(map.main,name==='patch'?'False Certainty':'Transfer Failure');assert.equal(map.style,'3D');
  if(name==='patch'){assert.deepEqual(map.missing,['What happens']);assert.ok(map.described['What happens']);assert.ok(map.described['How it connects']);assert.equal(map.described['Why it matters'],'');}
  else{assert.equal(map.sceneData[3].missing,false);assert.equal(map.sceneData[4].missing,true);}
  const base=buildReport(answers,map,extraction,map.summary.plan);
  const report=applyEditorial(base,await ai.edit(base,extraction,AbortSignal.timeout(60000)));
  for(const scene of base.sections.outline.filter(s=>s.locked)){assert.equal(report.sections.outline[scene.number-1].text,scene.text);assert.equal(report.sections.outline[scene.number-1].direction,scene.direction);}
  assert.equal(report.sections.outline[0].layer,'Application');assert.equal(new Set(report.sections.outline.map(s=>s.layer)).size,4);
  console.log(JSON.stringify({case:name,facts:extraction.facts.length,missing:map.missing,scenes:report.sections.outline.length,price:map.price,summaryQuality:map.summary.quality.status,durationMs:Date.now()-started,verified:true}));
 }
 console.log('Live AI and database checks passed. No emails sent.');
}finally{await store.close();}
