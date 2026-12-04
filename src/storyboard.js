import {evidenceText} from './evidence.js';
// Visual directions are proposals, never extra device facts or clinical instructions.
export function storyboard(answers,map,extraction,plan){
 const facts=new Map(extraction.facts.map(f=>[f.id,f]));
 const make=(entry,i)=>{
 const title=entry.title||entry.part;
 const factIds=entry.factIds.filter(id=>facts.get(id)?.role!=='error_response'||title==='If something goes wrong');
 const text=factIds.length?evidenceText(factIds.map(id=>facts.get(id))):'['+(entry.unknown||'Confirm the details for '+title)+']';
 return {title,part:entry.part,factIds,text,direction:entry.goal||'Show '+title.toLowerCase()+' using confirmed details.'};
 };
 let entries=plan.scenes.map(entry=>({...entry,factIds:[...new Set(entry.factIds)]}));
 // Legacy ID-only plans retain their grouping; add only the closing roles they lack.
 const rich=entries.every(entry=>entry.title&&entry.goal);
 if(!rich){
 const process=[...new Set(entries.filter(e=>e.part==='What happens').flatMap(e=>e.factIds))].sort((a,b)=>extraction.facts.indexOf(facts.get(a))-extraction.facts.indexOf(facts.get(b)));
 let step=0;
 entries=entries.filter((entry,i)=>i===0||entry.part!=='Why it matters').map(entry=>entry.part==='What happens'?{...entry,factIds:step++===0?process.slice(0,1):process.slice(1)}:entry);
 while(entries.length<(map.training?5:6))entries.push({part:'What happens',factIds:[],unknown:'The result and what happens next'});
 if(map.training)entries.push({part:'What happens',title:'If something goes wrong',factIds:extraction.facts.filter(f=>f.role==='error_response').map(f=>f.id),unknown:'The approved response when something goes wrong'});
 else entries.push({part:'Why it matters',title:'What to remember',factIds:[],unknown:'Your key difference from the alternatives, supported by approved evidence'});
 entries.push({part:'Why it matters',title:'What to remember',factIds:[],unknown:'The one approved takeaway for '+map.audience.toLowerCase()});
 }
 const scene=entries.map(make);
 if(!rich&&!map.training&&answers.q7)scene[scene.length-2].text=answers.q7;
 if(map.training&&answers.q6){
 const target=scene.findLast(s=>s.part==='What happens'&&s.title!=='If something goes wrong');
 if(target)target.direction+=' Address this stated misunderstanding: “'+answers.q6+'”. Confirm the correct explanation.';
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
