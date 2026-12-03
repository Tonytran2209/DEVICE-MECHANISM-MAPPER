import {EXAMPLE,QUESTIONS} from '../public/mapper.js';
export const patch={answers:structuredClone(EXAMPLE),extraction:{facts:[
 {id:'device',question:'q1',quote:'A wearable patch',part:'What it is',role:'description'},
 {id:'link',question:'q1',quote:'sends the data to the cardiologist',part:'How it connects',role:'description'},
 {id:'record',question:'q1',quote:'records heart rhythm for 14 days',part:'What happens',role:'description'},
 {id:'send',question:'q1',quote:'sends the data to the cardiologist',part:'What happens',role:'description'}
]}};
export const pen={answers:{q1:'A reusable insulin pen that allows patients to select a prescribed dose and administer insulin through a subcutaneous injection.',q2:'Patients',q3:'Training people to use it',q4:[QUESTIONS[3].options[0]],q5:['Brochure','Filmed video'],q6:'Patients think pressing the injection button means the full dose has been delivered immediately.',q7:'A large dose display and a dose confirmation mechanism.'},extraction:{facts:[
 {id:'device',question:'q1',quote:'A reusable insulin pen',part:'What it is',role:'description'},
 {id:'process',question:'q1',quote:'select a prescribed dose and administer insulin through a subcutaneous injection',part:'What happens',role:'description'},
 {id:'difference',question:'q7',quote:'A large dose display and a dose confirmation mechanism.',part:'What it is',role:'difference'},
 {id:'misunderstanding',question:'q6',quote:'Patients think pressing the injection button means the full dose has been delivered immediately.',part:'What happens',role:'misunderstanding'}
]}};
export const patchPlan={scenes:[{part:'Why it matters',factIds:[]},{part:'What it is',factIds:['device']},{part:'How it connects',factIds:['link']},{part:'What happens',factIds:['record']},{part:'What happens',factIds:['send']},{part:'Why it matters',factIds:[]}]};
