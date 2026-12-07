import {PARTS} from '../public/mapper.js';

// One stored narrative supplies the web cards, layer map and expanded report.
export function narrativeBase(answers,map,extraction,report){
 const layers=PARTS.map(part=>({part,text:map.described[part]||'[Not described yet]'}));
 const outline=report.sections.outline.map(scene=>({
  ...scene,goal:scene.title,proposal:scene.direction,
  confirmation:scene.confirmation||(scene.text.startsWith('[')?scene.text.slice(1,-1):''),
  question:scene.question||(scene.text.startsWith('[')?'Which details should the team confirm for “'+scene.title+'”: '+scene.text.slice(1,-1)+'?':'')
 }));
 return {version:1,layers,story:map.sceneData,outline,
  scenario:report.sections.problem.scenario,advice:map.requirements.join(' '),
  questions:gapQuestions(outline,report.sections.questions),quality:{status:'fallback',rejected:[]},
  misunderstanding:answers.q6?{belief:answers.q6,objective:'Clarify the reported belief using an explanation approved by the clinical team.'}:null};
}
export function gapQuestions(outline,existing=[]){
 const questions=[];
 for(const scene of outline){
  if(scene.confirmation||scene.text?.startsWith('[')){
   const text=scene.question?.trim()||'Which details should the team confirm for “'+scene.title+'”: '+(scene.confirmation||scene.text.slice(1,-1))+'?';
   const key=text.toLowerCase().replace(/[^a-z0-9]/g,'');
   const found=questions.find(q=>q.key===key);
   if(found)found.scenes.push(scene.number);
   else questions.push({key,topic:scene.title,text,scenes:[scene.number]});
  }
 }
 for(const text of existing){
  const key=text.toLowerCase().replace(/[^a-z0-9]/g,'');
  if(!questions.some(q=>q.key===key))questions.push({key,topic:/claims/i.test(text)?'Claims':/simplif/i.test(text)?'What happens':'Clinical team',text,scenes:[]});
 }
 return questions.map(({key,...q})=>q);
}
export function applyNarrative(map,narrative){
 const sceneData=narrative.story.map((scene,i)=>({...map.sceneData[i],...scene}));
 return {...map,narrative,sceneData,scenes:sceneData.map(s=>[s.title,s.text,s.part])};
}

export function applySummary(map,summary){
 const sceneData=summary.story.map((scene,i)=>({...map.sceneData[i],...scene}));
 return {...map,summary,sceneData,scenes:sceneData.map(s=>[s.title,s.text,s.part])};
}
