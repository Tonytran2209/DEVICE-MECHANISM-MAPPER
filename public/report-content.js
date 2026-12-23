// Customer-safe report content shared by the browser, plain-text export and email.
// Visual detail lines from the brief (step 6).
const DETAIL={Premium:'cinematic and impactful, built for launches, events and investors.',Standard:'custom and polished, right for client-facing content.'};
export function reportContent(report){
 const s=report.sections,fmt=s.format,p=fmt.price;
  return [
    ['Your device and your audience',s.device.summary||[s.device.description]],
    ['The four parts of your story',[s.problem.verdict,s.problem.sub||s.problem.principle,...s.layers.map(l=>`${l.part}: ${l.text} (${l.descriptionStatus==='Tell us more'?'tell us more: https://flearningstudio.com/contact/':'from your description'}${l.priority?'; '+l.materialStatus.charAt(0).toLowerCase()+l.materialStatus.slice(1):''})`)]],
    [`What's going wrong: ${s.problem.headline||s.problem.diagnosis}`,[s.problem.scenario,s.problem.research]],
    [`What works: ${s.works.title||'the design principle'}`,[s.works.principle,...s.works.requirements.map(r=>'• '+r),...(s.works.secondary?[`Once that's fixed, watch for ${s.works.secondary.name}: ${s.works.secondary.definition}`,`First fix: ${s.works.secondary.firstFix}`]:[])]],
    ['A first scene outline',[report.disclaimer,...s.outline.map(o=>`${o.number}. ${o.title} (${o.layer}): ${o.text}`)]],
    ['Questions for your clinical team',s.questions],
    ['The format we’d recommend',[`${fmt.style}: ${fmt.reason.charAt(0).toLowerCase()+fmt.reason.slice(1)}`,`${fmt.detail} detail: ${DETAIL[fmt.detail]}`,`About ${fmt.minutes} minute${fmt.minutes===1?'':'s'}.`,fmt.addons.map((a,i)=>i?a.toLowerCase():a).join(' and ')+'.',`Estimated USD ${p.low.toLocaleString('en-US')} to ${p.high.toLocaleString('en-US')} (ballpark, not a quote).`]],
    ['A team that faced the same problem',s.client?[...(s.client.made?[`${s.client.name} · ${s.client.kind}`,`The problem: ${s.client.problem}`,`What we made: ${s.client.made}`,...(s.client.quote?[`“${s.client.quote}” — ${s.client.attribution}`]:[])]:[s.client.summary||s.client.problem,...(s.client.insight?[`“${s.client.insight}” — ${s.client.insightBy}`]:[])]),...(s.client.url?[s.client.url]:[])]:['Client case is awaiting publication approval.']],
    ['Next step',[s.next.text,s.next.url,'Or simply reply to this email.']]
  ];
}
export function formatReportText(report,name=''){
 return `${name?'Hi '+name+',\n\n':''}${report.subject}\n\n${reportContent(report).map(([title,lines],i)=>`${i+1}. ${title}\n${lines.join('\n\n')}`).join('\n\n')}\n\nWe don’t make or check clinical claims. Every statement in your video is confirmed by your own clinical and regulatory team.\nThe F.Learning team`;
}
