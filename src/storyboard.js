import {evidenceText} from './evidence.js';
// Visual directions are proposals, never extra device facts or clinical instructions.
export function storyboard(answers,map,extraction,plan){
 const selected=new Set(plan.scenes.flatMap(scene=>scene.factIds));
 const facts=extraction.facts.filter(f=>selected.has(f.id)&&['description','difference'].includes(f.role))
  .sort((a,b)=>a.question===b.question?(answers[a.question]?.indexOf(a.quote)||0)-(answers[b.question]?.indexOf(b.quote)||0):['q1','q7'].indexOf(a.question)-['q1','q7'].indexOf(b.question));
 const differences=extraction.facts.filter(f=>f.role==='difference');
 const closing=map.training?[]:differences.filter(f=>f.part===differences[0]?.part);
 const ids=part=>facts.filter(f=>f.part===part&&!closing.some(c=>c.id===f.id)).map(f=>f.id);
 const process=ids('What happens');
 const noun=deviceNoun(answers),one=ONE[answers.q2],audience=map.audience.toLowerCase();
 // The planner selects evidence; code owns scene roles, order and unresolved details.
 const entries=[
  {title:'Why it matters',part:'Why it matters',factIds:ids('Why it matters'),unknown:'The real situation in which '+audience+' need this device',frame:map.training?one+' with the '+noun+' [setting to confirm]':'The moment '+audience+' reach for the '+noun+' [situation to confirm]'},
  {title:'What it is',part:'What it is',factIds:ids('What it is'),unknown:'The confirmed device components',frame:'The '+noun+' in one view [components to confirm]'},
  {title:'How it connects',part:'How it connects',factIds:ids('How it connects'),unknown:'How the components, people and outputs connect',frame:'The '+noun+' and what it links to [connections to confirm]'},
  {title:'What happens',part:'What happens',factIds:process.slice(0,1),unknown:'The first approved process step',frame:'The '+noun+' in use [first step to confirm]'},
  {title:'What happens',part:'What happens',factIds:map.training?process.slice(1):process.slice(1,2),unknown:'The next approved process step',frame:'The next action with the '+noun+' [step to confirm]'}
 ];
 const wrong=map.training&&answers.q6?map.sceneData[3]:null;
 if(wrong)entries.push({title:wrong.title,part:'What happens',factIds:[],line:wrong.text});
 if(map.training)entries.push({title:'If something goes wrong',part:'What happens',factIds:extraction.facts.filter(f=>f.role==='error_response'&&f.part==='What happens').map(f=>f.id),unknown:'The approved response when something goes wrong',frame:'What to do if something goes wrong [steps to confirm]'});
 else entries.push(
  {title:'What happens',part:'What happens',factIds:process.slice(2),unknown:'The result and what happens next',frame:'What follows once the '+noun+' has been used [result to confirm]'},
  {title:'What to remember',part:closing[0]?.part||'Why it matters',factIds:closing.map(f=>f.id),unknown:'Your key difference from the alternatives, supported by approved evidence',frame:'[Your key difference, once confirmed] shown at the moment it matters'}
 );
 entries.push({title:'What to remember',part:'Why it matters',factIds:[],unknown:'The one approved takeaway for '+audience,frame:'The one sentence '+one.toLowerCase()+' should repeat [message to confirm]'});
 const byId=new Map(extraction.facts.map(f=>[f.id,f]));
 const questions=questionSet(answers,map);
 const scene=entries.map(({frame,line,...entry})=>{
  if(line)return {...entry,text:line,locked:true,direction:'Proposed visual: Pause on this stated misunderstanding: “'+answers.q6+'”. Confirm the correct explanation.',confirmation:'',question:''};
  const chosen=entry.factIds.map(id=>byId.get(id)),quotes=evidenceText(chosen);
  // Prefer the model's checked one-line visual for each fact; fall back to the verbatim quote.
  const visual=chosen.length&&chosen.every(f=>f.see)?[...new Set(chosen.map(f=>f.see.trim().replace(/[.;]+$/,'')))].join('; '):'';
  const text=chosen.length?visual||quotes:frame;
  const period=quotes.match(/\bfor (\d+(?:\.\d+)? (?:days?|hours?|weeks?|minutes?))\b/i)?.[1];
  const direction=!entry.factIds.length?'Confirm the missing details before depicting this scene.':entry.part==='How it connects'?'Show the confirmed connections in one simple overview.':entry.part==='What happens'?(period?'Show the stated '+period+' period on a timeline, preserving the supplied conditions.':'Reveal this confirmed action as a distinct step.'):entry.part==='What it is'?'Introduce the confirmed components in one view.':'Show the confirmed context or message.';
  const topic=entry.title==='If something goes wrong'?'exception':entry.title==='What to remember'?(entry.unknown?.startsWith('Your key difference')||entry.factIds.length?'difference':'claims'):({'Why it matters':'context','What it is':'components','How it connects':'connections','What happens':'process'})[entry.part];
  return {...entry,text,...(chosen.length?{}:{locked:true}),frame,direction:'Proposed visual: '+direction,confirmation:entry.factIds.length?'':entry.unknown,question:entry.factIds.length?'':questions[topic]};
 });

 return scene.map((s,i)=>({...s,number:i+1}));
}
function questionSet(answers,map){
 const text=answers.q1+' '+answers.q7;
 const device=deviceNoun(answers);
 const audience=map.audience.toLowerCase(),confirms=/confirmation mechanism/i.test(text);
 return {
  context:map.training?'Where and when do '+audience+' use the '+device+', and which setting should the opening scene show?':'When would '+audience+' choose this '+device+', and what decision, if any, follows the result?',
  components:'Which parts of the '+device+' should the video show, and what does each one do?',
  connections:/\bdata\b/i.test(text)?'How and when does the data reach '+(/\bdata\b[^.]*\bto (?:\w+ )?cardiologists?\b/i.test(text)?'the cardiologist':'its recipient')+', and what do they see?':'How do the parts of the '+device+' connect to each other and to the people who use it?',
  process:map.training?(answers.q6?'What really happens at the step people get wrong':'What are the approved steps, in order')+(confirms?', how long should '+audience+' wait, and how does the confirmation mechanism show it is complete':', and how can '+audience+' tell it is done')+'?':/14 days/i.test(text)?'Which parts of the 14-day recording and its outputs should be shown, and which can be simplified without changing their meaning?':'Which steps should the video show, in what order, and which can be simplified without changing their meaning?',
  difference:'What makes the '+device+' different from the alternatives, and what evidence supports that difference?',
  exception:'What should '+audience+' do if '+(confirms?'the confirmation does not appear':'something does not go as expected')+'?',
  claims:'Which message should '+audience+' take away, and which claims are approved for the '+device+' in '+(map.training?(answers.q2==='Patients'?'patient':'user')+' training':answers.q3==='Patient information'?'patient information':answers.q3==='Sales meetings and reps'?'sales':'presentation')+' material?'
 };
}
export function clinicalQuestions(answers,map,outline){
 const q=questionSet(answers,map);
 const questions=map.training?[q.context,q.process,q.exception]:[q.context,q.difference,q.process,q.connections];
 if(!map.described['What it is'])questions.push(q.components);
 if(map.training&&!map.described['How it connects'])questions.push(q.connections);
 for(const scene of outline){
  if(scene.confirmation)questions.push(scene.question?.trim()||'Which details should the team confirm for “'+scene.title+'”: '+scene.confirmation+'?');
 }
 return [...new Set([...questions,q.claims])];
}

const ONE={'Doctors or surgeons':'A doctor','Nurses, technicians or other people who operate it':'A user','Procurement or hospital management':'A buyer',Patients:'A patient',Investors:'An investor'};
export function deviceNoun(answers){const text=answers.q1+' '+answers.q7;return /\bpatch\b/i.test(text)?'patch':/\bpen\b/i.test(text)?'pen':'device';}
