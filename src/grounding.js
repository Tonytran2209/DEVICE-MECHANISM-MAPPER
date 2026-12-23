const IRREGULAR=new Map(Object.entries({send:'sent',take:'took taken',hold:'held',wear:'wore worn',give:'gave given',keep:'kept',draw:'drew drawn',bring:'brought',build:'built',make:'made',choose:'chose chosen',drive:'drove driven',begin:'began begun',break:'broke broken',lose:'lost',feed:'fed',run:'ran',write:'wrote written',fall:'fell fallen',slide:'slid',stand:'stood',tell:'told',think:'thought',catch:'caught',bleed:'bled',hide:'hid hidden',swell:'swollen',freeze:'froze frozen',stick:'stuck',bend:'bent',go:'went gone',get:'got gotten'}).flatMap(([base,forms])=>forms.split(' ').map(form=>[form,base])));
const stem=word=>(IRREGULAR.get(word)||word).replace(/ies$/,'y').replace(/(?:ations?|ions?|ings?|ed|es|(?<!s)s|e|ly)$/,(suffix,at)=>at>=3?'':suffix).replace(/([b-df-hj-np-tv-z])\1$/,'$1');
const words=text=>(String(text||'').toLowerCase().replace(/['’]s\b/g,'').match(/[\p{L}\p{N}]+/gu)||[]).filter(word=>word.length>1||/\p{N}/u.test(word)).map(stem);
const vocabulary=text=>new Set(words(text));
const FRAMING=vocabulary(`a an the and or of to in on at by with for from as is are be being it its their they them this that these those then than while where when who which into through over between across during after before
 one each every both same all together system set whole single simple clear first next last final finally order sequence
 show shows showing shown see seen view viewer visible appear appears appearing present presented presenting introduce introduced introducing reveal revealed bring come comes
 scene shot frame screen image picture diagram line arrow label timeline overview animation close up closeup hold holds holding held focus focused moment point step steps stage part parts piece component components
 device use uses used using user operate work works working way person people someone somebody
 link links linked linking connect connects connected connecting connection join joined move moves moving travel travels travelling traveling reach reaches reaching arrive arrives pass passes go goes going
 grow grows growing fill fills filling start starts begin begins end ends day has have having do does can`);
const STEP=vocabulary('slow slows down wrong often most mistake mistakes misunderstand misunderstood hard difficult find finds get gets make makes made say says think thinks here');
const ADVICE=vocabulary('what how act acts happen happens happened happening remember remembers take takes give keep make sure let watch like theirs their own setting real situation life above most important rather supplied material video layer time below lead open close explain follow');
const QUESTION=vocabulary(`say says what how why does did should could would will might must need needs needed confirm confirmed confirming confirmation approve approved claim claims material materials video audience message takeaway take away remember evidence support supports
 alternative alternatives different differ difference make makes happen happens result results output outputs setting decide decides decision choose chooses choosing include included including purpose explain explained simplify simplified changing meaning
 signal signals complete completed done finished tell know timing time instruction instructions long wait correct correctly expected if not no any clinician clinical team regulatory training sales presentation patient information describe follow follows main key about there or their your our we actually really sentence explainer repeat provide misunderstanding wrong once been action actions often something next`);
const AUDIENCE={'Doctors or surgeons':'doctor surgeon','Nurses, technicians or other people who operate it':'nurse technician operator','Procurement or hospital management':'buyer procurement',Patients:'patient',Investors:'investor'};
const NEGATION=/\b(?:not|no|never|without|cannot|neither|nor)\b|n['’]t\b/i;
const MISTAKE=/\b(?:wrong|slow(?:s|ing)? down|mistakes?|misunderst\w+|hard|difficult)\b/i;

function strangers(text,source,...allowed){
 const known=vocabulary(source);
 return words(text).filter(word=>!known.has(word)&&!FRAMING.has(word)&&!allowed.some(set=>set.has(word)));
}
const uses=(...input)=>!strangers(...input).length;
const facts=answers=>[answers.q1,answers.q7,AUDIENCE[answers.q2]].filter(Boolean).join(' ');
const mistake=answers=>[answers.q6,AUDIENCE[answers.q2]].filter(Boolean).join(' ');

export const factNumbers=answers=>new Set([answers.q1,answers.q7].join(' ').match(/\d+(?:\.\d+)?/g)||[]);
export const factStrangers=(text,answers)=>strangers(text,facts(answers));
export const groundedFact=(text,answers,extra='')=>uses(text,facts(answers)+' '+extra);
export const groundedStep=(text,answers)=>MISTAKE.test(text)&&uses(text,mistake(answers),STEP);
export const questionStrangers=(text,answers,gaps)=>strangers(text,[facts(answers),answers.q6,...answers.q4,...gaps,/\bwearable\b/i.test(facts(answers))?'worn':''].join(' '),QUESTION);
const ASKING=vocabulary('where when who what which how whether do does is are the and or in of to for on at one should');
export function addsToFrame(text,frame){
 const said=vocabulary(frame);
 return words(text).some(word=>!said.has(word)&&!ASKING.has(word));
}
export function adviceStrangers(text,answers,guidance){
 const allowed=vocabulary(guidance);
 return text.split(/(?<=[.!?])\s+/).flatMap(sentence=>MISTAKE.test(sentence)?strangers(sentence,mistake(answers),STEP,ADVICE,allowed):strangers(sentence,facts(answers),ADVICE,allowed));
}
const keepsNegation=(text,original)=>!NEGATION.test(original)||NEGATION.test(text);
export const groundedDevice=(text,answers)=>!factStrangers(text.replace(/^You described /,''),answers).length&&keepsNegation(text,answers.q1);
export function keepsPartNegation(text,original,facts){
 const own=facts.filter(f=>f.role==='description').map(f=>f.quote).join(' ');
 if(!own)return keepsNegation(text,original);
 const present=vocabulary(text),known=vocabulary(own);
 return keepsNegation(text,own)&&facts.filter(f=>f.role==='difference').every(f=>keepsNegation(text,f.quote)||![...vocabulary(f.quote)].some(word=>!FRAMING.has(word)&&!known.has(word)&&present.has(word)));
}
export function coversFacts(text,original){
 const present=vocabulary(text);
 return original.split(/;\s+/).every(clause=>{
  const content=[...vocabulary(clause)].filter(word=>!FRAMING.has(word));
  return keepsNegation(text,clause)&&content.filter(word=>/\p{N}/u.test(word)).every(word=>present.has(word))&&content.filter(word=>present.has(word)).length>=content.length/2;
 });
}
