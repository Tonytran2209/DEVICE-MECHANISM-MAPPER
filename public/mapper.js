export const PARTS = ['What it is', 'How it connects', 'What happens', 'Why it matters'];
export const QUESTIONS = [
 {key:'q1',title:'First, tell us about your device.',hint:'What is it, who uses it, and what does it do? Two or three sentences are enough.',type:'text',label:'Your device',placeholder:'A wearable patch that records heart rhythm for 14 days and sends the data to the cardiologist.'},
 {key:'q2',title:'Who needs to understand it?',hint:'Choose your main audience. We’ll shape the story around them.',type:'one',label:'Your audience',options:['Doctors or surgeons','Nurses, technicians or other people who operate it','Procurement or hospital management','Patients','Investors']},
 {key:'q3',title:'What will this content help you do?',hint:'Pick the main job you need your content to do.',type:'one',label:'Your goal',options:['Sales meetings and reps','Training people to use it','A launch or trade show','Fundraising','Patient information']},
 {key:'q4',title:'What’s hard to show from the outside?',hint:'Select all the parts your audience can’t see for themselves.',type:'multi',label:'The hidden parts',options:['How it works inside the device','What it does inside the body','How it fits the clinical workflow','The results or data it produces']},
 {key:'q5',title:'How do you explain it today?',hint:'Select everything you currently use. Starting from scratch is fine, too.',type:'multi',label:'Your materials',options:['Brochure','Slide deck','Filmed video','Animation','Nothing yet']},
 {key:'q6',title:'Where do people get stuck?',hint:'Is there a step, an idea or a detail people often misunderstand?',type:'text',optional:true,label:'The sticking point',placeholder:'For example: They think the patch gives a diagnosis on its own.'},
 {key:'q7',title:'What makes your device different?',hint:'Tell us the one difference you’d want your audience to remember.',type:'text',optional:true,label:'Your difference',placeholder:'What can you say about your device that matters to your audience?'}
];
export const blankAnswers = () => ({q1:'',q2:'',q3:'',q4:[],q5:[],q6:'',q7:''});
export const EXAMPLE = {q1:'A wearable patch that records heart rhythm for 14 days and sends the data to the cardiologist.',q2:'Doctors or surgeons',q3:'Sales meetings and reps',q4:['What it does inside the body','The results or data it produces'],q5:['Brochure','Slide deck'],q6:'',q7:''};
export function validAnswers(a){return QUESTIONS.every(q=>{const v=a?.[q.key];return q.type==='text'?typeof v==='string'&&v.length<=1500&&(q.optional||v.trim().length>0):q.type==='one'?q.options.includes(v):Array.isArray(v)&&v.length>0&&v.every(x=>q.options.includes(x))&&new Set(v).size===v.length&&(q.key!=='q5'||!v.includes('Nothing yet')||v.length===1)})}
// Conservative frontend draft: never infer clinical facts from keywords.
// Replace this extractor with a validated server response when AI is connected.
export function mapDevice(a){
 const training=a.q3===QUESTIONS[2].options[1], materials=a.q5;
 const internal=a.q4.includes(QUESTIONS[3].options[0]),body=a.q4.includes(QUESTIONS[3].options[1]);
 const audience=({'Doctors or surgeons':'Doctors','Nurses, technicians or other people who operate it':'Your users','Procurement or hospital management':'Buyers','Patients':'Patients','Investors':'Investors'})[a.q2]||'Your audience';
 const needed=['Doctors or surgeons'].includes(a.q2)?[PARTS[0],PARTS[2],PARTS[3]]:['Patients',QUESTIONS[1].options[1]].includes(a.q2)?[PARTS[2],PARTS[3]]:[PARTS[0],PARTS[3]];
 const described={'What it is':a.q1.trim(),'How it connects':'','What happens':'','Why it matters':''};
 const leaves=new Set();
 if(materials.includes('Nothing yet')) PARTS.forEach(p=>leaves.add(p));
 else if(!materials.includes('Animation')){
  if(materials.includes('Filmed video')&&(internal||body)){leaves.add(PARTS[0]);leaves.add(PARTS[2]);}
  if(!materials.includes('Filmed video')&&materials.some(m=>['Brochure','Slide deck'].includes(m))) leaves.add(PARTS[2]);
 }
 let missing=PARTS.filter(p=>needed.includes(p)&&leaves.has(p)).slice(0,2);
 if(!missing.length){const fallback=needed.find(p=>!described[p]);if(fallback)missing=[fallback];}
 const mat=materials.includes('Brochure')&&materials.includes('Slide deck')?'brochure and deck':materials.includes('Brochure')?'brochure':'deck';
 let verdict;
 if(training) verdict=`Knowing how it works isn’t the same as using it right.`;
 else if(missing[0]===PARTS[2]&&materials.every(m=>['Brochure','Slide deck'].includes(m))) verdict=`Your ${mat} ${mat==='brochure and deck'?'list':'lists'} the steps. ${audience} need to see them happen.`;
 else if(materials.includes('Filmed video')&&(internal||body)&&!materials.includes('Animation')) verdict=`Your video shows the outside. ${audience} need to see what happens inside.`;
 else if(materials.includes('Nothing yet')) verdict=`You’re starting fresh. Here’s the story ${audience.toLowerCase()} need to see.`;
 else verdict=`${audience} need to see why your device matters to them.`;
 const scenes=training?[
  ['The real setting','[Where and when your users pick up the device]','Why it matters'],
  ['What it is',a.q1,'What it is'],
  ['How to use it','[The steps to use the device, confirmed by your team]','What happens'],
  ['The sticking point',a.q6||'[The step users most often get wrong]','What happens'],
  ['If something goes wrong','[What users should do when something does not go as expected]','Why it matters']
 ]:[
  ['Why it matters',`[The moment ${audience.toLowerCase()} reach for your device]`,'Why it matters'],
  ['What it is',a.q1,'What it is'],
  ['How it connects','[How the parts, the body and the people connect]','How it connects'],
  ['What happens','[What happens, step by step]','What happens'],
  ['What to remember',a.q7||'[The difference your audience should remember]','Why it matters']
 ];
 const style=internal||body?'3D':training||a.q3==='Patient information'?'2D character':'Motion graphics';
 const reason=internal?'Show the mechanism inside the device, in space.':body?'Show what happens inside the body, beyond what a camera can capture.':training?'Show people using the device in a setting like theirs.':a.q3==='Patient information'?'Make the explanation relatable through people and familiar situations.':'Reveal the system with layered diagrams, one step at a time.';
 const secondary=a.q2===QUESTIONS[1].options[1]&&!training?'Transfer Failure':a.q4.includes(QUESTIONS[3].options[2])?'Concept Fragmentation':a.q4.length>=3?'Cognitive Overload':null;
 return {audience,training,main:training?'Transfer Failure':'False Certainty',verdict,sub:training?'Show it in use, in their own setting, and help users get it right when it counts.':'Show how it works, one step at a time, so your audience can explain it back.',described,missing,scenes,style,reason,detail:['A launch or trade show','Fundraising'].includes(a.q3)?'Premium':'Standard',minutes:a.q3==='A launch or trade show'?1:training?3:2,secondary,client:['Procurement or hospital management','Investors'].includes(a.q2)?'Vocareum':'UV Smart'};
}
export function fullOutline(a,r){return [
 {layer:'Application',text:`[The real situation in which ${r.audience.toLowerCase()} need the device]`},
 {layer:'Structure',text:a.q1},
 {layer:'System',text:'[How the device connects to the body, the people or the surrounding equipment]'},
 {layer:'Process',text:'[The first step in the mechanism or use sequence]'},
 {layer:'Process',text:a.q6?`Address this misunderstanding: ${a.q6}`:'[The step that needs a closer look, confirmed by the clinical team]'},
 {layer:'Process',text:r.training?'[What to do when something does not go as expected]':'[The next step and the output, confirmed by the clinical team]'},
 {layer:'Application',text:a.q7||'[The approved difference from the alternatives]'},
 {layer:'Application',text:'[The one sentence your audience should remember]'}
]}
export function clinicalQuestions(a,r){return [
 ...PARTS.filter(p=>!r.described[p]).map(p=>`What should we show for “${p}”?`),
 ...fullOutline(a,r).filter(s=>s.text.includes('[')).map(s=>`What confirmed information can replace ${s.text}?`),
 'Which claims are approved for this audience and this use of the content?'
]}
