import {reportContent,formatReportText} from '../public/report-content.js';
import {storyboard,clinicalQuestions} from './storyboard.js';
import {customerReport} from './customer-report.js';
import {clientCopy} from './client-cases.js';
import {gapQuestions} from './narrative.js';
import { renderEmail } from './email-template.js';
import { readFile } from 'node:fs/promises';
import { PARTS } from '../public/mapper.js';
import { decide, LAYER } from './rules.js';
import { estimate } from '../public/pricing.js';
export const catalog = JSON.parse(await readFile(new URL('../knowledge/catalog.json', import.meta.url), 'utf8'));
export const DISCLAIMER = 'This outline is a starting point, not a script. Every claim is confirmed by your team before production.';
export function decorateMap(map) {
  const price = estimate(map.style, map.detail, map.minutes);
  const query = new URLSearchParams({style:map.style,detail:map.detail,minutes:String(map.minutes),script:'1',voice:'1'});
  const copy=clientCopy(map.client);
  return {...map,price,calculatorUrl:`/calculator?${query}`,clientCase:catalog.cases[map.client]||(copy?{...copy,approved:true,source:'Medical Device Map.html'}:null),knowledgeVersion:catalog.version};
}
export function buildReport(answers, map, extraction, plan) {
  const copy=clientCopy(map.client);
  const client=map.clientCase||catalog.cases[map.client]||(copy?{...copy,approved:true,source:'Medical Device Map.html'}:null);
  const outline=(map.narrative?.outline||storyboard(answers,map,extraction,plan)).map(s=>{
    const scene={...s,layer:LAYER[s.part]};
    if(map.summary?.version!==2||s.text.startsWith('[')||s.title==='What happens')return scene;
    const title=s.number===1&&map.training?'The real setting':s.title;
    const card=map.summary.story.find(c=>c.title===title&&!c.missing);
    return card?{...scene,text:card.text,direction:card.proposal||scene.direction,confirmation:card.confirmation||scene.confirmation,question:card.question||scene.question,locked:true}:scene;
  });
  const materialGaps=map.materialGaps ?? decide(answers,extraction).materialGaps;
  const questions=clinicalQuestions(answers,map,outline);
  const details=gapQuestions(outline,[...questions,...(map.summary?.questions||[]),...(map.summary?.story||[]).filter(s=>s.confirmation&&s.question).map(s=>s.question)]);
  const context = {
    'Sales meetings and reps': `Imagine ${map.audience.toLowerCase()} following a sales pitch, then being asked to explain the device to a colleague. Which parts could they explain back?`,
    'Training people to use it': `Imagine ${map.audience.toLowerCase()} using the device without a trainer nearby. Which actions and decisions need to be clear in that setting?`,
    'A launch or trade show': `Imagine ${map.audience.toLowerCase()} returning from a trade show. What should they be able to explain about your device after the demo?`,
    Fundraising: 'Imagine an investor explaining the mechanism to a partner after the pitch. Which connections and steps need to remain clear?',
    'Patient information': 'Imagine a patient explaining the device to a family member after a consultation. What should they be able to repeat in their own words?'
  }[answers.q3];
  const concept=catalog.concepts[map.main], secondary=map.secondary?catalog.concepts[map.secondary]:null;
  return {version:1,questionDetails:map.narrative?.questions||details,subject:`Your device map: what ${map.audience.toLowerCase()} need to see`,answers,map,
    sections:{
      device:{description:answers.q1,audience:answers.q2,purpose:answers.q3,hidden:answers.q4,materials:answers.q5},
      layers:PARTS.map(part=>({part,layer:LAYER[part],text:(map.summary?.layers||map.narrative?.layers)?.find(l=>l.part===part)?.text||map.described[part]||'[Not described yet]',needed:map.needed.includes(part),descriptionStatus:map.described[part]?'From your description':'Tell us more',priority:map.missing.includes(part),materialStatus:materialGaps.includes(part)?'Likely missing from your material':'No gap inferred from format'})),
      problem:{scenario:map.narrative?.scenario||context,verdict:map.verdict,diagnosis:map.main,definition:concept.definition,research:concept.research,sourceId:concept.id,source:concept.source,sourceSection:concept.sourceSection},
      works:{principle:concept.solution,...(map.narrative?{editorialAdvice:map.narrative.advice}:{}),requirements:map.requirements,secondary:secondary?{name:secondary.name,definition:secondary.definition,firstFix:secondary.solution,sourceId:secondary.id}:null},
      outline,questions:[...new Set([...(map.narrative?.questions.map(q=>q.text)||[]),...details.map(q=>q.text)])],format:{style:map.style,reason:map.reason,detail:map.detail,minutes:map.minutes,addons:map.addons,price:map.price},client:client?.approved?client:null,
      next:{text:'Take the questions in part 6 to your clinical team. When you have the answers, book a free 20-minute clarity review and we’ll turn this outline into a plan with you.',url:'https://flearningstudio.com/contact/'}
    },disclaimer:DISCLAIMER,knowledgeVersion:catalog.version,sourceHashes:catalog.hashes};
}
export const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function reportSections(report){return reportContent(customerReport(report));}
export function reportText(report,name=''){return formatReportText(customerReport(report),name);}
export function reportHtml(report,name='',origin='',logoSource=null) {
  return renderEmail(customerReport(report),reportSections(report),name,origin,logoSource);
}
