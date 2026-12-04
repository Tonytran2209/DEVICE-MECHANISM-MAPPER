import Ajv from 'ajv';
import {invariant} from './errors.js';
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text={type:'string',minLength:1,maxLength:1200};
export const editorialSchema=object({
 scenario:text,advice:text,
 scenes:{type:'array',minItems:6,maxItems:8,items:object({number:{type:'integer',minimum:1,maximum:8},text,direction:text})},
 questions:{type:'array',minItems:5,maxItems:12,items:text}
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
 }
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
 const questions=[...new Set(draft.questions)];
 const claims=report.sections.questions.find(q=>/claims/i.test(q));
 if(claims&&!questions.some(q=>/claims/i.test(q)&&/approved|authori[sz]ed/i.test(q)))questions.push(claims);
 return {...report,sections:{...report.sections,problem:{...report.sections.problem,scenario:draft.scenario},works:{...report.sections.works,editorialAdvice:draft.advice},outline:report.sections.outline.map((scene,i)=>({...scene,text:draft.scenes[i].text,direction:draft.scenes[i].direction})),questions}};
}
