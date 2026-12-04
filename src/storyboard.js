import {evidenceText} from './evidence.js';
// Visual directions are proposals, never extra device facts or clinical instructions.
export function storyboard(answers,map,extraction,plan){
 const facts=new Map(extraction.facts.map(f=>[f.id,f]));
 const ids=part=>[...new Set(plan.scenes.filter(s=>s.part===part).flatMap(s=>s.factIds))];
 const make=(title,part,factIds,direction,missing)=>({title,part,factIds,text:factIds.length?evidenceText(factIds.map(id=>facts.get(id))):'['+missing+']',direction});
 const seen=new Set();
 const process=plan.scenes.filter(s=>s.part==='What happens').flatMap(s=>s.factIds).filter(id=>{
  const f=facts.get(id);if(f.role==='error_response'||seen.has(f.quote))return false;seen.add(f.quote);return true;
 }).sort((a,b)=>extraction.facts.indexOf(facts.get(a))-extraction.facts.indexOf(facts.get(b)));
 const count=map.training?2:3;
 const steps=Array.from({length:count},(_,i)=>i===count-1?process.slice(i):process.slice(i,i+1));
 const scene=[
 make('Why it matters','Why it matters',ids('Why it matters'),'Open on the audience’s real decision or use situation. Confirm the setting before production.','The situation in which '+map.audience.toLowerCase()+' need this device'),
 make('What it is','What it is',ids('What it is'),'Introduce the device and its confirmed components in one clear view.','The components and people to introduce'),
 make('How it connects','How it connects',ids('How it connects'),'Use a simple connection diagram; confirm locations, links and transmission methods.','The confirmed links between the device, body, people and data'),
 ...steps.map((group,i)=>make('What happens','What happens',group,['Show the first confirmed action.','Show the next action and what changes.','Show the confirmed result and who receives it.'][i],['The first action in the sequence','The next action and its effect','The result and what happens next'][i]))
 ];
 if(map.training){
 if(answers.q6)scene[4].direction+=' Address this stated misunderstanding: “'+answers.q6+'”. Confirm the correct explanation; do not present the misunderstanding as device behavior.';
 const error=extraction.facts.filter(f=>f.role==='error_response').map(f=>f.id);
 scene.push(make('If something goes wrong','What happens',error,'Pause at the sticking point. Show only the response approved by the clinical team.','The approved action if the expected result or confirmation does not appear'));
 }
 if(!map.training)scene.push({title:'What to remember',part:'Why it matters',factIds:[],text:answers.q7||'[Your key difference from the alternatives, supported by approved evidence]',direction:'Show the stated difference at the point where it matters to the audience.'});
 scene.push({title:'What to remember',part:'Why it matters',factIds:[],text:map.training?'[The one approved sentence that corrects the misunderstanding and explains the next action]':'[The one sentence '+map.audience.toLowerCase()+' should repeat to a colleague]',direction:map.training?'End with the confirmed action and completion cue. Do not invent timing or instructions.':'Return to the opening decision and the device’s confirmed difference.'});
 if(map.training&&answers.q7){
 const evidence=scene[1].factIds.map(id=>facts.get(id));
 scene[1].text=evidence.length?evidenceText([...evidence,{quote:answers.q7}]):scene[1].text+' User-stated difference: '+answers.q7;
 }
 return scene.map((s,i)=>({...s,number:i+1}));
}
export function clinicalQuestions(answers,map,outline){
 const text=answers.q1+' '+answers.q7,questions=[];
 const device=/\bpatch\b/i.test(text)?'patch':/\bpen\b/i.test(text)?'pen':'device';
 questions.push(map.training?'Where and when do people use the '+device+', and which setting should the opening scene show?':'When would '+map.audience.toLowerCase()+' choose this '+device+', and what decision, if any, follows the result?');
 if(map.training){
 questions.push(/confirmation/i.test(text)?'How does the confirmation mechanism signal completion, and which timing instructions, if any, are approved?':'What are the approved steps, and how can the user tell each one is finished?');
 if(answers.q6)questions.push('You described this misunderstanding: “'+answers.q6+'”. What is the approved explanation to show instead?');
 questions.push('What should users do if the expected result or confirmation does not appear? Please provide the approved steps.');
 }else{
 questions.push('What makes the '+device+' different from the alternatives, and what evidence supports that difference?');
 questions.push(/14 days/i.test(text)?'Which parts of the 14-day recording should be shown, and which can be simplified without changing their meaning?':'Which process steps must be shown, and which can be simplified without changing their meaning?');
 questions.push(/data|cardiologist/i.test(text)?'How and when does the data reach its recipient, and what do they see?':'How do the components, people and outputs connect, and which links and outputs need confirmation?');
 }
 for(const part of ['What it is','How it connects','What happens','Why it matters']){
 if(!map.described[part]&&part!=='Why it matters')questions.push('For “'+part+'”, which details are confirmed and which are still unknown?');
 }
 // Each unresolved scene remains explicitly covered, without repeating the same general question.
 if(outline.some(scene=>scene.title==='What to remember'&&scene.text.startsWith('['))){
 questions.push('Which message should '+map.audience.toLowerCase()+' take away, and which claims are approved for the '+device+' in '+(map.training?'training':answers.q3==='Patient information'?'patient information':'sales/presentation')+' material?');
 }else{
 questions.push('Which claims are approved for this '+device+' and audience?');
 }
 return questions;
}
