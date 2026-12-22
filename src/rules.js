import {evidenceText} from './evidence.js';
import { PARTS, QUESTIONS, validAnswers } from '../public/mapper.js';
import { AppError } from './errors.js';
export const RULE_VERSION = 'brief-2026-12-22.2';
export const LAYER = { 'What it is': 'System', 'How it connects': 'Structure', 'What happens': 'Process', 'Why it matters': 'Application' };
const [DEV, BODY, FLOW] = QUESTIONS[3].options;
const OPERATORS = QUESTIONS[1].options[1];
export function normalizeAnswers(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError('INVALID_ANSWERS', 'Please complete all seven questions.');
  const a = Object.fromEntries(QUESTIONS.map(q => [q.key, typeof input[q.key] === 'string' ? input[q.key].trim() : input[q.key]]));
  if (!validAnswers(a)) throw new AppError('INVALID_ANSWERS', 'Check your answers. Select valid options and keep each text answer under 1,500 characters.');
  return a;
}
// The closest published case by device topic; the prototype's audience rule decides when no topic matches.
const CASE_TOPICS = [
  ['Prof. Manish Chand', t => /\brobot/i.test(t) && /surg/i.test(t) || /laparoscop|minimally[- ]invasive|\bsurgical (?:system|platform|navigation|instruments?)\b/i.test(t)],
  ["ExEm Women's Health", t => /fertility|fertilisation|fertilization|\bivf\b|gyna?ecolog|fallopian|uterus|uterine|women[’']s health/i.test(t)],
  ['UV Smart', t => /disinfect|infection (?:control|prevention)|\buv-?c\b/i.test(t)]
];
function clientFor(a) {
  const topic = CASE_TOPICS.find(([, matches]) => matches(a.q1 + ' ' + a.q7));
  if (topic) return topic[0];
  return ['Procurement or hospital management', 'Investors'].includes(a.q2) ? 'Cargoful' : a.q2 === 'Patients' ? "ExEm Women's Health" : 'UV Smart';
}
export function decide(a, extraction) {
  const training = a.q3 === 'Training people to use it';
  const main = training ? 'Transfer Failure' : 'False Certainty';
  const audience = ({ 'Doctors or surgeons': 'Doctors', [OPERATORS]: 'Your users', 'Procurement or hospital management': 'Buyers', Patients: 'Patients', Investors: 'Investors' })[a.q2];
  const need = a.q2 === 'Doctors or surgeons' ? [PARTS[0], PARTS[2], PARTS[3]] : [OPERATORS, 'Patients'].includes(a.q2) ? [PARTS[2], PARTS[3]] : [PARTS[0], PARTS[3]];
  const described = Object.fromEntries(PARTS.map(part => [part, evidenceText(extraction.facts.filter(f => f.part === part && ['description', 'difference'].includes(f.role)))]));
  const q1Described = part => extraction.facts.some(f => f.part === part && f.question === 'q1' && ['description', 'difference'].includes(f.role));
  const mats = a.q5, animation = mats.includes('Animation'), video = mats.includes('Filmed video');
  const inside = a.q4.includes(DEV) || a.q4.includes(BODY), nothing = mats.includes('Nothing yet');
  const staticOnly = mats.every(m => ['Brochure', 'Slide deck'].includes(m));
  const mat = mats.includes('Brochure') && mats.includes('Slide deck') ? 'brochure and deck' : mats.includes('Brochure') ? 'brochure' : 'deck';
  const leaves = new Set();
  // A mixed material set with animation has no inherent medium limitation.
  if (nothing) PARTS.forEach(p => leaves.add(p));
  else if (!animation) {
    if (staticOnly) leaves.add(PARTS[2]);
    if (video && inside) { leaves.add(PARTS[0]); leaves.add(PARTS[2]); }
  }
  let missing = PARTS.filter(p => need.includes(p) && leaves.has(p)).slice(0, 2);
  if (!missing.length) { const fallback = PARTS.find(p => need.includes(p) && !q1Described(p)); if (fallback) missing = [fallback]; }
  const where = a.q4.includes(DEV) && a.q4.includes(BODY) ? 'device and the body' : a.q4.includes(DEV) ? 'device' : 'body';
  let verdict;
  if (training) verdict = `Knowing how it works isn't the same as using it right. ${audience} need to see it ${a.q2 === 'Patients' ? 'at home' : 'in a real ward or clinic'}.`; // Patients: prototype wording
  else if (missing[0] === PARTS[2] && staticOnly) verdict = `Your ${mat} ${mat === 'brochure and deck' ? 'list' : 'lists'} the steps. ${audience} need to see them happen.`;
  else if (video && inside && !animation) verdict = `Your video shows the outside. ${audience} need to see what happens inside the ${where}.`;
  else if (nothing) verdict = `You're starting fresh. Here's the story ${audience.toLowerCase()} need to see.`;
  else if (missing[0] === PARTS[3]) verdict = `You've described how it works. ${audience} also need to see why it matters to them.`;
  else if (missing[0] === PARTS[1]) verdict = `${audience} need to see how the parts connect before the steps make sense.`;
  else if (missing[0] === PARTS[0]) verdict = `${audience} need the full picture first: what the device is made of and what it touches.`;
  else verdict = 'Your story has all four parts. The next step is making each one easy to see.';
  const sub = training ? "Show it in use, in their own setting, and they'll get it right when it counts." : "Show how it works, one step at a time, and they'll be able to explain it back.";
  let style, reason;
  if (a.q4.includes(DEV) && training) [style, reason] = ['3D', '3D lets people see the hands and the internals in the same shot.'];
  else if (a.q4.includes(DEV)) [style, reason] = ['3D', 'The mechanism sits inside the device, so it needs to be seen in space.'];
  else if (a.q4.includes(BODY)) [style, reason] = ['3D', 'The mechanism sits inside the body, so it needs to be seen in space.'];
  else if (training) [style, reason] = ['2D character', 'People need to see the knowledge used in situations like theirs.'];
  else if (a.q3 === 'Patient information') [style, reason] = ['2D character', 'Patients take in information more easily from people like them.'];
  else [style, reason] = ['Motion graphics', 'Layered diagrams can reveal how the system works, one step at a time.'];
  const defs = training ? [
    ['The real setting', PARTS[3], `Add the moment ${audience.toLowerCase()} reach for your device. This is usually what convinces them.`],
    ['What it is', PARTS[0], 'Add what the device is made of. People need the parts before the process.'],
    ['What happens as you use it', PARTS[2], 'Add what happens, step by step. This is the part people remember.'],
    ['The step people get wrong', null, "Add the step users most often get wrong. That's where the video should slow down."],
    ['If something goes wrong', null, "Add what users should do when something doesn't go as expected."]
  ] : [
    ['Why it matters', PARTS[3], `Add the moment ${audience.toLowerCase()} reach for your device. This is usually what convinces them.`],
    ['What it is', PARTS[0], 'Add what the device is made of. People need the parts before the process.'],
    ['How it connects', PARTS[1], 'Add how the device links to the body or the people around it.'],
    ['What happens', PARTS[2], 'Add what happens, step by step. This is the part people remember.'],
    ['What to remember', null, 'Add what makes it different. Without it, the video ends on a description, not a reason to choose you.']
  ];
  const tagText = animation || nothing ? null : video && inside ? "Your video can't show this" : `Your ${mat} ${mat === 'brochure and deck' ? "don't" : "doesn't"} show this`;
  const sceneData = defs.map(([title, part, missingLine], i) => {
    let text = part ? described[part] : '';
    if (!training && i === 4) text = a.q7;
    if (training && i === 3) text = a.q6 ? `Slow down here. People often say or think: “${a.q6.replace(/[.\s]+$/, '')}”` : '';
    if (training && i === 4) text = extraction.facts.filter(f => f.role === 'error_response').map(f => f.quote).join(' ');
    return { title, part, text: text || `[${missingLine}]`, direction: part==='What it is'?'Introduce the confirmed components in one view.':part==='How it connects'?'Connect the confirmed parts, people and data in a simple diagram.':part==='What happens'?'Reveal each confirmed action in order.':training&&i===3?'Pause on the misunderstanding; confirm the correct explanation.':training&&i===4?'Show only the approved response.':'Show the audience’s decision and the confirmed difference.', missing: !text, guidance: !text ? missingLine : null, tag: text && part && missing.includes(part) ? tagText : null };
  });
  const secondary = a.q2 === OPERATORS && !training ? 'Transfer Failure' : a.q4.includes(FLOW) ? 'Concept Fragmentation' : a.q4.length >= 3 ? 'Cognitive Overload' : null;
  const requirements = training ? ['Show the device in use, in the real setting, by people like the viewer.', 'Slow down at the steps where users most often go wrong.', "Show what to do when something doesn't go as expected."] : [`Show ${inside ? `what happens inside the ${where}` : a.q4.includes(FLOW)||a.q4.includes(QUESTIONS[3].options[3]) ? 'how it fits the workflow and what the data means' : 'how the device works'}, step by step.`, 'Show the one difference from the alternatives at the moment it matters.', `End on the one sentence ${a.q2==='Doctors or surgeons'?'a doctor':a.q2==='Patients'?'a patient':a.q2==='Investors'?'an investor':a.q2==='Procurement or hospital management'?'a buyer':'a user'} should be able to repeat.`];
  return { ruleVersion: RULE_VERSION, audience, training, main, verdict, sub, described, missing, materialGaps: [...leaves], needed: need, sceneData, scenes: sceneData.map(s => [s.title, s.text, s.part]), style, reason, detail: ['A launch or trade show', 'Fundraising'].includes(a.q3) ? 'Premium' : 'Standard', minutes: a.q3 === 'A launch or trade show' ? 1 : training ? 3 : 2, addons: ['Scriptwriting', 'Human voice-over'], secondary, requirements, client: clientFor(a) };
}
