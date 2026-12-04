// Email-safe tables and inline styles; preserve all nine report sections.
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function questionTopic(question){
 const topics=[
  [/claims?|approved message/i,'Claims'],
  [/if .*?(?:does not|fails|unexpected)|exception/i,'If something goes wrong'],
  [/difference|alternative|takeaway/i,'What to remember'],
  [/where|setting|situation|circumstance|when would/i,'Why it matters'],
  [/reach|relationship|connection|recipient/i,'How it connects'],
  [/component|made of/i,'What it is'],
  [/step|sequence|recording|completion|timing|action/i,'What happens']
 ];
 return topics.find(([pattern])=>pattern.test(question))?.[1]||'To confirm';
}
export function renderEmail(report,sections,name,origin,logoSource){
 const e=escape, s=report.sections;
 const text=value=>e(value).replaceAll('\n','<br>');
 const p=(value,style='')=>`<p style="margin:0 0 12px;font-size:15px;line-height:1.65;overflow-wrap:break-word;word-break:normal;text-align:left;${style}">${text(value)}</p>`;
 const table=content=>`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate;border-spacing:0;width:100%;table-layout:auto;text-align:left">${content}</table>`;
 const card=(content,bg='#FFFFFF')=>table(`<tr><td style="padding:20px;background:${bg};border:2px solid #202833;border-bottom-width:5px;border-radius:14px">${content}</td></tr>`);
 const button=(label,url)=>table(`<tr><td align="left" style="padding:8px 0 4px"><a href="${e(url)}" style="display:inline-block;background:#FF9333;border:2px solid #202833;border-bottom-width:5px;border-radius:10px;padding:12px 20px;color:#202833;text-decoration:none;font-size:15px;font-weight:bold;line-height:1.4">${e(label)} &rarr;</a></td></tr>`);
 const bands=mini=>table(s.layers.map((layer,j)=>{
  const bg=layer.priority?'#FFEADA':layer.descriptionStatus==='Tell us more'?'#FFF6DD':'#E2F3E6';
  return `<tr><td style="padding:14px 16px;border:1px solid #202833;border-radius:10px;background:${bg};font-size:14px;line-height:1.6"><b>${j+1}. ${e(layer.part)}</b>${mini?'':'<br>'+text(layer.text)}${layer.priority?'<span style="display:block;font-size:12px;color:#8A3D00;font-weight:400">Show first</span>':''}</td></tr><tr><td height="8" style="height:8px;font-size:0;line-height:0">&nbsp;</td></tr>`;
 }).join(''));
 const matrix=()=>{
  const cell=(l,tag,value)=>`<${tag} align="left" valign="top" style="text-align:left;font-size:13px;line-height:1.5;padding:12px 8px;border-bottom:1px solid #D9DDE3;background:${l.priority?'#FFEADA':'#FFFFFF'};overflow-wrap:break-word;word-break:normal">${e(value)}</${tag}>`;
  return '<div class="coverage">'+table('<tr><th align="left" style="padding:12px 8px">Story part</th><th align="left" style="text-align:left;padding:12px 8px">Audience needs it</th><th align="left" style="text-align:left;padding:12px 8px">Material shows it</th><th align="left" style="text-align:left;padding:12px 8px">Described</th></tr>'+s.layers.map(l=>`<tr>${cell(l,'th',l.part)}${cell(l,'td',l.needed?'Yes':'—')}${cell(l,'td',l.materialStatus.startsWith('Likely')?'Likely gap':'No gap inferred')}${cell(l,'td',l.descriptionStatus==='Tell us more'?'To confirm':'Yes')}</tr>`).join(''))+'</div><table role="presentation" class="coverage-mobile" width="100%" style="display:none;border-collapse:collapse">'+s.layers.map(l=>`<tr><td align="left" style="padding:12px 0;border-bottom:1px solid #D9DDE3;font-size:13px;line-height:1.6"><b>${e(l.part)}</b><br>Audience needs it — ${l.needed?'Yes':'No'}<br>Material — ${l.materialStatus.startsWith('Likely')?'Likely gap':'No gap inferred'}<br>Description — ${l.descriptionStatus==='Tell us more'?'To confirm':'Covered'}</td></tr>`).join('')+'</table>'+p('Material coverage is inferred from your selected formats. Orange marks the part to show first.','font-size:12px;color:#595959;margin-top:12px;');

 };
 const grid=(cards,columns)=>{
  const rows=[];
  for(let i=0;i<cards.length;i+=columns)rows.push('<tr>'+cards.slice(i,i+columns).map(item=>`<td class="stack" width="${Math.floor(100/columns)}%" valign="top" style="padding:0 12px 12px 0">${item}</td>`).join('')+'</tr>');
  return table(rows.join(''));
 };
 const specs=items=>table(items.map(([label,value])=>`<tr><td align="left" valign="top" width="32%" style="padding:0 16px 16px 0;font-size:13px;line-height:1.6;color:#595959">${e(label)}</td><td align="left" valign="top" style="padding:0 0 16px;font-size:15px;line-height:1.6;font-weight:bold">${e(value)}</td></tr>`).join(''));
 const content=sections.map(([title,lines],i)=>{
  let body=lines.map(line=>p(line)).join('');
  if(i===0)body=card(p(s.problem.verdict,'font-size:19px;font-weight:bold;line-height:1.4;')+p(s.problem.sub||s.problem.principle)+bands(true),'#FCF8F3');
  if(i===1)body=bands(false)+p('Where the gap is','margin-top:24px;font-weight:bold;')+matrix();
  if(i===2){
   const training=s.problem.diagnosis==='Transfer Failure';
   const cue=training?'In training: knows the steps → In real use: applies the steps':'Feels understood → Can explain each step';
   body=p(s.problem.definition,'font-weight:bold;')+p(s.problem.scenario)+p(s.problem.research,'color:#595959;')+card(p(cue,'margin:0;font-weight:bold;'),'#FFF6DD');
  }
  if(i===3)body=p(s.works.principle)+grid(s.works.requirements.map((line,j)=>card(p(String(j+1),'color:#8A3D00;font-weight:bold;margin-bottom:6px;')+p(line,'margin:0;'))),1)+lines.slice(1+s.works.requirements.length).map(line=>p(line)).join('');
  if(i===4)body=p(report.disclaimer,'color:#595959;')+grid(s.outline.map(scene=>card(p(`${scene.number} · ${scene.title}`,'font-weight:bold;margin-bottom:6px;')+p(scene.text)+p(scene.direction||'','font-size:13px;color:#595959;margin:0;')+(scene.confirmation?p('To confirm: '+scene.confirmation,'font-size:13px;color:#8A3D00;margin-top:8px;'):''),'#FFFFFF')),1);
  if(i===5)body=table(lines.map((line,index)=>`<tr><td align="left" style="padding:0 0 20px">${p(report.questionDetails?.[index]?.topic||questionTopic(line),'font-size:12px;color:#595959;font-weight:bold;margin-bottom:4px;')}${p(line,'margin:0;')}</td></tr>`).join(''));
  if(i===6){const f=s.format;body=card(specs([['Style',f.style],['Visual detail',f.detail],['Length',`About ${f.minutes} minute${f.minutes===1?'':'s'}`],['Add-ons',f.addons.join(' and ')]])+p(f.reason)+p(`$${f.price.low.toLocaleString('en-US')}–$${f.price.high.toLocaleString('en-US')} USD`,'font-size:23px;font-weight:bold;margin-top:16px;')+p('A ballpark estimate, not a quote. Includes scriptwriting and human voice-over.','font-size:13px;color:#595959;')+p(`Rates: ${f.price.version}`,'font-size:12px;color:#595959;')+button('Adjust your estimate',origin+report.map.calculatorUrl),'#FFFFFF');}
  if(i===7)body=card(lines.map(line=>s.client?.url && line===s.client.url?button('Read the case study',line):p(line)).join(''),'#FFF6DD');
  if(i===8)body=p(s.next.text)+button('Book a clarity review','https://flearningstudio.com/contact/')+p('Or simply reply to this email.','font-size:13px;color:#595959;margin-top:12px;');
  return `<tr><td class="section" style="padding:32px 32px 24px;border-top:1px solid #D9DDE3"><p style="margin:0 0 8px;display:inline-block;padding:6px 10px;background:#FFF6DD;border:1px solid #202833;border-radius:8px;color:#202833;font-size:12px;line-height:1.4">Part ${i+1} of 9</p><h2 style="font-family:Arial,sans-serif;margin:0 0 20px;color:#202833;font-size:22px;line-height:1.35;font-weight:600">${e(title)}</h2>${body}</td></tr>`;
 }).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(report.subject)}</title><style>@media only screen and (max-width:620px){.stack{display:block!important;width:auto!important;padding-right:0!important;padding-bottom:16px!important}th,td{word-break:normal;overflow-wrap:break-word}.shell{width:100%!important}.section{padding-left:20px!important;padding-right:20px!important}.email-title{font-size:24px!important}.coverage{display:none!important}.coverage-mobile{display:table!important}}</style></head><body style="margin:0;padding:0;background:#FCF8F3;color:#202833;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">Your device map, scene outline and recommended format from F.Learning Studio.</div><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#FCF8F3"><tr><td align="center" style="padding:24px 12px"><!--[if mso]><table role="presentation" width="640"><tr><td><![endif]--><table role="presentation" class="shell" cellpadding="0" cellspacing="0" border="0" width="640" style="width:100%;max-width:640px;background:#FFFFFF;border:2px solid #202833;border-bottom-width:6px;border-radius:20px;border-collapse:separate"><tr><td class="section" style="padding:28px 32px 20px;background:#FFFFFF;border-radius:18px 18px 0 0"><a href="https://flearningstudio.com/" style="text-decoration:none"><img src="${e(logoSource||origin+'/assets/F-logo-email.png')}" width="128" height="28" alt="F.Learning Studio" style="display:block;width:128px;height:28px;max-width:100%;border:0"></a><p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#595959">Device mechanism mapper &nbsp;·&nbsp; Your full report</p></td></tr><tr><td class="section" style="padding:0 32px 28px;background:#FFFFFF">${p(`Hi ${name||'there'},`)}<h1 class="email-title" style="font-family:Arial,sans-serif;font-size:28px;line-height:1.25;margin:8px 0 16px;color:#202833;font-weight:bold">${e(report.subject)}</h1>${p('Your outline has nine short parts, including the questions to take to your clinical team.','color:#595959;margin-bottom:0;')}</td></tr>${content}<tr><td class="section" style="padding:24px 32px 32px;border-top:1px solid #D9DDE3;background:#FCF8F3;border-radius:0 0 20px 20px">${p('We don’t make or check clinical claims.','font-size:12px;color:#595959;')}${p('The F.Learning Studio team','font-size:14px;font-weight:bold;margin-bottom:4px;')}<a href="https://flearningstudio.com/" style="font-size:13px;color:#8A3D00;text-decoration:underline">flearningstudio.com</a></td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}
