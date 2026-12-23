// shortcut: English context cues guard the current English quiz; extend with evaluated multilingual examples before localising it.
const NAMED=/\b((?:(?:large|small|big|clear|bright|simple|new|digital|built-in) )*)(?!(?:a|an|the|its|with|and|or|no|large|small|big|clear|bright|simple|new|digital|colou?r|touch|in|led|lcd|visual|remote)\b)([a-z]+) (display|indicator|readout|confirmation)( (?:mechanism|system|button|light|screen|window))?\b/gi;
function namedLinks(facts){
 if(facts.some(f=>f.part==='How it connects'))return [];
 const source=facts.filter(f=>f.part==='What it is'&&['description','difference'].includes(f.role)&&!/\b(no|not|never|without)\b/i.test(f.quote));
 return source.flatMap((f,i)=>{
  const clauses=[...f.quote.matchAll(NAMED)].map(([name,,thing,kind])=>`the ${name.toLowerCase()} ${kind.toLowerCase()==='confirmation'?'confirms':'shows'} the ${thing.toLowerCase()}`);
  if(!clauses.length)return [];
  const line=clauses.join(', and ')+'.';
  return [{...f,id:'named_link_'+i,part:'How it connects',line:line.charAt(0).toUpperCase()+line.slice(1),see:undefined}];
 });
}
export function classifyEvidence(data){
 const application=/\b(at home|at work|in (?:a |the )?(?:ward|clinic|hospital|operating room)|during (?:a |the )?(?:consultation|procedure|surgery)|when|whenever|in patients with|for patients with|symptoms|decision|decide|so that|in order to)\b/i;
 const relationship=/\b(connects?|links?|sends?|transmits?|communicates?|attaches?|receives?|routes?|between|via|feeds?|controls?|sets? the|confirms?|signals?|interfaces?|couples?|fits? into)\b/i;
 const filtered=data.facts.filter(f=>
  f.role==='misunderstanding'||f.role==='error_response'||
  (f.part!=='Why it matters'||application.test(f.quote))&&
  (f.part!=='How it connects'||relationship.test(f.quote))
 );
 const occupied=new Set(filtered.map(f=>f.id));
 return {...data,facts:[...filtered,...namedLinks(filtered).filter(f=>!occupied.has(f.id))].flatMap((f,index)=>{
  if(f.part!=='What happens'||f.role!=='description'||/\b(not|never|without|cannot|can't|doesn't|isn't|if|when|until|before|after|unless|may|might|could|should|must)\b/i.test(f.quote))return [f];
  const clauses=f.quote.split(/\s+and\s+(?=(?:send|record|administer|inject|select|transmit|review|deliver|measure|monitor|receive|display|confirm)\w*\b)/i);
  // A split clause no longer matches the model's one-line visual for the whole quote.
  const unsplit=clauses.length>1?{see:undefined}:{};
  return clauses.map((quote,i)=>{if(!i)return {...f,quote,...unsplit};let id='step_'+index+'_'+i;while(occupied.has(id))id='s'+id;occupied.add(id);return {...f,id,quote,...unsplit};});
 })};
}
export function evidenceText(facts){
 if(facts.length&&facts.every(f=>f.line))return [...new Set(facts.map(f=>f.line))].join(' ');
 const unique=[...new Set(facts.map(f=>f.quote.trim()))];
 const clauses=unique.filter(q=>!unique.some(other=>other!==q&&other.includes(q)));
 return clauses.map(q=>q.replace(/[.;]+$/,'')).join('; ');
}
