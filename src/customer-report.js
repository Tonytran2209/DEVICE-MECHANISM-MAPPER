// Explicit customer-facing summaries. Internal library prose and provenance stay server-side.
const guidance={
 'False Certainty':{definition:'A familiar explanation can feel clear before the audience can explain the mechanism themselves.',research:'Research on explanatory depth (Rozenblit & Keil, 2002) and processing fluency (Alter & Oppenheimer, 2009) distinguishes ease of following an explanation from understanding how a system works.',principle:'Make the mechanism visible: show the parts, their relationships and what causes each next step.'},
 'Cognitive Overload':{definition:'Too many new details at once can make the key steps difficult to follow and remember.',research:'Cognitive load theory (Sweller, 1988) and working-memory research (Baddeley & Hitch, 1974) describe limits on processing unfamiliar information.',principle:'Introduce one idea at a time, group related details and direct attention to the step that matters.'},
 'Concept Fragmentation':{definition:'The audience may recognise individual parts without seeing how they work together.',research:'Schema theory and mental-model research emphasise connections among ideas when people build an understanding of a system.',principle:'Connect the components in one consistent view before showing the sequence in detail.'},
 'Transfer Failure':{definition:'Understanding a demonstration does not automatically mean someone can apply it in their own setting.',research:'Transfer-of-learning research (Perkins & Salomon) and situated cognition (Brown, Collins & Duguid) connect learning with the situations in which it must be applied.',principle:'Show realistic situations, the decisions users face and the approved actions they need to take.'}
};
export function publicMap(map){
 const {clientCase,knowledgeVersion,...result}=map;return result;
}
export function customerReport(report){
 const s=report.sections,g=guidance[s.problem.diagnosis||report.map?.main];
 if(!g)throw Error('Unknown report diagnosis');
 const secondary=s.works.secondary,sg=secondary&&guidance[secondary.name];
 return {version:2,subject:report.subject,map:{calculatorUrl:report.map.calculatorUrl},disclaimer:report.disclaimer,sections:{
 device:s.device,layers:s.layers.map(({part,layer,text,needed,descriptionStatus,materialStatus})=>({part,layer,text,needed:needed??true,descriptionStatus,materialStatus})),
 problem:{scenario:s.problem.scenario,verdict:s.problem.verdict,diagnosis:s.problem.diagnosis||report.map.main,...g},
 works:{principle:g.principle,requirements:s.works.requirements,secondary:sg?{name:secondary.name,definition:sg.definition,firstFix:sg.principle}:null},
 outline:s.outline.map(({number,part,layer,text,title,direction})=>({number,part,layer,text,...(direction?{direction}:{}),title:title||(part==='Why it matters'&&number>1?'What to remember':part)})),questions:s.questions,format:s.format,
 // Only an authored customer summary is published, never the library entry or quote.
 client:(s.client?.approved||report.version===2)&&['UV Smart','Vocareum'].includes(s.client?.name)?{
 name:s.client.name,
 problem:s.client.name==='UV Smart'?'For UV Smart, the communication challenge was to make a complex medical device easier to explain in sales conversations.':'For Vocareum, the communication challenge was to explain a technical platform clearly while keeping its operation accurate.',
 values:s.client.name==='UV Smart'?'A useful takeaway for your brief: connect the mechanism to the audience’s buying questions.':'A useful takeaway for your brief: use a consistent visual model to connect technical capabilities with the decisions your audience needs to make.'
 }:null,
 next:s.next
 }};
}
