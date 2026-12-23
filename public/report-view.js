// Report sections as table HTML with inline styles: the emailed report and the popup on the tool render the same markup.
export const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
// Same words as the four-part card on the tool's intro.
const PART_FOCUS={'What it is':'The device and its components','How it connects':'The parts, people and connections','What happens':'The steps, in order, cause and effect','Why it matters':'How it is used in real life'};
// Email copies of the tool's style images (JPEG, since Outlook does not show WebP).
const STYLE={'3D':['3d','3D animation'],'2D character':['2d-character','2D character'],'Motion graphics':['motion-graphics','Motion graphics']};
const DETAIL={Premium:'Cinematic and impactful, built for launches, events and investors.',Standard:'Custom and polished, right for client-facing content.'};
export const C={ink:'#202833',muted:'#595959',line:'#D9DDE3',green:'#17633B',greenBg:'#F0F8F2',greenLine:'#B3D7BE',alert:'#B42318',alertBg:'#FEF3F2',grey:'#F4F5F6',greyLine:'#BFC4CB'};
export const CLOSING='We don’t make or check clinical claims. Every statement in your video is confirmed by your own clinical and regulatory team.';
const e=escape;
const text=value=>e(value).replaceAll('\n','<br>');
export const p=(value,style='')=>`<p style="margin:0 0 10px;font-size:15px;line-height:1.6;overflow-wrap:break-word;word-break:normal;text-align:left;${style}">${text(value)}</p>`;
const small=(html,style='')=>`<p style="margin:0;font-size:13px;line-height:1.5;color:${C.muted};${style}">${html}</p>`;
export const table=(content,style='')=>`<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="font-family:Inter,Arial,Helvetica,sans-serif;border-collapse:separate;table-layout:fixed;width:100%;${style}">${content}</table>`;
const box=(content,style)=>table(`<tr><td style="${style}">${content}</td></tr>`);
// Card frame shared with the tool: 2px ink border, 16px radius, a 6px bottom edge in place of the offset shadow (mail clients drop box-shadow).
const CARD=`border:2px solid ${C.ink};border-bottom-width:6px;border-radius:16px`;
const gap=h=>`<div style="height:${h}px;line-height:${h}px;font-size:1px">&nbsp;</div>`;
const button=(label,url,style='')=>`<a href="${e(url)}" style="display:inline-block;background:#FF9333;border:2px solid ${C.ink};border-radius:8px;padding:11px 18px;color:${C.ink};text-decoration:none;font-size:15px;font-weight:bold;line-height:1.4;${style}">${label}</a>`;
const dot=color=>`<span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:12px;background:${color};color:#FFFFFF;font-size:12px;font-weight:bold;text-align:center">`;
// The client case card: part 8 of the report, and the case line on the tool's result page.
export function caseCard(client,base=''){
 const full=Boolean(client.made),quote=full?client.quote:client.insight,by=full?client.attribution:client.insightBy,label=client.urlLabel||'Read the case study';
 const fact=(title,value)=>`<p style="margin:0 0 8px;font-size:15px;line-height:1.6"><b>${title}</b> ${text(value)}</p>`;
 const details=full?`<p style="margin:0 0 10px;font-size:17px;line-height:1.4"><b>${e(client.name)}</b> <span style="font-size:13px;color:${C.muted}">· ${e(client.kind)}</span></p>`+fact('The problem:',client.problem)+fact('What we made:',client.made):p(client.summary||client.problem||client.line,'margin-bottom:0;');
 const link=!client.url?'':full?button(e(label),client.url,'margin-top:14px;background:#FFFFFF'):`<p style="margin:14px 0 0"><a href="${e(client.url)}" style="color:${C.ink};font-size:15px;font-weight:bold;text-decoration:underline">${e(label)}</a></p>`;
 return box((client.logo?`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px"><tr><td style="padding:8px 12px;background:#FFFFFF;border:1px solid ${C.line};border-radius:8px"><img src="${e(base+client.logo)}" height="40" alt="${e(client.name)}" style="display:block;height:40px;width:auto;border:0"></td></tr></table>`:'')+details+(quote?`<blockquote style="border-left:3px solid #FF9333;margin:14px 0 0;padding-left:14px;font-size:15px;line-height:1.6;font-style:italic">“${text(quote)}”<cite style="display:block;font-size:13px;font-style:normal;color:${C.muted};margin-top:6px">${text(by)}</cite></blockquote>`:'')+link,`padding:18px 20px;background:#FFEADA;${CARD}`);
}
// One <tr> per report section. base: absolute origin for images and relative links.
export function reportRows(report,sections,base=''){
 const s=report.sections;
 // Same card as the tool's story cards: tinted header with number, title and status pill; body pairs a label with the content.
 const partCard=(layer,i)=>{
  const missing=layer.descriptionStatus==='Tell us more',flag=layer.priority;
  const t=flag?{bg:'#FDE4E1',line:'#F4B8B0',num:C.alert,numText:'#FFFFFF',label:C.alert}:missing?{bg:'#ECEEF0',line:C.line,num:'#C9CDD3',numText:'#4B5260',label:'#4B5260'}:{bg:'#E4F2E8',line:C.greenLine,num:C.green,numText:'#FFFFFF',label:C.green};
  const pillStyle='display:inline-block;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:bold;line-height:1.4;';
  const pill=flag?`<span style="${pillStyle}background:${C.alert};border:1.5px solid ${C.alert};color:#FFFFFF">&#9888;&nbsp;Show this first</span>`
   :missing?`<span style="${pillStyle}background:#FFFFFF;border:1.5px solid #A7ADB5;color:#4B5260">Not described yet</span>`
   :`<span style="${pillStyle}background:#FFFFFF;border:1.5px solid ${C.green};color:${C.green}">&#10003;&nbsp;From your description</span>`;
  // Column card, as on the tool and the prototype: header is number, title and subtitle; body leads with the line, then the status tag.
  const head=`<tr><td style="padding:14px 16px;background:${t.bg};border-bottom:1.5px solid ${t.line};border-radius:14px 14px 0 0">${table(`<tr><td width="42" valign="top"><span style="display:inline-block;width:32px;height:32px;line-height:32px;border-radius:8px;background:${t.num};color:${t.numText};font-size:14px;font-weight:bold;text-align:center">${i+1}</span></td><td valign="top"><p style="margin:0;font-size:15px;line-height:1.3;font-weight:bold;color:${C.ink}">${e(layer.part)}</p>${small(e(PART_FOCUS[layer.part]||layer.layer),'font-size:12px;margin-top:2px')}</td></tr>`)}</td></tr>`;
  // Prototype: a part can be both highlighted (show it first) and not described yet.
  const content=missing?`<p style="margin:0;font-size:15px;line-height:1.55;color:#5F6672">Add it to your map. <a href="https://flearningstudio.com/contact/" style="color:#8A3D00;text-decoration:underline">Tell us more</a></p>`:`<p style="margin:0;font-size:15px;line-height:1.55;color:${C.ink}">${text(layer.text)}</p>`;
  const reason=flag&&layer.materialStatus.startsWith('Likely')?`<p style="margin:8px 0 0;font-size:13px;line-height:1.5;color:${C.alert};font-weight:bold">&#9888;&nbsp; ${e(layer.materialStatus)}</p>`:'';
  const body=`<tr><td valign="top" style="padding:14px 16px 16px">${missing?`<div style="margin:0 0 8px">${pill}</div>${content}`:`${content}<div style="margin:10px 0 0">${pill}</div>${reason}`}</td></tr>`;
  // The card is the grid cell itself: cells in one row share a height in every mail client, so cards line up.
  return `<td class="stack part-cell" width="50%" valign="top" style="padding:0;${flag?`border:2px solid ${C.alert};border-bottom-width:6px;border-radius:16px;background:#FFFFFF`:missing?'border:2px dashed #A7ADB5;border-radius:16px;background:#FAFAFB':`${CARD};background:#FFFFFF`}">${table(head+body)}</td>`;
 };
 // Part cards two per row in email (fixed 640px layout); one per row on phones; the popup's CSS turns this into an auto-fit grid.
 const partGrid=()=>table(s.layers.filter((_,j)=>j%2===0).map((_,r)=>`<tr>${partCard(s.layers[r*2],r*2)}<td class="part-gap" width="12" style="font-size:0;line-height:0">&nbsp;</td>${s.layers[r*2+1]?partCard(s.layers[r*2+1],r*2+1):'<td class="stack part-cell" width="50%"></td>'}</tr><tr class="part-gap-row"><td colspan="3" height="12" style="font-size:0;line-height:12px">&nbsp;</td></tr>`).join('')).replace('<table ','<table class="part-grid" ');
 // "Where the gap is" from the prototype: who needs each part, whether the material shows it, whether the description covers it.
 const gapTable=()=>{
  const th=l=>`<th align="center" style="padding:8px 4px;font-size:12px;line-height:1.3;border-bottom:1px solid ${C.line};${l.priority?`background:${C.alertBg};color:${C.alert};`:`color:${C.ink};`}">${e(l.part)}</th>`;
  const td=(l,v)=>`<td align="center" style="padding:8px 4px;font-size:14px;border-bottom:1px solid ${C.line};${l.priority?`background:${C.alertBg};`:''}">${v}</td>`;
  const row=(label,cell)=>`<tr><td style="padding:8px 8px 8px 0;font-size:13px;line-height:1.4;color:${C.ink};border-bottom:1px solid ${C.line}">${label}</td>${s.layers.map(l=>td(l,cell(l))).join('')}</tr>`;
  const yes=`<span style="color:${C.green};font-weight:bold">&#10003;</span>`;
  return gap(6)+p('Where the gap is','font-weight:bold;margin-bottom:6px;')+table(`<tr><th width="34%"></th>${s.layers.map(th).join('')}</tr>`
   +row('Your audience needs to see it',l=>l.needed?`<span style="color:${C.ink}">&#9679;</span>`:`<span style="color:#9AA0A8">&middot;</span>`)
   +row('Your material shows it',l=>l.materialStatus.startsWith('Likely')?`<span style="color:${C.alert};font-weight:bold">&#10005;</span>`:yes)
   +row('Your description covers it',l=>l.descriptionStatus==='Tell us more'?`<span style="color:#8A9099;font-weight:bold">?</span>`:yes),'border-collapse:collapse')
   +small(`${s.layers.some(l=>l.priority)?'The highlighted column is the part to show first.':'Nothing is missing.'} “?” means your description doesn’t cover that part yet. Material coverage is inferred from your selected formats; we have not reviewed the material itself.`,'margin-top:8px');
 };
 return sections.map(([title,lines],i)=>{
  let body=lines.map(line=>p(line)).join('');
  if(i===1)body=box(p(s.problem.verdict,'font-size:19px;font-weight:bold;line-height:1.35;margin-bottom:6px;')+p(s.problem.sub||s.problem.principle,'margin-bottom:0;'),`padding:18px 20px;background:#FFEADA;${CARD}`)
   +gap(16)+p('Every device story needs these four parts, in this order. We drafted each one from your description; the five scenes on your device map are built from them.','margin-bottom:12px;')
   +small(`<span style="color:${C.green}">&#9679;</span> From your description &nbsp;&nbsp; <span style="color:${C.alert}">&#9679;</span> Show this first &nbsp;&nbsp; <span style="color:#9AA0A8">&#9679;</span> Not described yet`,'margin-bottom:10px')
   +partGrid()+gapTable();
  if(i===3)body=p(s.works.principle)+`<ul style="padding-left:22px;margin:4px 0 12px">${s.works.requirements.map(line=>`<li style="margin:6px 0;font-size:15px;line-height:1.6">${text(line)}</li>`).join('')}</ul>`+(s.works.secondary?box(p('Once that’s fixed, watch for '+s.works.secondary.name,'font-weight:bold;')+p(s.works.secondary.definition)+p(s.works.secondary.firstFix,'margin-bottom:0;'),'padding:16px 18px;background:#FFEADA;border-radius:10px'):'');
  if(i===4){
   const cell='padding:10px 8px;border-bottom:1px solid '+C.line+';font-size:14px;line-height:1.5;vertical-align:top';
   body=small(e(report.disclaimer),'margin-bottom:12px')+box(table(`<tr><th width="30" align="left" style="padding:8px;background:#FCF8F3;font-size:12px;color:${C.muted}">#</th><th width="34%" align="left" style="padding:8px;background:#FCF8F3;font-size:12px;color:${C.muted}">Scene</th><th align="left" style="padding:8px;background:#FCF8F3;font-size:12px;color:${C.muted}">What it shows</th></tr>`
    +s.outline.map(scene=>`<tr class="outline-row"><td style="${cell};font-weight:bold;color:#8A3D00">${scene.number}</td><td style="${cell}"><span style="font-weight:bold;color:${C.ink}">${e(scene.title)}</span><br><span style="font-size:12px;color:${C.muted}">${e(scene.layer)}</span></td><td style="${cell};${scene.confirmation?'color:#9A3412;':''}">${text(scene.text)}</td></tr>`).join(''),'border-collapse:collapse'),`padding:6px 14px 4px;${CARD};background:#FFFFFF`);
  }
  if(i===5)body=p('Each question closes a gap in the outline.')+`<ol style="padding-left:22px;margin:4px 0 0">${s.questions.map(q=>`<li style="margin:6px 0;font-size:15px;line-height:1.6">${text(q)}</li>`).join('')}</ol>`;
  if(i===6){
   const f=s.format,[slug,label]=STYLE[f.style]||STYLE['3D'];
   const dated=/(\d{4}-\d{2}-\d{2})$/.exec(f.price.version||'')?.[1];
   const money=n=>'$'+n.toLocaleString('en-US');
   const fact=(term,value,note='')=>`<td class="fact" valign="top" style="padding:12px 14px;border-left:1px dashed ${C.line}"><p style="margin:0 0 4px;font-size:12px;font-weight:bold;color:#8A3D00">${term}</p><p style="margin:0;font-size:14px;line-height:1.4;font-weight:bold;color:${C.ink}">${e(value)}</p>${note?small(e(note),'font-size:12px;margin-top:4px'):''}</td>`;
   body=box(`<img src="${e(base+'/assets/style-'+slug+'.jpg')}" width="576" alt="Example frame in ${e(label)} style" style="display:block;width:100%;height:auto;border:0;border-bottom:2px solid ${C.ink};border-radius:14px 14px 0 0">`
     +box(`<span style="display:inline-block;background:#FFEADA;border-radius:6px;padding:3px 8px;font-size:12px;color:#8A3D00">Recommended style</span><p style="margin:8px 0 4px;font-size:19px;font-weight:bold;line-height:1.3;color:${C.ink}">${e(label)}</p><p style="margin:0;font-size:14px;line-height:1.6;color:${C.muted}">${e(f.reason)}</p>`,'padding:16px 18px'),`${CARD};background:#FFFFFF`)
    +gap(10)+table(`<tr>${fact('Visual detail',f.detail,DETAIL[f.detail]||'')}${fact('Length',`About ${f.minutes} minute${f.minutes===1?'':'s'}`)}${fact('Add-ons',f.addons.map((a,j)=>j?a.toLowerCase():a).join(' and '))}</tr>`,`${CARD};background:#FFFFFF`).replace(`border-left:1px dashed ${C.line}`,'border-left:0')
    +gap(12)+box(`<p style="margin:0;font-size:14px;font-weight:bold;color:${C.ink}">Estimated project investment</p><p style="margin:6px 0 8px;font-size:30px;line-height:1.15;font-weight:bold;color:${C.ink}">${money(f.price.low)}&nbsp;–&nbsp;${money(f.price.high)}</p><p style="margin:0 0 16px;padding-bottom:16px;border-bottom:1px dashed #D8C7AE;font-size:13px;line-height:1.55;color:${C.muted}">A ballpark estimate, not a quote. Final pricing is confirmed after a project briefing.</p>${button('Adjust in the calculator',(url=>/^https?:/.test(url)?url:base+url)(report.map?.calculatorUrl||''))}${small(`Opens the F.Learning calculator with these choices selected.${dated?` Rates dated ${new Date(dated+'T00:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'})}.`:''}`,'font-size:12px;margin-top:10px')}`,`padding:20px;background:#FFF4E2;${CARD}`);
  }
  if(i===7&&s.client)body=caseCard(s.client,base);
  if(i===8)body=p(s.next.text)+button('Book a clarity review',s.next.url,'margin-top:4px')+p('Or simply reply to your report email.','margin:12px 0 0;font-size:14px;color:'+C.muted+';');
  return `<tr><td class="section" style="padding:24px 32px;border-top:1px solid ${C.line}"><p style="margin:0 0 4px;color:#8A3D00;font-size:12px;line-height:1.4">Part ${i+1} of 9</p><h2 style="font-family:Inter,Arial,sans-serif;margin:0 0 14px;color:${C.ink};font-size:21px;line-height:1.3;font-weight:bold">${i+1}. ${e(title)}</h2>${body}</td></tr>`;
 }).join('');
}
