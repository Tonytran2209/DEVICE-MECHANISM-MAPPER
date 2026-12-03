import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const concept = await readFile(new URL('../knowledge/concept-ownership-library.md', import.meta.url), 'utf8');
const client = await readFile(new URL('../knowledge/client-insight-library.md', import.meta.url), 'utf8');
const decode = s => s.replaceAll('<br>', '\n').replaceAll('\\|','|').trim();
const row = label => {
  const line = concept.split('\n').find(l => l.startsWith(`| ${label} |`));
  if (!line) throw new Error(`Missing concept row: ${label}`);
  return line.split('|').slice(2,-1).map(decode);
};
const names = ['False Certainty','Cognitive Overload','Concept Fragmentation','Transfer Failure'];
const definitions = row('Definition'), mechanisms = row('Why it happens<br>(mechanism)'), research = row('Science backup'), solutions = row('How we fix (bridge to solution)');
const concepts = Object.fromEntries(names.map((name,i)=>[name,{ id:`concept-${i+1}`, name, definition:definitions[i], mechanism:mechanisms[i], research:research[i], solution:solutions[i], source:'concept-ownership-library.md', sourceSection:'3. UNDERSTANDING FAILURE LIBRARY (CORE ASSET)' }]));
const cases = Object.fromEntries(['Vocareum','UV Smart'].map(name=>{
  const sections = client.split(/^### /m), section = sections.find(s=>new RegExp(`Case: ${name} \\(`).test(s));
  if (!section) throw new Error(`Missing case ${name}`);
  const page = client.slice(0,client.indexOf(section)).match(/Source PDF page (\d+)/g)?.at(-1)?.match(/\d+/)[0];
  const field = label => section.match(new RegExp(`\\*\\*${label}:\\*\\* ([\\s\\S]*?)(?=\\n\\n|$)`))?.[1]?.trim() || '';
  return [name,{id:name==='Vocareum'?'client-vocareum':'client-uv-smart',name,problem:field('Their problem in their words'),values:field('What they valued'),use:field('What to extract for your brief'),source:'client-insight-library.md',page:Number(page),approved:true,approval:'User explicitly approved both client names and quotations in this project chat on 2026-12-03.'}];
}));
const hash = text => createHash('sha256').update(text).digest('hex');
await writeFile(new URL('../knowledge/catalog.json',import.meta.url),JSON.stringify({version:'2026-12-03.1',hashes:{concept:hash(concept),client:hash(client)},concepts,cases},null,2)+'\n');
console.log('Knowledge catalog: 4 concepts, 2 approved cases.');
