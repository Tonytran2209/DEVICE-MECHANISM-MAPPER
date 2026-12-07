import Ajv from 'ajv';
import {invariant} from './errors.js';
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text={type:'string',minLength:1,maxLength:1200};
export const WRITING_RULES='Use plain English, concrete nouns and active verbs. Each scene has one visible event or one clear connection. Name the supplied device, component, action or recipient when relevant. Write short complete sentences; avoid slogans, inflated adjectives, throat-clearing, generic benefits and promises of better understanding or clinical outcomes. Do not repeat the same fact across scenes without giving the visual a distinct job. A scenario is a brief hypothetical moment involving this audience and this device, not a generic sales anecdote. Advice must specify what to show, in which order, and which supplied gap that resolves. Keep missing details explicit instead of filling them with persuasive language.';
export function isEditorialProse(value,maxWords){
 const words=value.trim().split(/\s+/);
 return Boolean(value.trim())&&words.length<=maxWords&&!/\b(unlock (?:the )?(?:full )?potential|in today[’']s (?:fast-paced|ever-changing)|seamless experience|revolutionary solution|game[- ]changing|delve into|elevate your|plays? a pivotal role|state[- ]of[- ]the[- ]art|cutting[- ]edge|foster a deeper understanding|ensure optimal outcomes)\b/i.test(value);
}
export const editorialSchema=object({
 scenario:text,advice:text,
 scenes:{type:'array',minItems:6,maxItems:8,items:object({number:{type:'integer',minimum:1,maximum:8},text,direction:text})},
 questions:{type:'array',minItems:5,maxItems:24,items:text}
});
export const reviewSchema=object({approved:{type:'boolean'},reason:{type:'string'}});
const check=new Ajv().compile(editorialSchema);
export function validateEditorial(draft,report){
 invariant(check(draft),'Editorial output did not match the required structure.');
 invariant(draft.scenes.length===report.sections.outline.length,'Editorial output changed the scene count.');
 for(const [i,scene] of draft.scenes.entries()){
  const original=report.sections.outline[i];
  invariant(scene.number===original.number,'Editorial output changed scene order.');
  invariant(!original.text.startsWith('[')||scene.text.startsWith('[')&&scene.text.endsWith(']'),'Editorial output filled an unconfirmed scene.');
  invariant(!original.locked||scene.text===original.text&&scene.direction===original.direction,'Editorial output changed a saved web scene.');
 }
 for(const [value,limit] of [[draft.scenario,80],[draft.advice,100],...draft.scenes.flatMap(s=>[[s.text,60],[s.direction,60]]),...draft.questions.map(q=>[q,60])])invariant(isEditorialProse(value,limit),'Editorial output was verbose or used stock marketing copy.');
 const sceneText=draft.scenes.filter(s=>!s.text.startsWith('[')).map(s=>(s.text+' '+s.direction).trim().toLowerCase());
 invariant(new Set(sceneText).size===sceneText.length,'Editorial output repeated a scene instead of expanding the story.');
 const output=JSON.stringify(draft);
 invariant(!/\.md\b|sourceHashes|sourceId|factIds|Concept Ownership Library|Client Insight Library/i.test(output),'Editorial output exposed private provenance.');
 const approvedNumbers=new Set(Object.values(report.answers).flat().join(' ').match(/\d+(?:\.\d+)?/g)||[]);
 for(const field of [draft.scenario,draft.advice,...draft.scenes.flatMap(scene=>[scene.text,scene.direction])]){
  const numericText=/\btimeline\b/i.test(field)?field.replace(/\bDay 1\b/gi,''):field;
  for(const n of numericText.match(/\d+(?:\.\d+)?/g)||[])invariant(approvedNumbers.has(n),'Editorial output introduced an unsupported number.');
 }
 return draft;
}
export function applyEditorial(report,draft){
 validateEditorial(draft,report);
 // Preserve required gap/focus questions; wording-only deduplication cannot prove equivalent coverage.
 const questions=[...new Set([...draft.questions,...report.sections.questions])];
 return {...report,sections:{...report.sections,problem:{...report.sections.problem,scenario:draft.scenario},works:{...report.sections.works,editorialAdvice:draft.advice},outline:report.sections.outline.map((scene,i)=>({...scene,text:draft.scenes[i].text,direction:draft.scenes[i].direction})),questions}};
}
