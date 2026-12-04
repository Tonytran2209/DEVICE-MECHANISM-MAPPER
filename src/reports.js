import {customerReport} from './customer-report.js';
import { renderEmail } from './email-template.js';
import { readFile } from 'node:fs/promises';
import { PARTS } from '../public/mapper.js';
import { LAYER } from './rules.js';
import { estimate } from '../public/pricing.js';
export const catalog = JSON.parse(await readFile(new URL('../knowledge/catalog.json', import.meta.url), 'utf8'));
const PLACEHOLDERS = {
  'What it is': 'The device components and what they touch, confirmed by your clinical team',
  'How it connects': 'How the device, body, people and data connect',
  'What happens': 'The next step in the mechanism or use sequence',
  'Why it matters': 'The real moment this audience needs the device and what they do next'
};
export const DISCLAIMER = 'This outline is a starting point, not a script. Every claim is confirmed by your team before production.';
export function decorateMap(map) {
  const price = estimate(map.style, map.detail, map.minutes);
  const query = new URLSearchParams({style:map.style,detail:map.detail,minutes:String(map.minutes),script:'1',voice:'1'});
  return {...map,price,calculatorUrl:`/calculator?${query}`,clientCase:catalog.cases[map.client],knowledgeVersion:catalog.version};
}
export function buildReport(answers, map, extraction, plan) {
  const facts = new Map(extraction.facts.map(f=>[f.id,f]));
  const rank={'What it is':0,'How it connects':1,'What happens':2,'Why it matters':3};
  const ordered=[plan.scenes[0],...plan.scenes.slice(1).sort((a,b)=>rank[a.part]-rank[b.part])];
  const outline = ordered.map((scene,i)=>({ number:i+1,part:scene.part,layer:LAYER[scene.part],factIds:scene.factIds,text:scene.factIds.length?scene.factIds.map(id=>facts.get(id).quote).join(' '):`[${PLACEHOLDERS[scene.part]}]` }));
  // Explicit optional answers must survive the outline, not only the model's plan.
  if (answers.q7 && !outline.some(s=>s.factIds.some(id=>facts.get(id).question==='q7'))) {
    if(outline.length<8)outline.push({number:outline.length+1,part:'Why it matters',layer:'Application',factIds:[],text:answers.q7});
    else {const lastApplication=outline.findLast(s=>s.part==='Why it matters');lastApplication.text+=` User-stated difference: ${answers.q7}`;}
  }
  if(map.training&&!outline.some(s=>s.factIds.some(id=>facts.get(id).role==='error_response'))&&outline.length<8){
    outline.splice(outline.length-1,0,{part:'What happens',layer:'Process',title:'If something goes wrong',factIds:[],text:'[The approved action when something does not go as expected, confirmed by your clinical team]'});
  }
  const closing=outline.at(-1);
  if(closing.part==='Why it matters'&&!closing.factIds.length) closing.text=answers.q7||'[Your key difference from the alternatives, supported by approved evidence]';
  outline.forEach((s,i)=>{s.number=i+1;s.title=s.title||(s.part==='Why it matters'&&i>0?'What to remember':s.part);});
  const questions = PARTS.filter(part=>!map.described[part]).map(part=>`What should we show for “${part}” (${LAYER[part]} layer)?`);
  for (const scene of outline.filter(s=>s.text.includes('['))) questions.push(`Scene ${scene.number}: what confirmed information should replace ${scene.text}?`);
  if (!answers.q7) questions.push('What makes the device different from the alternatives, and what evidence supports that difference?');
  if (answers.q6) questions.push(`You mentioned this misunderstanding: “${answers.q6}”. What is the correct explanation and, if relevant, the approved response?`);
  if (map.training) questions.push('Which steps should slow down, and what should users do when something does not go as expected?');
  questions.push(`Which claims are approved for ${answers.q3.toLowerCase()} material for ${map.audience.toLowerCase()}?`);
  const context = {
    'Sales meetings and reps': `Imagine ${map.audience.toLowerCase()} following a sales pitch, then being asked to explain the device to a colleague. Which parts could they explain back?`,
    'Training people to use it': `Imagine ${map.audience.toLowerCase()} using the device without a trainer nearby. Which actions and decisions need to be clear in that setting?`,
    'A launch or trade show': `Imagine ${map.audience.toLowerCase()} returning from a trade show. What should they be able to explain about your device after the demo?`,
    Fundraising: 'Imagine an investor explaining the mechanism to a partner after the pitch. Which connections and steps need to remain clear?',
    'Patient information': 'Imagine a patient explaining the device to a family member after a consultation. What should they be able to repeat in their own words?'
  }[answers.q3];
  const concept=catalog.concepts[map.main], secondary=map.secondary?catalog.concepts[map.secondary]:null;
  return {version:1,subject:`Your device map: what ${map.audience.toLowerCase()} need to see`,answers,map,
    sections:{
      device:{description:answers.q1,audience:answers.q2,purpose:answers.q3,hidden:answers.q4,materials:answers.q5},
      layers:PARTS.map(part=>({part,layer:LAYER[part],text:map.described[part]||'[Not described yet]',needed:map.needed.includes(part),descriptionStatus:map.described[part]?'From your description':'Tell us more',materialStatus:map.missing.includes(part)?'Likely missing from your material':'No priority material gap identified'})),
      problem:{scenario:context,verdict:map.verdict,diagnosis:map.main,definition:concept.definition,research:concept.research,sourceId:concept.id,source:concept.source,sourceSection:concept.sourceSection},
      works:{principle:concept.solution,requirements:map.requirements,secondary:secondary?{name:secondary.name,definition:secondary.definition,firstFix:secondary.solution,sourceId:secondary.id}:null},
      outline,questions:[...new Set(questions)],format:{style:map.style,reason:map.reason,detail:map.detail,minutes:map.minutes,addons:map.addons,price:map.price},client:catalog.cases[map.client]?.approved?catalog.cases[map.client]:null,
      next:{text:'Take the questions in part 6 to your clinical team. When you have the answers, book a free 20-minute clarity review and we’ll turn this outline into a plan with you.',url:'https://flearningstudio.com/contact/'}
    },disclaimer:DISCLAIMER,knowledgeVersion:catalog.version,sourceHashes:catalog.hashes};
}
export const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function reportSections(report) {
  const s=customerReport(report).sections,fmt=s.format,p=fmt.price;
  return [
    ['At a glance',[s.problem.verdict,s.problem.principle,s.device.description,`Audience: ${s.device.audience}. Purpose: ${s.device.purpose}.`,`Hidden parts: ${s.device.hidden.join('; ')}. Current material: ${s.device.materials.join(', ')}.`]],
    ["Your device’s story, in four parts",s.layers.map(l=>`${l.part} (${l.layer}): ${l.text} — ${l.descriptionStatus}; ${l.materialStatus}.`)],
    ["What's going wrong",[s.problem.scenario,s.problem.verdict,s.problem.definition,s.problem.research]],
    ['What your video must do',[s.works.principle,...s.works.requirements,...(s.works.secondary?[`Once that's fixed, watch for ${s.works.secondary.name}: ${s.works.secondary.definition}`,`First fix: ${s.works.secondary.firstFix}`]:[])]],
    ['The full outline',s.outline.map(o=>`${o.number}. ${o.title} (${o.layer}) — ${o.text}`)],
    ['Questions for your clinical team',s.questions],
    ['Format',[`${fmt.style} / ${fmt.detail} / About ${fmt.minutes} minutes`,fmt.reason,fmt.addons.join(' and '),`Estimated USD ${p.low.toLocaleString('en-US')} to ${p.high.toLocaleString('en-US')} (ballpark, not a quote).`, `Rates: ${p.version}.`]],
    ['Client case',s.client?[s.client.name,s.client.problem,`What they valued: ${s.client.values}`]:['Client case is awaiting publication approval.']],
    ['Next step',[s.next.text,s.next.url,'Or simply reply to this email.']]
  ];
}
export function reportText(report,name='') { return `${name?`Hi ${name},\n\n`:''}${report.subject}\n\n${reportSections(report).map(([title,lines],i)=>`${i+1}. ${title}\n${lines.join('\n\n')}`).join('\n\n')}\n\n${report.disclaimer}\nWe don’t make or check clinical claims.\nThe F.Learning team`; }
export function reportHtml(report,name='',origin='',logoSource=null) {
  return renderEmail(customerReport(report),reportSections(report),name,origin,logoSource);
}
