import {clientCopy} from './client-cases.js';
import {calculatorLink} from './reports.js';
// Explicit customer-facing summaries. Internal library prose and provenance stay server-side.
export const guidance={
 'False Certainty':{headline:'it feels clear, but the mechanism is still hidden',worksTitle:'reveal the mechanism',definition:'A familiar explanation can feel clear before the audience can explain the mechanism themselves.',research:'Researchers call this the illusion of explanatory depth: people believe they understand how something works far better than they can actually explain it (Rozenblit & Keil, 2002). Smooth, easy-to-read material makes it worse, because how easily we take something in feels like understanding (Alter & Oppenheimer, 2009, on processing fluency).',principle:'Make the mechanism visible: show the parts, their relationships and what causes each next step.'},
 'Cognitive Overload':{headline:'too much arrives at once',worksTitle:'one idea at a time',definition:'Too many new details at once can make the key steps difficult to follow and remember.',research:'Cognitive load theory (Sweller, 1988) and working-memory research (Baddeley & Hitch, 1974) describe limits on processing unfamiliar information.',principle:'Introduce one idea at a time, group related details and direct attention to the step that matters.'},
 'Concept Fragmentation':{headline:'they see the pieces, not how they connect',worksTitle:'keep the whole system in view',definition:'The audience may recognise individual parts without seeing how they work together.',research:'Schema theory and mental-model research emphasise connections among ideas when people build an understanding of a system.',principle:'Connect the components in one consistent view before showing the sequence in detail.'},
 'Transfer Failure':{headline:"understanding isn't the same as being able to act",worksTitle:'show it in the real setting',definition:'Understanding a demonstration does not automatically mean someone can apply it in their own setting.',research:'Transfer-of-learning research (Perkins & Salomon) and situated cognition (Brown, Collins & Duguid) connect learning with the situations in which it must be applied.',principle:'Show realistic situations, the decisions users face and the approved actions they need to take.'}
};
export function publicMap(map){
 const {clientCase,knowledgeVersion,narrative,summary,...result}=map;
 const copy=clientCopy(map.client);
 return {...result,calculatorUrl:calculatorLink(map),questionCount:summary?.questions?.length||null,caseSummary:copy?{name:copy.name,line:copy.line,summary:copy.summary||null,logo:copy.logo||null,insight:copy.insight||null,insightBy:copy.insightBy||null,url:copy.url||null,urlLabel:copy.urlLabel||null}:null};
}
export function customerReport(report){
 const s=report.sections,g=guidance[s.problem.diagnosis||report.map?.main];
 if(!g)throw Error('Unknown report diagnosis');
 const secondary=s.works.secondary,sg=secondary&&guidance[secondary.name];
 return {version:2,questionDetails:report.questionDetails||[],subject:report.subject,map:{calculatorUrl:calculatorLink(report.map)},disclaimer:report.disclaimer,sections:{
 device:s.device,layers:s.layers.map(({part,layer,text,needed,descriptionStatus,materialStatus,priority})=>({priority:priority??materialStatus.startsWith('Likely'),part,layer,text,needed:needed??true,descriptionStatus,materialStatus})),
 problem:{scenario:s.problem.scenario,verdict:s.problem.verdict,diagnosis:s.problem.diagnosis||report.map.main,...g,sub:s.problem.sub||report.map.sub||g.principle},
 works:{title:g.worksTitle,principle:s.works.editorialAdvice||g.principle,...(s.works.editorialAdvice?{editorialAdvice:s.works.editorialAdvice}:{}),requirements:s.works.requirements,secondary:sg?{name:secondary.name,definition:sg.definition,firstFix:sg.principle}:null},
 outline:s.outline.map(({number,part,layer,text,title,direction,confirmation,question})=>({number,part,layer,text,...(confirmation?{confirmation}:{}),...(question?{question}:{}),...(direction?{direction}:{}),title:title||(part==='Why it matters'&&number>1?'What to remember':part)})),questions:s.questions,format:s.format,
 client:(s.client?.approved||report.version===2)?clientCopy(s.client?.name):null,
 next:s.next
 }};
}
