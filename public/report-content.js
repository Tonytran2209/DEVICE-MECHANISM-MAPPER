// Customer-safe report content shared by the browser, plain-text export and email.
export function reportContent(report){
 const s=report.sections,fmt=s.format,p=fmt.price;
  return [
    ['At a glance',[s.problem.verdict,s.problem.sub||s.problem.principle,s.device.description,`Audience: ${s.device.audience}. Purpose: ${s.device.purpose}.`,`Hidden parts: ${s.device.hidden.join('; ')}. Current material: ${s.device.materials.join(', ')}.`]],
    ["Your device’s story, in four parts",s.layers.map(l=>`${l.part} (${l.layer}): ${l.text} — ${l.descriptionStatus}; ${l.materialStatus}; Show first: ${l.priority?'Yes':'No'}. Audience priority: ${l.needed?'Yes':'No'}.`)],
    [`Why this happens: ${s.problem.diagnosis}`,[s.problem.scenario,s.problem.definition,s.problem.research]],
    ['What your video must do',[s.works.principle,...s.works.requirements,...(s.works.secondary?[`Once that's fixed, watch for ${s.works.secondary.name}: ${s.works.secondary.definition}`,`First fix: ${s.works.secondary.firstFix}`]:[])]],
    ['The full outline',s.outline.map(o=>`${o.number}. ${o.title} (${o.layer}) — ${o.text} Proposed visual: ${o.direction||'Confirm with your team.'}`)],
    ['Questions for your clinical team',s.questions],
    ['Format',[`${fmt.style} / ${fmt.detail} / About ${fmt.minutes} minutes`,fmt.reason,fmt.addons.join(' and '),`Estimated USD ${p.low.toLocaleString('en-US')} to ${p.high.toLocaleString('en-US')} (ballpark, not a quote).`, `Rates: ${p.version}.`]],
    ['Client case',s.client?[s.client.name,s.client.problem,...(s.client.made?[`What we made: ${s.client.made}`]:[]),...(s.client.quote?[`“${s.client.quote}” — ${s.client.attribution}`]:[]),...(s.client.url?[s.client.url]:[]),`For your brief: ${s.client.values}`]:['Client case is awaiting publication approval.']],
    ['Next step',[s.next.text,s.next.url,'Or simply reply to this email.']]
  ];
}
export function formatReportText(report,name=''){
 return `${name?'Hi '+name+',\n\n':''}${report.subject}\n\n${reportContent(report).map(([title,lines],i)=>`${i+1}. ${title}\n${lines.join('\n\n')}`).join('\n\n')}\n\n${report.disclaimer}\nWe don’t make or check clinical claims.\nThe F.Learning team`;
}
