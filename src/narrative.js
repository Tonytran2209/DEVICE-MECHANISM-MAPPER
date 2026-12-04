import {PARTS} from '../public/mapper.js';

// One stored narrative supplies the web cards, layer map and expanded report.
export function narrativeBase(answers,map,extraction,report){
 const layers=PARTS.map(part=>({part,text:map.described[part]||'[Not described yet]'}));
 const outline=report.sections.outline.map(scene=>({
  ...scene,goal:scene.title,proposal:scene.direction,
  confirmation:scene.text.startsWith('[')?scene.text.slice(1,-1):'',
  question:scene.text.startsWith('[')?'Which details should the team confirm for “'+scene.title+'”?':''
 }));
 return {version:1,layers,story:map.sceneData,outline,
  scenario:report.sections.problem.scenario,advice:map.requirements.join(' '),
  questions:gapQuestions(outline,report.sections.questions),quality:{status:'fallback',rejected:[]},
  misunderstanding:answers.q6?{belief:answers.q6,objective:'Clarify the reported belief using an explanation approved by the clinical team.'}:null};
}
export function gapQuestions(outline,existing=[]){
 const questions=[];
 for(const scene of outline){
  if(scene.confirmation&&scene.question){
   const text=scene.question.trim();
   const key=text.toLowerCase().replace(/[^a-z0-9]/g,'');
   const found=questions.find(q=>q.key===key);
   if(found)found.scenes.push(scene.number);
   else questions.push({key,topic:scene.title,text,scenes:[scene.number]});
  }
 }
 for(const text of existing){
  if(/claims/i.test(text)||/simplif/i.test(text)){
   const takeaway=/claims/i.test(text)?questions.findLast(q=>q.topic==='What to remember'&&!/difference|alternative|compar/i.test(q.text)):null;
   if(takeaway){takeaway.text+=' '+text;takeaway.topic='Claims';}
   else questions.push({topic:/claims/i.test(text)?'Claims':'What happens',text,scenes:[]});
  }
 }
 return questions.map(({key,...q})=>q);
}
export function applyNarrative(map,narrative){
 const sceneData=narrative.story.map((scene,i)=>({...map.sceneData[i],...scene}));
 return {...map,narrative,sceneData,scenes:sceneData.map(s=>[s.title,s.text,s.part])};
}
