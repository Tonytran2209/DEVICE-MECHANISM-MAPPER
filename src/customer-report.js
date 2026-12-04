// Explicit customer-facing summaries. Internal library prose and provenance stay server-side.
const guidance={
 'False Certainty':{definition:'A familiar explanation can feel clear before the audience can explain the mechanism themselves.',research:'Research on explanatory depth (Rozenblit & Keil, 2002) and processing fluency (Alter & Oppenheimer, 2009) distinguishes ease of following an explanation from understanding how a system works.',principle:'Make the mechanism visible: show the parts, their relationships and what causes each next step.'},
 'Cognitive Overload':{definition:'Too many new details at once can make the key steps difficult to follow and remember.',research:'Cognitive load theory (Sweller, 1988) and working-memory research (Baddeley & Hitch, 1974) describe limits on processing unfamiliar information.',principle:'Introduce one idea at a time, group related details and direct attention to the step that matters.'},
 'Concept Fragmentation':{definition:'The audience may recognise individual parts without seeing how they work together.',research:'Schema theory and mental-model research emphasise connections among ideas when people build an understanding of a system.',principle:'Connect the components in one consistent view before showing the sequence in detail.'},
 'Transfer Failure':{definition:'Understanding a demonstration does not automatically mean someone can apply it in their own setting.',research:'Transfer-of-learning research (Perkins & Salomon) and situated cognition (Brown, Collins & Duguid) connect learning with the situations in which it must be applied.',principle:'Show realistic situations, the decisions users face and the approved actions they need to take.'}
};
export function publicMap(map){
 const {clientCase,knowledgeVersion,narrative,...result}=map;return result;
}
export function customerReport(report){
 const s=report.sections,g=guidance[s.problem.diagnosis||report.map?.main];
 if(!g)throw Error('Unknown report diagnosis');
 const secondary=s.works.secondary,sg=secondary&&guidance[secondary.name];
 return {version:2,questionDetails:report.questionDetails||[],subject:report.subject,map:{calculatorUrl:report.map.calculatorUrl},disclaimer:report.disclaimer,sections:{
 device:s.device,layers:s.layers.map(({part,layer,text,needed,descriptionStatus,materialStatus,priority})=>({priority:priority??materialStatus.startsWith('Likely'),part,layer,text,needed:needed??true,descriptionStatus,materialStatus})),
 problem:{scenario:s.problem.scenario,verdict:s.problem.verdict,diagnosis:s.problem.diagnosis||report.map.main,...g,sub:s.problem.sub||report.map.sub||g.principle},
 works:{principle:s.works.editorialAdvice||g.principle,...(s.works.editorialAdvice?{editorialAdvice:s.works.editorialAdvice}:{}),requirements:s.works.requirements,secondary:sg?{name:secondary.name,definition:sg.definition,firstFix:sg.principle}:null},
 outline:s.outline.map(({number,part,layer,text,title,direction,confirmation,question})=>({number,part,layer,text,...(confirmation?{confirmation}:{}),...(question?{question}:{}),...(direction?{direction}:{}),title:title||(part==='Why it matters'&&number>1?'What to remember':part)})),questions:s.questions,format:s.format,
 // Publish approved case copy and the public prototype testimonial only.
 client:(s.client?.approved||report.version===2)&&['UV Smart','Vocareum'].includes(s.client?.name)?{
 name:s.client.name,
 ...(s.client.name==='UV Smart'?{made:'A scenario-based explainer follows the consultation step by step. A workflow infographic and reseller catalog use the same sequence.',quote:'F.Learning Studio helped us explain the D60 and its accessories with clarity and impact.',attribution:'Fatou, UV Smart',url:'https://flearningstudio.com/case-study/uv-smart-medical-device-explainer/'}:{}),
 problem:s.client.name==='UV Smart'?'UV Smart needed to show where each D60 accessory fits into an ENT consultation.':'For Vocareum, the communication challenge was to explain a technical platform clearly while keeping its operation accurate.',
 values:s.client.name==='UV Smart'?'Connect the mechanism to the audience’s buying questions.':'Use a consistent visual model to connect technical capabilities with the decisions your audience needs to make.'
 }:null,
 next:s.next
 }};
}
