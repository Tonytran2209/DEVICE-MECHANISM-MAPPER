import {reportContent,formatReportText} from '../public/report-content.js';
import {storyboard,clinicalQuestions,deviceNoun} from './storyboard.js';
import {customerReport} from './customer-report.js';
import {clientCopy} from './client-cases.js';
import {gapQuestions} from './narrative.js';
import { renderEmail } from './email-template.js';
import { readFile } from 'node:fs/promises';
import { PARTS } from '../public/mapper.js';
import { decide, LAYER } from './rules.js';
import { estimate, PRICE_SOURCE } from '../public/pricing.js';
// Ids the public calculator page uses for its style and detail cards.
const CALC_STYLE = {'3D':'3d','Motion graphics':'motion_graphic','2D character':'character_2d'};
export const catalog = JSON.parse(await readFile(new URL('../knowledge/catalog.json', import.meta.url), 'utf8'));
export const DISCLAIMER = 'This outline is a starting point, not a script. Every claim is confirmed by your team before production.';
// Built at read time too, so maps saved or cached before a link change still open the current calculator.
export function calculatorLink(map) {
  if (!CALC_STYLE[map?.style] || !map.detail || !map.minutes) return map?.calculatorUrl;
  return `${PRICE_SOURCE}?${new URLSearchParams({style:CALC_STYLE[map.style],detail:map.detail.toLowerCase(),minutes:String(map.minutes),script:'1',voice:'1'})}`;
}
export function decorateMap(map) {
  const price = estimate(map.style, map.detail, map.minutes);
  const copy=clientCopy(map.client);
  return {...map,price,calculatorUrl:calculatorLink(map),clientCase:catalog.cases[map.client]||(copy?{...copy,approved:true,source:'Medical Device Map.html'}:null),knowledgeVersion:catalog.version};
}
export function buildReport(answers, map, extraction, plan) {
  const copy=clientCopy(map.client);
  const client=map.clientCase||catalog.cases[map.client]||(copy?{...copy,approved:true,source:'Medical Device Map.html'}:null);
  const outline=(map.narrative?.outline||storyboard(answers,map,extraction,plan)).map(s=>{
    const scene={...s,layer:LAYER[s.part]};
    if(map.summary?.version!==2||s.confirmation||s.title==='What happens')return scene;
    const title=s.number===1&&map.training?'The real setting':s.title;
    const card=map.summary.story.find(c=>c.title===title);
    if(card?.missing)return {...scene,text:s.frame,confirmation:s.unknown,question:s.question||'Which details should the team confirm for “'+s.title+'”: '+s.unknown+'?',locked:true};
    return card?{...scene,text:card.text,direction:card.proposal||scene.direction,confirmation:card.confirmation||scene.confirmation,question:card.question||scene.question,locked:true}:s.title==='How it connects'?{...scene,text:map.summary.layers.find(l=>l.part===s.part).text}:scene;
  });
  const materialGaps=map.materialGaps ?? decide(answers,extraction).materialGaps;
  const questions=clinicalQuestions(answers,map,outline);
  const details=gapQuestions(outline,[...questions,...(map.summary?.questions||[]),...(map.summary?.story||[]).filter(s=>s.confirmation&&s.question).map(s=>s.question)]);
  const noun=deviceNoun(answers);
  const concept=catalog.concepts[map.main], secondary=map.secondary?catalog.concepts[map.secondary]:null;
  return {version:1,questionDetails:map.narrative?.questions||details,subject:`Your device map: what ${map.audience.toLowerCase()} need to see`,answers,map,
    sections:{
      device:{description:answers.q1,audience:answers.q2,purpose:answers.q3,hidden:answers.q4,materials:answers.q5,summary:deviceSummary(answers,map.summary?.device)},
      layers:PARTS.map(part=>{
        // Prototype rule: a part is described when the tool's card for it has a line; it is highlighted when it is in map.missing.
        const card=map.sceneData?.find(c=>c.part===part);
        let text=(map.summary?.layers||map.narrative?.layers)?.find(l=>l.part===part)?.text||map.described[part]||'[Not described yet]';
        if(card?.missing)text='[Not described yet]';else if(card&&text.startsWith('['))text=card.text;
        const described=card?!card.missing:Boolean(map.described[part]);
        return {part,layer:LAYER[part],text,needed:map.needed.includes(part),descriptionStatus:described?'From your description':'Tell us more',priority:map.missing.includes(part),materialStatus:materialGaps.includes(part)?'Likely missing from your material. '+gapReason(answers,part):'No gap inferred from format'};
      }),
      problem:{scenario:map.narrative?.scenario||scenario(answers,map.audience,noun),verdict:map.verdict,diagnosis:map.main,definition:concept.definition,research:concept.research,sourceId:concept.id,source:concept.source,sourceSection:concept.sourceSection},
      works:{principle:concept.solution,editorialAdvice:leadIn(map.narrative?.advice||map.summary?.works||worksAdvice(map,noun)),requirements:map.requirements,secondary:secondary?{name:secondary.name,definition:secondary.definition,firstFix:secondary.solution,sourceId:secondary.id}:null},
      outline,questions:[...new Set([...(map.narrative?.questions.map(q=>q.text)||[]),...details.map(q=>q.text)])],format:{style:map.style,reason:map.reason,detail:map.detail,minutes:map.minutes,addons:map.addons,price:map.price},client:client?.approved?client:null,
      next:{text:'Take the questions in part 6 to your clinical team. When you have the answers, book a free 20-minute clarity review and we’ll turn this outline into a plan with you.',url:'https://flearningstudio.com/contact/'}
    },disclaimer:DISCLAIMER,knowledgeVersion:catalog.version,sourceHashes:catalog.hashes};
}
// Report copy below follows the Tool 2 brief word for word where it gives a template.
const ONE={'Doctors or surgeons':'a doctor','Nurses, technicians or other people who operate it':'a user','Procurement or hospital management':'a buyer',Patients:'a patient',Investors:'an investor'};
const AUDIENCE_WORDS={'Doctors or surgeons':'doctors','Nurses, technicians or other people who operate it':'the people who operate it','Procurement or hospital management':'procurement and hospital management',Patients:'patients',Investors:'investors'};
const PURPOSE_WORDS={'Sales meetings and reps':'sales','Training people to use it':'training people to use it','A launch or trade show':'a launch or trade show',Fundraising:'fundraising','Patient information':'patient information'};
const HIDDEN_WORDS={'How it works inside the device':'how it works inside the device','What it does inside the body':'what happens inside the body','How it fits the clinical workflow':'how it fits the clinical workflow','The results or data it produces':'the results or data it produces'};
const MATERIAL_WORDS={Brochure:'a brochure','Slide deck':'a slide deck','Filmed video':'a filmed video',Animation:'an animation'};
const list=items=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' and '+items.at(-1);
const sentence=text=>text.trim().replace(/[.!?]*$/,'.');
const tidy=text=>{const clean=text.trim().replace(/\s+/g,' ').replace(/\s+([.,;:!?])/g,'$1').replace(/([.!?])[.!?]+/g,'$1');return clean.charAt(0).toUpperCase()+clean.slice(1);};
export function deviceSummary(a,rewritten=''){
 const q1=tidy(a.q1);
 const described=rewritten||(/^(a|an|the)\s/i.test(q1)?`You described ${q1.charAt(0).toLowerCase()}${sentence(q1).slice(1)}`:`You described your device like this: “${sentence(q1)}”`);
 const audience=`Your audience is ${AUDIENCE_WORDS[a.q2]}, the content is for ${PURPOSE_WORDS[a.q3]}, and the parts they can't see for themselves are ${list(a.q4.map(h=>HIDDEN_WORDS[h]))}.`;
 const materials=a.q5.filter(m=>m!=='Nothing yet');
 return [[described,audience,materials.length?`Today you explain it with ${list(materials.map(m=>MATERIAL_WORDS[m]))}.`:'You have no material to explain it yet.'].join(' ')];
}
function scenario(a,audience,noun){
 const one=ONE[a.q2],many=audience.toLowerCase().replace(/^your /,'');
 return {
  'Sales meetings and reps':`Think of the last time ${one} sat through your pitch. They followed every slide and nodded at the right moments. A week later, a colleague asks them what makes your ${noun} different, and the answer comes out vague. Nothing was wrong with the slides. The explanation simply felt easier to follow than it was to remember.`,
  'A launch or trade show':`Picture your stand on day one. ${many.charAt(0).toUpperCase()+many.slice(1)} stop, watch the demo and nod. Back at their desk, someone asks what was new about your ${noun}, and they can only say it looked impressive.`,
  Fundraising:`Picture the partner meeting after your pitch. Everyone liked the market slide. Then someone asks how your ${noun} actually works, and nobody in the room can say it in two sentences.`,
  'Patient information':`Picture a patient after the consultation. They nodded at every step and signed the form. That evening, a family member asks what the ${noun} will do, and the answer comes out unsure.`,
  'Training people to use it':`Picture ${one} a week after training. They passed the session and could describe every step. Then, in real use, with no trainer nearby, the one step that matters is the one that goes wrong.`
 }[a.q3];
}
// Rule-based fallback when the model's "what works" paragraph is missing or failed its checks.
// Step 2's "Why" column from the brief.
function gapReason(a,part){
 if(a.q5.includes('Nothing yet'))return 'Nothing exists yet.';
 const staticOnly=a.q5.every(m=>m==='Brochure'||m==='Slide deck');
 return part==='What happens'&&staticOnly?"Static pages can list the steps, but can't show them happening.":"A camera can't see inside.";
}
const leadIn=text=>/that means:$/.test(text)?text:sentence(text)+' For your video, that means:';
function worksAdvice(map,noun){
 const steps=map.described['What happens']?.trim().replace(/[.\s]+$/,'');
 if(steps)return map.training
  ?`${map.audience} act on what they have seen happen in a moment like theirs. Show the ${noun} in use, in their own setting, with each step as you described it: ${steps}. Slow down at the step people get wrong. For your video, that means:`
  :`${map.audience} remember what they have seen work. Show the ${noun} first, then, above all, each step as you described it: ${steps}. For your video, that means:`;
 return map.training
  ?`${map.audience} act on what they have seen happen in a moment like theirs. Show the ${noun} in use, in their own setting, and slow down at the step people get wrong. For your video, that means:`
  :`${map.audience} remember what they have seen work. Show the mechanism one layer at a time: what the ${noun} is made of, how it connects, and, above all, what happens, step by step. For your video, that means:`;
}
export const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function reportSections(report){return reportContent(customerReport(report));}
export function reportText(report,name=''){return formatReportText(customerReport(report),name);}
export function reportHtml(report,name='',origin='',logoSource=null) {
  return renderEmail(customerReport(report),reportSections(report),name,origin,logoSource);
}
