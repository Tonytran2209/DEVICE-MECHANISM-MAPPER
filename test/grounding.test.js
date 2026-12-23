import test from 'node:test';
import assert from 'node:assert/strict';
import {OpenAI,applyReportDraft} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {buildReport,decorateMap,reportText} from '../src/reports.js';
import {classifyEvidence} from '../src/evidence.js';
import {evidencePlan} from '../src/report-plan.js';
import {clinicalQuestions} from '../src/storyboard.js';
import {adviceStrangers,coversFacts,groundedFact,groundedStep,questionStrangers} from '../src/grounding.js';
import {patch,pen} from './fixtures.js';

const UNKNOWN='[Not described yet]';
async function analyze(answers,facts,change){
 const ai=new OpenAI({OPENAI_API_KEY:'test',OPENAI_MODEL:'test'});
 const map=decide(answers,{facts});
 const summary={device:'',layers:Object.values(map.described).map(text=>({text:text||UNKNOWN})),story:map.sceneData.map(s=>({text:s.missing?UNKNOWN:s.text})),works:''};
 change(summary);
 ai.structured=async()=>({facts:facts.map(f=>({see:'',...f})),summary});
 return ai.analyze(answers);
}
const reportFor=(answers,{result,extraction})=>buildReport(answers,result,extraction,result.summary.plan);

test('details the user never gave cannot reach the map or the report',async()=>{
 const answers={...patch.answers,q6:'They think it lasts 30 days.'};
 const inventions=['An FDA-cleared waterproof patch worn on the chest.','The patch sends the data to the cardiologist over Bluetooth.','The patch detects ninety percent of arrhythmias.','The patch records heart rhythm for 30 days.'];
 const out=await analyze(answers,patch.extraction.facts,s=>{
  s.story[1].text=s.layers[0].text=inventions[0];s.story[2].text=s.layers[1].text=inventions[1];s.story[3].text=inventions[2];s.layers[2].text=inventions[3];
  s.works='Studies show doctors prefer animation. Harvard research proves it works better.';
 });
 const report=reportFor(answers,out);
 const drafted=applyReportDraft(report,{scenes:report.sections.outline.map(s=>({number:s.number,text:'The patch alerts an ambulance automatically'})),confirms:[],questions:Array.from({length:6},(_,i)=>({text:`Which Bluetooth range does version ${i} need?`,covers:[i+1]}))});
 const shown=JSON.stringify(out.result.sceneData)+JSON.stringify(out.result.summary.layers)+reportText(drafted);
 assert.ok(!/FDA|waterproof|chest|Bluetooth|ninety|30 days|Harvard|Studies|ambulance/i.test(shown));
 assert.equal(out.result.sceneData[3].text,'records heart rhythm for 14 days; sends the data to the cardiologist');
});

test('Q6 never reaches the closing card, which keeps the Q7 difference',async()=>{
 const answers={...patch.answers,q1:'A leadless pacemaker implanted by cardiologists.',q6:'Hard to retrieve',q7:'It has no leads.'};
 const facts=[{id:'a',question:'q1',quote:'A leadless pacemaker',part:'What it is',role:'description'},{id:'b',question:'q7',quote:'It has no leads',part:'What it is',role:'difference'}];
 for(const text of ['The pacemaker, with retrieval marked as hard.','The pacemaker shown with leads.']){
  const {result}=await analyze(answers,facts,s=>{s.story[4].text=text;});
  assert.equal(result.sceneData[4].text,'It has no leads.');
 }
 const {result}=await analyze(answers,facts,s=>{s.story[4].text='The pacemaker, shown with no leads.';});
 assert.equal(result.sceneData[4].text,'The pacemaker, shown with no leads.');
});

test('a general Q6 is never pinned on a component the user did not name',async()=>{
 const answers={...pen.answers,q1:'A surgical system. The surgeon operates via the Surgeon Console.',q2:'Doctors or surgeons',q6:'Hard to use',q7:''};
 const facts=[{id:'a',question:'q1',quote:'A surgical system',part:'What it is',role:'description'},{id:'b',question:'q1',quote:'The surgeon operates via the Surgeon Console',part:'What happens',role:'description'}];
 const pinned=await analyze(answers,facts,s=>{s.story[3].text='Close-up held on the surgeon operating via the Surgeon Console, the part people find hard to use.';});
 assert.ok(!/Console/.test(pinned.result.sceneData[3].text));assert.match(pinned.result.sceneData[3].text,/Hard to use/);
 const line='Close-up held on the device in use, which people find hard to use.';
 const whole=await analyze(answers,facts,s=>{s.story[3].text=line;});
 assert.equal(whole.result.sceneData[3].text,line);
 assert.equal(groundedStep('The full dose has been delivered immediately.',pen.answers),false);
});

test('every supplied step survives, and the mistake is an extra scene',async()=>{
 const line='Close-up held on the moment after the injection button is pressed, where patients often go wrong.';
 const out=await analyze(pen.answers,pen.extraction.facts,s=>{s.story[3].text=line;s.story[2].text='A patient selects a prescribed dose.';});
 assert.match(out.result.sceneData[2].text,/administer insulin/);
 const report=reportFor(pen.answers,out),number=report.sections.outline.find(s=>/administer/.test(s.text)).number;
 const drafted=applyReportDraft(report,{scenes:[{number,text:line}],confirms:[],questions:[]}).sections.outline;
 assert.ok(drafted.some(s=>/select a prescribed dose/.test(s.text)));
 assert.match(drafted[number-1].text,/administer insulin through a subcutaneous injection/);
 assert.equal(drafted.find(s=>s.title==='The step people get wrong').text,line);
 assert.equal(coversFacts('The patch records heart rhythm.','records heart rhythm for 14 days'),false);
 assert.equal(coversFacts('The patch records data.','does not record data'),false);
});

test('the situation in part 3 is the fixed template that fits the diagnosis',()=>{
 for(const [fixture,pattern] of [[pen,/^Picture a patient a week after training\. .*goes wrong\.$/],[patch,/^Think of the last time a doctor sat through your pitch\./]]){
  const report=buildReport(fixture.answers,decorateMap(decide(fixture.answers,fixture.extraction)),fixture.extraction,evidencePlan(fixture.extraction));
  const drafted=applyReportDraft(report,{scenario:'At home, a patient cannot explain the pen.',scenes:[],confirms:[],questions:[]});
  assert.match(drafted.sections.problem.scenario,pattern);
 }
});

test('a scene without evidence still has a picture and one marked unknown',()=>{
 for(const fixture of [patch,pen]){
  const report=buildReport(fixture.answers,decorateMap(decide(fixture.answers,fixture.extraction)),fixture.extraction,evidencePlan(fixture.extraction));
  const open=report.sections.outline.filter(s=>s.confirmation);
  assert.ok(open.length);
  for(const s of open){assert.match(s.text,/\[[^\]]+\]/);assert.ok(s.text.replace(/\[[^\]]+\]/,'').trim().split(/\s+/).length>=4,s.text);assert.ok(s.question);}
 }
});

test('ordinary wording built from the answers is accepted',()=>{
 for(const [answers,line] of [
  [patch.answers,'The wearable patch, the heart’s rhythm, its data and the cardiologist, shown as one system.'],
  [patch.answers,'The recorded data travels from the patch to the cardiologist.'],
  [pen.answers,'A patient selects the prescribed dose, then administers insulin with a subcutaneous injection.']
 ])assert.equal(groundedFact(line,answers),true,line);
 assert.equal(adviceStrangers('Patients act on what they have seen happen in a moment like theirs. Show a patient selecting the dose, then administering insulin. Slow down at the moment after the button is pressed.',pen.answers,'').length===0,true);
 assert.equal(adviceStrangers('Slow down when the button is pressed: the dose is not finished.',pen.answers,'').length===0,false);
});

test('the line for the step people get wrong does not repeat how Q6 begins',()=>{
 for(const q6 of ['People think it lasts 30 days.','They say it hurts.','Hard to use']){
  const text=decide({...pen.answers,q6},pen.extraction).sceneData[3].text;
  assert.equal(text,`Slow down here. What goes wrong: “${q6.replace(/\.$/,'')}”`);
 }
});

test('rule-based questions name the recipient and the material the user chose',()=>{
 const ask=(base,change={})=>{const answers={...base.answers,...change};return clinicalQuestions(answers,decide(answers,base.extraction),[]).join(' ');};
 assert.match(ask(patch),/How and when does the data reach the cardiologist, and what do they see\?/);
 assert.match(ask(patch),/in sales material\?/);
 assert.match(ask(patch,{q1:'A patch that sends data to a phone.'}),/the data reach its recipient/);
 assert.doesNotMatch(ask(patch,{q1:'A leadless pacemaker implanted by cardiologists.'}),/\bdata\b/);
 assert.match(ask(patch,{q1:'A pacemaker implanted by cardiologists. It sends data to a phone.'}),/the data reach its recipient/);
 assert.match(ask(patch,{q3:'Fundraising'}),/in presentation material\?/);
 assert.match(ask(pen),/in patient training material\?/);
});

test('the introduction may leave out the Q7 difference but never reverse it',async()=>{
 const answers={...patch.answers,q1:'A leadless pacemaker implanted by cardiologists.',q6:'',q7:'It has no leads.'};
 const facts=[{id:'a',question:'q1',quote:'A leadless pacemaker',part:'What it is',role:'description'},{id:'b',question:'q7',quote:'It has no leads',part:'What it is',role:'difference'}];
 const intro=async text=>(await analyze(answers,facts,s=>{s.story[1].text=s.layers[0].text=text;})).result.sceneData[1].text;
 const line='The leadless pacemaker and cardiologists, shown as one system.';
 assert.equal(await intro(line),line);
 const reversed='The pacemaker with leads and cardiologists, shown as one system.';
 assert.notEqual(await intro(reversed),reversed);
 const own=[{id:'a',question:'q1',quote:'A pacemaker with no wires',part:'What it is',role:'description'}];
 const dropped='The pacemaker with wires, shown as one system.';
 const {result}=await analyze({...answers,q1:'A pacemaker with no wires.',q7:''},own,s=>{s.story[1].text=s.layers[0].text=dropped;});
 assert.notEqual(result.sceneData[1].text,dropped);
});

test('a rejected "what works" paragraph still names the steps the user described and is logged',async t=>{
 const logged=[];t.mock.method(console,'warn',line=>logged.push(JSON.parse(line)));
 const advice=async(base,works)=>{const out=await analyze(base.answers,base.extraction.facts,s=>{s.works=works;});return reportFor(base.answers,out).sections.works.editorialAdvice;};
 const text=await advice(patch,'Doctors remember what they have seen work. Show the Bluetooth link.');
 assert.match(text,/records heart rhythm for 14 days/);
 assert.match(text,/sends the data to the cardiologist/);
 assert.doesNotMatch(text,/Bluetooth/);
 assert.deepEqual(logged.find(l=>l.id==='works')?.words,['bluetooth']);
 assert.match(await advice(pen,''),/administer insulin through a subcutaneous injection\. Slow down/);
});

test('irregular forms of the words the user wrote are accepted, other words are not',async()=>{
 const line='Heart rhythm recorded for 14 days, then the data sent to the cardiologist.';
 assert.equal(groundedFact(line,patch.answers),true);
 assert.equal(coversFacts(line,'records heart rhythm for 14 days; sends the data to the cardiologist'),true);
 assert.equal(groundedFact('The patch worn on the arm.',{...patch.answers,q1:'Patients wear a patch on the arm.'}),true);
 for(const invented of ['The patch worn by the cardiologist.','The data transmitted to the cardiologist.','The data kept for 14 days.'])assert.equal(groundedFact(invented,patch.answers),false,invented);
 const works='Doctors remember what they have seen work. Show the patch, then heart rhythm recorded for 14 days and the data sent to the cardiologist.';
 const out=await analyze(patch.answers,patch.extraction.facts,s=>{s.works=works;});
 assert.equal(out.result.summary.works,works);
});

test('the log says why each question the model wrote was turned down',async t=>{
 const out=await analyze(pen.answers,pen.extraction.facts,()=>{});
 const report=reportFor(pen.answers,out),logged=[];
 t.mock.method(console,'log',line=>logged.push(JSON.parse(line)));
 const drafted=applyReportDraft(report,{scenes:[],confirms:[],questions:['When is the full dose delivered?','When is the full dose delivered? Please confirm any timing.','Which Bluetooth range does the pen need?'].map((text,i)=>({text,covers:[i+1]}))});
 assert.deepEqual(logged,[{event:'report_questions_checked',written:3,accepted:1,filled:report.sections.questions.length-1,rejected:[{reason:'no_question_mark',words:['pleas']},{reason:'ungrounded',words:['bluetooth','rang']}]}]);
 assert.deepEqual(drafted.sections.questions,['When is the full dose delivered?',...report.sections.questions.slice(1)]);
});

test('one rejected question no longer throws away the good ones',async()=>{
 const report=reportFor(pen.answers,await analyze(pen.answers,pen.extraction.facts,()=>{})),rule=report.sections.questions;
 const at=pattern=>rule.findIndex(q=>pattern.test(q))+1;
 const good=[{text:'Where and when do patients use the pen?',covers:[at(/^Where and when/)]},{text:'What does the pen show inside the device after the injection button is pressed?',covers:[at(/really happens/)]},{text:'What is the one sentence patients should repeat after the explainer video?',covers:[]}];
 const bad={text:'Which claims in the brochure and filmed video are used today?',covers:[at(/claims/)]};
 const shown=applyReportDraft(report,{scenes:[],confirms:[],questions:[...good,bad]}).sections.questions;
 for(const q of good)assert.ok(shown.includes(q.text),q.text);
 assert.ok(!shown.some(q=>/brochure|filmed/i.test(q)));
 assert.ok(!shown.includes(rule[good[0].covers[0]-1]));
 assert.ok(shown.includes(rule[bad.covers[0]-1]));
 assert.equal(shown.length,rule.length+1);
});

test('every rule-based question is one plain question about this device',()=>{
 for(const base of [patch,pen])for(const q6 of ['',pen.answers.q6,'Hard to use'])for(const q3 of ['Training people to use it','Fundraising']){
  const answers={...base.answers,q3,q6};
  for(const q of clinicalQuestions(answers,decide(answers,base.extraction),[])){assert.match(q,/^[^?]+\?$/);assert.doesNotMatch(q,/misunderstanding|please|components|outputs connect/i);}
 }
 const thin={...patch.answers,q1:'A pump for nurses.',q3:'Training people to use it',q6:''};
 assert.doesNotMatch(clinicalQuestions(thin,decide(thin,{facts:[]}),[]).join(' '),/confirmation|wait/);
});

test('part 1 restates the description in clean words and never quotes a long answer when the rewrite passes',async()=>{
 const q1="Intuitive's da Vinci Surgical System allows surgeons to perform various minimally invasive procedures with clinically supported precision and accuracy. . The surgeon operates via the Surgeon Console that controls the Patient Cart’s robotic devices, including various surgical instruments and a camera";
 const answers={...patch.answers,q1},facts=[{id:'a',question:'q1',quote:"Intuitive's da Vinci Surgical System",part:'What it is',role:'description'}];
 const opening=async(device,a=answers,f=facts)=>reportFor(a,await analyze(a,f,s=>{s.device=device;})).sections.device.summary.join('\n');
 const good='You described Intuitive’s da Vinci Surgical System, which surgeons use to perform various minimally invasive procedures. The surgeon operates via the Surgeon Console, which controls the Patient Cart’s robotic devices, including surgical instruments and a camera.';
 const text=await opening(good);
 assert.ok(text.startsWith(good+' Your audience is doctors'));
 assert.doesNotMatch(text,/like this|\. \./);
 for(const bad of ['You described an FDA-cleared surgical robot.','You described a system with 4 robotic devices.','The da Vinci Surgical System.','You described the [device].','']){
  const fallback=await opening(bad);
  assert.match(fallback,/^You described your device like this: “Intuitive's da Vinci/);
  assert.doesNotMatch(fallback,/\. \./);
 }
 const wireless={...patch.answers,q1:'Our patch has no wires.'};
 assert.match(await opening('You described a patch with wires.',wireless,[{id:'a',question:'q1',quote:'Our patch has no wires',part:'What it is',role:'description'}]),/no wires/);
});

test('an open point can be made specific but never filled in',async()=>{
 const report=reportFor(patch.answers,await analyze(patch.answers,patch.extraction.facts,()=>{}));
 const first=text=>applyReportDraft(report,{scenes:[],confirms:[{number:1,text}],questions:[]}).sections.outline[0];
 assert.equal(first('When and where doctors choose the patch?').text,'The moment doctors reach for the patch [to confirm: when and where doctors choose the patch]');
 assert.ok(first('when doctors choose the patch').confirmation);
 for(const bad of ['how it sits on the chest','the patch is worn at home','when the alarm sounds','which 30 days are recorded','where [here]'])assert.equal(first(bad).text,report.sections.outline[0].text,bad);
 const drafted=applyReportDraft(report,{scenes:[],confirms:report.sections.outline.map(s=>({number:s.number,text:'when doctors use the patch'})),questions:[]}).sections.outline;
 drafted.forEach((scene,i)=>{if(!report.sections.outline[i].confirmation)assert.equal(scene.text,report.sections.outline[i].text);});
});

test('a visual treatment is free, the facts in it are not',()=>{
 for(const line of ['A timeline grows across 14 days as the patch records heart rhythm.','A close-up on the patch, then a line links its data to the cardiologist.'])assert.equal(groundedFact(line,patch.answers),true,line);
 for(const line of ['A timeline shows 14 days of heart rhythm on the chest.','A close-up on the patch as its battery charges.'])assert.equal(groundedFact(line,patch.answers),false,line);
});

test('an open point that only repeats the scene is dropped, one that adds something stays',async()=>{
 const report=reportFor(pen.answers,await analyze(pen.answers,pen.extraction.facts,()=>{})),outline=report.sections.outline;
 const shown=(pattern,text)=>{const {number}=outline.find(s=>pattern.test(s.text));return applyReportDraft(report,{scenes:[],confirms:[{number,text}],questions:[]}).sections.outline[number-1].text;};
 const original=pattern=>outline.find(s=>pattern.test(s.text)).text;
 for(const [pattern,text] of [[/with the pen \[/,'when is a patient with the pen'],[/links to \[/,'what does the pen link to'],[/should repeat \[/,'what one sentence a patient should repeat']])assert.equal(shown(pattern,text),original(pattern));
 assert.match(shown(/with the pen \[/,'where patients use the pen and how often'),/\[to confirm: where patients use the pen and how often\]$/);
 assert.match(shown(/goes wrong \[/,'which action patients take once the dose has been delivered'),/\[to confirm: which action/);
});

test("the tool's own words never get a question turned down",()=>{
 for(const q of ['What should patients do if something goes wrong?','What happens once the pen has been used?','Which action comes next?'])assert.deepEqual(questionStrangers(q,pen.answers,[]),[],q);
 assert.ok(questionStrangers('What should patients do if the needle breaks?',pen.answers,[]).length);
});

test('a layer that only labels the device falls back to the accepted card line',async()=>{
 const card='The wearable patch and the cardiologist appear as one system.';
 for(const label of ['A wearable patch is the device.','A wearable patch and a cardiologist are part of the system.']){
  const {result}=await analyze(patch.answers,patch.extraction.facts,s=>{s.layers[0].text=label;s.story[1].text=card;});
  assert.equal(result.summary.layers[0].text,card);
 }
});

test('a component named after what it shows or confirms describes how the device connects',async()=>{
 const link={id:'link',question:'q7',quote:'A large dose display and a dose confirmation mechanism.',part:'How it connects',role:'difference'};
 const facts=[...pen.extraction.facts,link];
 const reportWith=async line=>reportFor(pen.answers,await analyze(pen.answers,facts,s=>{s.layers[1].text=line;})).sections;
 const connects=async line=>(await reportWith(line)).layers[1];
 const good='The large dose display shows the selected dose, and the dose confirmation mechanism confirms it.';
 const layer=await connects(good);
 assert.equal(layer.text,good);assert.equal(layer.descriptionStatus,'From your description');
 assert.equal((await reportWith(good)).outline.find(s=>s.title==='How it connects').text,good);
 for(const invented of ['The confirmation mechanism shows when the dose is complete.','The selected dose sets how much insulin the needle releases.'])assert.notEqual((await connects(invented)).text,invented);
 const kept=quote=>classifyEvidence({facts:[{id:'x',question:'q7',quote,part:'How it connects',role:'difference'}]}).facts.length;
 assert.equal(kept('A dose confirmation mechanism'),1);
 for(const quote of ['A large display','A reusable insulin pen','More precise than open surgery'])assert.equal(kept(quote),0,quote);
});
