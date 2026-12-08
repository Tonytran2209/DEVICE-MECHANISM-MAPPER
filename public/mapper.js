export const PARTS = ['What it is', 'How it connects', 'What happens', 'Why it matters'];
export const QUESTIONS = [
 {key:'q1',title:'First, tell us about your device.',hint:'What is it, who uses it, and what does it do? Two or three sentences are enough.',type:'text',label:'Your device',placeholder:'A wearable patch that records heart rhythm for 14 days and sends the data to the cardiologist.'},
 {key:'q2',title:'Who needs to understand it?',hint:'Choose your main audience. We’ll shape the story around them.',type:'one',label:'Your audience',options:['Doctors or surgeons','Nurses, technicians or other people who operate it','Procurement or hospital management','Patients','Investors']},
 {key:'q3',title:'What will this content help you do?',hint:'Pick the main job you need your content to do.',type:'one',label:'Your goal',options:['Sales meetings and reps','Training people to use it','A launch or trade show','Fundraising','Patient information']},
 {key:'q4',title:'What’s hard to show from the outside?',hint:'Select all the parts your audience can’t see for themselves.',type:'multi',label:'The hidden parts',options:['How it works inside the device','What it does inside the body','How it fits the clinical workflow','The results or data it produces']},
 {key:'q5',title:'What do you use to explain it today?',hint:'Select everything you currently use. Starting from scratch is fine, too.',type:'multi',label:'Your materials',options:['Brochure','Slide deck','Filmed video','Animation','Nothing yet']},
 {key:'q6',title:'What do people most often get wrong about it?',hint:'Is there a step, an idea or a detail people often misunderstand?',type:'text',optional:true,label:'The sticking point',placeholder:'For example: They think the patch gives a diagnosis on its own.'},
 {key:'q7',title:'What makes your device different?',hint:'Tell us the one difference you’d want your audience to remember.',type:'text',optional:true,label:'Your difference',placeholder:'What can you say about your device that matters to your audience?'}
];
export const blankAnswers = () => ({q1:'',q2:'',q3:'',q4:[],q5:[],q6:'',q7:''});
export const EXAMPLE = {q1:'A wearable patch that records heart rhythm for 14 days and sends the data to the cardiologist.',q2:'Doctors or surgeons',q3:'Sales meetings and reps',q4:['What it does inside the body','The results or data it produces'],q5:['Brochure','Slide deck'],q6:'',q7:''};
export function validAnswers(a){return QUESTIONS.every(q=>{const v=a?.[q.key];return q.type==='text'?typeof v==='string'&&v.length<=1500&&(q.optional||v.trim().length>0):q.type==='one'?q.options.includes(v):Array.isArray(v)&&v.length>0&&v.every(x=>q.options.includes(x))&&new Set(v).size===v.length&&(q.key!=='q5'||!v.includes('Nothing yet')||v.length===1)})}

export function validWorkEmail(value){return typeof value==='string'&&value.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.trim())&&!/@(gmail|yahoo|hotmail|outlook|icloud)\./i.test(value.trim());}
