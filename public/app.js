import {reportContent,formatReportText} from './report-content.js';
import {icon} from './icons.js';
import {QUESTIONS,blankAnswers,EXAMPLE,validAnswers,validWorkEmail} from './mapper.js';
import {estimate,money,RATES} from './pricing.js';
// The three styles the calculator offers, shown with an example frame; the recommended one is highlighted.
const STYLES=[['3D','3d','3D animation'],['2D character','2d-character','2D character'],['Motion graphics','motion-graphics','Motion graphics']];
const app=document.querySelector('#app'),workspace=document.querySelector('#workspace');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let answers=blankAnswers(),step=0,result=null,storageAvailable=true,mapId=null,mapRequest=null,emailAvailable=false;
try{const saved=JSON.parse(localStorage.getItem('device-mapper-v1'));if(saved&&typeof saved.step==='number'&&saved.step>=0&&saved.step<7){const candidate={...blankAnswers(),...saved.answers};for(const q of QUESTIONS){const v=candidate[q.key];if(q.type==='text')answers[q.key]=typeof v==='string'?v.slice(0,1500):'';else if(q.type==='one')answers[q.key]=q.options.includes(v)?v:'';else answers[q.key]=Array.isArray(v)?[...new Set(v.filter(x=>q.options.includes(x)))]:[];}if(answers.q5.includes('Nothing yet'))answers.q5=['Nothing yet'];step=Math.floor(saved.step);}}catch{storageAvailable=false;}
function persist(){try{localStorage.setItem('device-mapper-v1',JSON.stringify({answers,step}));}catch{storageAvailable=false;}}
function focusQuestion(){document.querySelector('#question-title')?.focus({preventScroll:true});}
function scrollToQuiz(){workspace.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});focusQuestion();}
function renderIntro(){
 const draft=Object.values(answers).some(value=>Array.isArray(value)?value.length:String(value).trim());
 app.innerHTML=`<div class="intro"><img class="studio-logo" src="/assets/F-logo-h-b.svg" width="160" height="35" alt="F.Learning Studio"><div class="intro-grid"><div><p class="eyebrow">Device mechanism mapper</p><h1 id="question-title" tabindex="-1">Can your buyers explain how your device works after the pitch?</h1><p class="intro-lead">Describe your device in a few lines. Get a first story for your video in five scenes, the part your material is most likely missing, and an estimated price. About 3 minutes.</p><button class="button" id="start-map">${draft?'Continue my map':'Map my device'}</button><p class="result-note">Please don't include confidential information. We don't make or check clinical claims.</p></div><div class="intro-art"><img src="/assets/four-parts-story.svg" width="520" height="520" alt="The four parts of every device story: What it is, the device and its components. How it connects, the parts, people and connections. What happens, the steps, in order. Why it matters, how it is used in real life."></div></div></div>`;
 document.querySelector('#start-map').onclick=()=>{renderQuiz();scrollToQuiz();};
}
function renderQuiz(){
 result=null;const q=QUESTIONS[step];
 app.innerHTML=`<div class="quiz-shell"><aside class="quiz-aside"><img class="studio-logo" src="/assets/F-logo-h-b.svg" width="160" height="35" alt="F.Learning Studio"><nav class="quiz-tracker" aria-label="Your progress"><div class="tracker-heading"><span>Your progress</span><span>${step+1} / 7</span></div><ol class="step-list">${QUESTIONS.map((x,i)=>`<li aria-label="Step ${i+1}: ${x.label}" class="${i===step?'active':i<step?'done':''}" ${i===step?'aria-current="step"':''}><span class="step-dot">${i<step?icon('check'):i+1}</span><span class="step-name">${x.label}</span></li>`).join('')}</ol></nav></aside><div class="quiz-card"><div class="quiz-top"><span>${q.label}</span><span>${q.optional?'Optional':'Required'}</span></div><div class="progress" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax="7" aria-valuenow="${step+1}"><span id="progress-fill"></span></div><form id="quiz-form" novalidate><h1 class="question-title" id="question-title" tabindex="-1">${q.title}</h1><p class="question-hint" id="question-hint">${q.hint}${step===0?' Please leave out confidential or personal patient information.':''}</p>${q.type==='text'?`<textarea id="answer" aria-labelledby="question-title" aria-describedby="question-hint answer-error" maxlength="1500" ${q.optional?'':'required'} placeholder="${esc(q.placeholder)}">${esc(answers[q.key])}</textarea><div class="input-meta">${step===0?'<button class="example-button" type="button" id="use-example">Try a heart patch example</button>':'<span>You can leave this blank</span>'}<span id="char-count">${answers[q.key].length}/1,500</span></div>`:`<div class="options" role="group" aria-labelledby="question-title" aria-describedby="question-hint answer-error">${q.options.map((x,i)=>`<label class="option"><input type="${q.type==='one'?'radio':'checkbox'}" name="answer" value="${esc(x)}" ${(q.type==='one'?answers[q.key]===x:answers[q.key].includes(x))?'checked':''}><span>${esc(x)}</span><span class="option-key" aria-hidden="true">${q.type==='one'?String.fromCharCode(65+i):'+'}</span></label>`).join('')}</div>`}<p class="error" id="answer-error" role="alert" hidden></p><div class="quiz-bottom"><div class="quiz-navigation">${step>0?'<button class="back-button" type="button" id="back">Back</button>':''}<button class="${step===0?'back-button':'text-button'}" type="button" id="reset">Start over</button></div><span class="saved">${storageAvailable?'Saved on this device':'Draft stays in this tab'}</span><button class="button" type="submit">${step===6?'See my device map':q.optional&&!answers[q.key]?'Skip for now':'Continue'}</button></div></form></div></div>`;
 document.querySelector('#progress-fill').style.transform=`scaleX(${(step+1)/7})`;
 document.querySelector('#quiz-form').addEventListener('submit',e=>{e.preventDefault();if(!validate())return;if(step<6){step++;persist();renderQuiz();focusQuestion();}else{if(!validAnswers(answers)){step=QUESTIONS.findIndex(q=>q.type==='text'?!q.optional&&!answers[q.key].trim():q.type==='one'?!answers[q.key]:!answers[q.key].length);step=Math.max(0,step);renderQuiz();focusQuestion();return;}showProcessing();}});
 document.querySelector('#back')?.addEventListener('click',()=>{step--;persist();renderQuiz();focusQuestion();});
 document.querySelector('#reset')?.addEventListener('click',reset);
 document.querySelectorAll('input[name=answer]').forEach(input=>input.addEventListener('change',()=>{if(q.type==='one')answers[q.key]=input.value;else{if(q.key==='q5'){if(input.value==='Nothing yet'&&input.checked)document.querySelectorAll('input[name=answer]').forEach(x=>{if(x!==input)x.checked=false});else if(input.checked)document.querySelector('input[value="Nothing yet"]').checked=false;}answers[q.key]=[...document.querySelectorAll('input[name=answer]:checked')].map(x=>x.value);}persist();document.querySelector('#answer-error').hidden=true;}));
 const textarea=document.querySelector('#answer');if(textarea)textarea.addEventListener('input',()=>{answers[q.key]=textarea.value;persist();document.querySelector('#char-count').textContent=`${textarea.value.length}/1,500`;document.querySelector('#answer-error').hidden=true;document.querySelector('button[type=submit]').textContent=step===6?'See my device map':q.optional&&!textarea.value.trim()?'Skip for now':'Continue';});
 document.querySelector('#use-example')?.addEventListener('click',()=>{answers.q1=EXAMPLE.q1;persist();renderQuiz();document.querySelector('#answer').focus();});
}
function validate(){const q=QUESTIONS[step];const ok=q.optional||(q.type==='text'?answers[q.key].trim().length>0:q.type==='one'?!!answers[q.key]:answers[q.key].length>0);if(!ok){const error=document.querySelector('#answer-error');error.textContent=q.type==='text'?'Add a short description of your device to continue.':q.type==='one'?'Choose one answer to continue.':'Choose at least one answer to continue.';error.hidden=false;document.querySelector('#answer, input[name=answer]')?.focus();}return ok;}
function reset(){if(!confirm('Start a new map? Your current answers will be cleared from this device.'))return;answers=blankAnswers();step=0;mapRequest=null;mapId=null;persist();renderQuiz();scrollToQuiz();}
const processingDialog=document.querySelector('#processing-dialog');
let processingController=null;
function cancelProcessing(){
 processingController?.abort();processingController=null;
 processingDialog.close();workspace.removeAttribute('aria-busy');
 document.querySelector('#quiz-form button[type=submit]')?.focus();
}
function requestIdentity(){
 if(!mapRequest){const bytes=crypto.getRandomValues(new Uint8Array(32));mapRequest={requestKey:crypto.randomUUID(),token:[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')};}
 return mapRequest;
}
async function api(path,{method='GET',body,signal}={}){
 const response=await fetch(path,{method,signal,headers:{'Content-Type':'application/json',Authorization:`Bearer ${requestIdentity().token}`},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok)throw Error(data.error?.message||'The request could not be completed. Please try again.');return data;
}
async function showProcessing(){
 if(processingDialog.open)return;
 persist();workspace.setAttribute('aria-busy','true');processingDialog.showModal();
 const controller=new AbortController();processingController=controller;
 try{
  const data=await api('/api/maps',{method:'POST',body:{answers,requestKey:requestIdentity().requestKey},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(115000)])});
  if(controller.signal.aborted)return;
  mapId=data.id;result=data.result;emailAvailable=data.emailAvailable;
  renderResult();processingDialog.close();scrollToQuiz();
 }catch(error){
  if(controller.signal.aborted)return;
  processingDialog.close();const el=document.querySelector('#answer-error');el.textContent=error.message;el.hidden=false;el.focus();
 }finally{if(processingController===controller){processingController=null;workspace.removeAttribute('aria-busy');}}
}
processingDialog.addEventListener('cancel',event=>{event.preventDefault();cancelProcessing();});
document.querySelector('#cancel-processing').addEventListener('click',cancelProcessing);
function renderResult(){
 const r=result,style=STYLES.find(s=>s[0]===r.style)||STYLES[2];
 const outline=r.training?['Why it matters','What it is','How it connects','What happens','What happens','If something goes wrong','What to remember']:['Why it matters','What it is','How it connects','What happens','What happens','What happens','What to remember','What to remember'];
 const sceneFocus={'Why it matters':`The moment ${r.audience.toLowerCase()} reach for the device`,'What it is':'The device and what it touches','How it connects':'The parts, people and connections','What happens':'The steps, in order','What to remember':'The one difference','The real setting':'Where and when people use it','What happens as you use it':'Step by step, as it is used','The step people get wrong':'Where the video should slow down','If something goes wrong':'What to do next'};
 app.innerHTML=`<div class="result">
  <div class="result-top"><img class="studio-logo" src="/assets/F-logo-h-b.svg" width="160" height="35" alt="F.Learning Studio"><button class="text-button" id="edit">Edit my answers</button></div>
  <section class="verdict-panel"><p class="eyebrow">Your device map · ${esc(answers.q2)} · ${esc(answers.q3)}</p><h1 class="result-title" id="question-title" tabindex="-1">${esc(r.verdict)}</h1><p class="result-sub">${esc(r.sub)}</p></section>
  <section class="result-section story-section" aria-labelledby="story-heading"><h2 id="story-heading">Your device’s story</h2><p class="section-intro">A first story in five scenes, drafted from what you told us.</p>
   <ul class="story-legend" aria-label="Scene status"><li>${icon('checkCircle')} From your description</li><li>${icon('eye')} Your material doesn’t show this</li><li>${icon('pen')} Missing: add it</li></ul>
   <ol class="story-scenes">${r.scenes.map(([title,text],i)=>{
    const scene=r.sceneData[i],missing=scene.missing,gap=Boolean(scene.tag);
    return `<li class="story-scene ${gap?'story-scene-gap':missing?'story-scene-missing':'story-scene-described'}"><div class="scene-heading"><span class="story-number" aria-label="Scene ${i+1}">${missing?'!':i+1}</span><div><h3>${esc(title)}</h3><small>${esc(sceneFocus[title]||'')}</small></div></div><div class="scene-content">${missing?`<span class="scene-status status-missing">${icon('pen')} Missing</span><p>${esc(scene.guidance||text)}</p>`:`<p class="scene-fact">${esc(text)}</p>`}${!missing&&scene.confirmation?`<p class="scene-direction">${esc(scene.proposal)} To confirm: ${esc(scene.confirmation)}</p>`:''}${gap?`<p class="scene-insight">${esc(scene.tag)}</p>`:''}</div></li>`;
   }).join('')}</ol>
  </section>
  <section class="result-section" aria-labelledby="format-heading"><h2 id="format-heading">Format and price</h2><div class="format-layout"><div class="format-main"><article class="style-card"><img src="/assets/style-${style[1]}.webp" width="2000" height="1125" alt="Example frame in ${esc(r.style)} style"><div class="style-card-body"><p class="style-badge">Recommended style</p><h3>${esc(style[2])}</h3><p>${esc(r.reason)}</p></div></article><dl class="format-facts"><div><dt>Visual detail</dt><dd>${esc(r.detail)}<span>${r.detail==='Premium'?'Cinematic and impactful, built for launches, events and investors.':'Custom and polished, right for client-facing content.'}</span></dd></div><div><dt>Length</dt><dd>About ${r.minutes} minute${r.minutes===1?'':'s'}</dd></div><div><dt>Add-ons</dt><dd>${esc(r.addons.map((a,i)=>i?a.toLowerCase():a).join(' and '))}</dd></div></dl><div class="style-alternatives"><p>Other styles we make</p><ul>${STYLES.filter(s=>s!==style).map(([name,slug])=>`<li><img src="/assets/style-${slug}.webp" width="2000" height="1125" alt="" loading="lazy"><span>${esc(name)}</span></li>`).join('')}</ul></div></div><aside class="estimate-panel" aria-labelledby="estimate-label"><p class="estimate-label" id="estimate-label">Estimated project investment</p><strong class="estimate-price">${money(r.price.low)}–${money(r.price.high)}</strong><p class="estimate-note">A ballpark estimate, not a quote. Final pricing is confirmed after a project briefing.</p><a class="button estimate-cta" href="${esc(r.calculatorUrl)}" target="_blank" rel="noopener noreferrer">Adjust in the calculator ${icon('arrow')}</a><p class="estimate-caption">Opens the calculator with these choices selected. Rates dated December 3, 2026.</p></aside></div></section>
  <section class="result-cta" aria-labelledby="outline-heading"><div class="outline-offer"><h2 id="outline-heading">Get the full outline by email</h2><ul>${[`The 5 scenes above, grown into a full ${outline.length}-scene outline`,`${r.questionCount?r.questionCount+' questions':'Questions'} to take to your clinical team`,`Why this structure works for ${r.audience.toLowerCase().replace(/^your /,'')}, with the research behind it`,'What your video must do: 3 requirements'].map(x=>`<li>${esc(x)}</li>`).join('')}</ul><button class="button" id="preview-report" ${emailAvailable?'':'disabled'}>Email me the full outline</button><a class="talk-link" href="https://flearningstudio.com/contact/">Talk it through with us</a></div><picture class="offer-preview" aria-hidden="true"><source media="(prefers-reduced-motion: reduce)" srcset="/assets/device-map-outline-still.svg"><img src="/assets/device-map-outline.svg" width="480" height="480" alt="" loading="lazy"></picture></section>
  <p class="result-note">${emailAvailable?'Your full report will also be available here to read and download.':'Email delivery is temporarily unavailable. Your map and estimate are ready above.'}</p><p class="case-line">${esc(r.caseSummary?.line||'')}${r.caseSummary?.url?` <a href="${esc(r.caseSummary.url)}">${esc(r.caseSummary.urlLabel||'See how')}</a>`:''}</p><div class="result-links"><button class="text-button" id="new-map">Start a new map</button></div>
 </div>`;
 document.querySelector('#edit').onclick=()=>{step=0;mapRequest=null;mapId=null;persist();renderQuiz();scrollToQuiz();};
 document.querySelector('#new-map').onclick=reset;document.querySelector('#preview-report').onclick=showReport;
}
let reportPollTimer=null,reportRequest=null,readyReport=null;
// The report button shows the live step (from the server state) and unlocks once the report is done.
const REPORT_STEPS=['Request saved','Writing your full report','Emailing it to you'];
function setReportStatus(stage,title,message){
 const status=document.querySelector('#report-status');if(!status)return;
 const html=`<div class="report-progress report-progress-${stage}"><p class="report-progress-title">${esc(title)}</p><p class="report-progress-message">${esc(message)}</p>${stage==='queued'?`<div class="report-confirmation-actions"><button class="button" id="report-done" type="button">Back to my device map</button><button class="button secondary report-cta" id="open-report" type="button" aria-live="polite" disabled><span class="report-cta-mark" aria-hidden="true"></span><span>${REPORT_STEPS[0]}</span></button></div><p id="report-live" class="report-live-note"></p>`:''}</div>`;
 if(status.innerHTML!==html)status.innerHTML=html;
 if(stage==='queued')document.querySelector('#report-done')?.focus();
 document.querySelector('#report-done')?.addEventListener('click',()=>document.querySelector('#report-dialog').close());
 document.querySelector('#open-report')?.addEventListener('click',()=>{
  if(!readyReport||document.querySelector('#open-report').disabled)return;
  if(!document.querySelector('#download'))renderReport(readyReport);
  document.querySelector('.report-chapter')?.scrollIntoView({behavior:'smooth',block:'start'});
 });
}
// step: index of the step in progress (REPORT_STEPS.length when all are done); note: one line under the button.
function setReportLive(step,note,{error=false}={}){
 const button=document.querySelector('#open-report'),live=document.querySelector('#report-live');if(!button)return;
 // An email problem still unlocks a report that was already written.
 const done=Boolean(readyReport)&&(step>=REPORT_STEPS.length||error);
 const html=done?`<span class="report-cta-mark done" aria-hidden="true">${icon('check')}</span><span>Check full report</span>${icon('arrow')}`
  :`<span class="report-cta-mark${error?' failed':''}" aria-hidden="true"></span><span>${esc(REPORT_STEPS[Math.min(step,REPORT_STEPS.length-1)])}</span>`;
 if(button.innerHTML!==html)button.innerHTML=html;
 button.disabled=!done;button.classList.toggle('ready',done);
 if(live&&live.textContent!==note)live.textContent=note;
}
function showReport(){
 clearTimeout(reportPollTimer);if(reportRequest?.mapId!==mapId){reportRequest=null;readyReport=null;}
 document.querySelector('#report-content').innerHTML=`<div class="report-body"><h2 id="report-title">Your full device report</h2><p>We’ll prepare your report and email it when it’s ready. You won’t need to keep this page open.</p><form id="email-report-form"><label for="report-name">First name</label><input id="report-name" name="firstName" maxlength="80" autocomplete="given-name"><label for="report-email">Work email</label><input id="report-email" name="email" type="email" maxlength="254" autocomplete="email" required><label class="report-consent"><input id="report-consent" type="checkbox" required><span>Send my report to this email and share my answers with the F.Learning team for this request.</span></label><p class="error" id="report-error" role="alert" hidden></p><button class="button" type="submit">Send my full report</button></form><div id="report-status" role="status"></div></div>`;
 document.querySelector('#email-report-form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button'),error=document.querySelector('#report-error');
  if(!validWorkEmail(form.email.value)){error.textContent='Please use a valid work email address.';error.hidden=false;form.email.focus();return;}
  button.disabled=true;button.textContent='Submitting…';error.hidden=true;
  try{
   const data=await api('/api/reports',{method:'POST',body:{mapId,firstName:form.firstName.value,email:form.email.value,consent:document.querySelector('#report-consent').checked}});
   reportRequest={id:data.id,mapId,email:form.email.value.trim()};form.hidden=true;setReportStatus('queued','You’re all set',`Your request is saved. We’ll prepare your full report and email it to ${reportRequest.email} when it’s ready. You can close this window or leave the page — there’s nothing else you need to do.`);pollReport(data.id);
  }catch(e){document.querySelector('#report-status').replaceChildren();error.textContent=e.message;error.hidden=false;button.disabled=false;button.textContent='Send my full report';}
 });
 document.querySelector('#report-dialog').showModal();
 if(reportRequest?.mapId===mapId){document.querySelector('#email-report-form').hidden=true;setReportStatus('queued','Your report request is saved',`We’ll email your full report to ${reportRequest.email} when it’s ready. You can leave this page. You can watch its progress here.`);pollReport(reportRequest.id);}
}
async function pollReport(id,deliveryChecks=0){
 try{
  clearTimeout(reportPollTimer);const data=await api(`/api/reports/${id}`);if(reportRequest?.id!==id)return;
  if(data.report)readyReport=data.report;
  const open=document.querySelector('#report-dialog').open;
  if(['generation_failed','email_failed'].includes(data.state)){setReportLive(data.report?2:1,'We couldn’t finish this step. Your request is saved; please contact us for help.',{error:true});return;}
  if(data.state==='sent'){
   const delivery=data.deliveryState;
   if(delivery==='email.delivered'){setReportLive(3,`Delivered to ${reportRequest.email}. Check your inbox or Spam folder.`);return;}
   if(['email.bounced','email.failed','email.complained','email.suppressed'].includes(delivery)){setReportLive(2,'The email could not be delivered. Please contact us to check your address.',{error:true});return;}
   setReportLive(3,delivery==='email.delivery_delayed'||data.timing?.overdue?'Sent. Delivery is taking longer than usual.':`Sent to ${reportRequest.email}. Waiting for delivery confirmation.`);
   if(open&&deliveryChecks<40)reportPollTimer=setTimeout(()=>pollReport(id,deliveryChecks+1),15000);
   return;
  }
  setReportLive(data.report?2:1,data.report?`Your report is ready. Sending it to ${reportRequest.email}.`:'Writing your outline, recommendations and clinical-team questions. This usually takes under a minute.');
  if(open)reportPollTimer=setTimeout(()=>pollReport(id),2500);
 }catch{if(reportRequest?.id===id)setReportLive(1,'Status could not be refreshed. Your report continues in the background; reopen this window to check again.',{error:true});}
}
function renderReport(report){
 const sections=reportContent(report),s=report.sections;
 const paragraphs=lines=>lines.map(line=>`<p>${esc(line).replaceAll('\n','<br>')}</p>`).join('');
 const container=document.createElement('div');
 container.innerHTML=sections.map(([title,lines],i)=>{
  let body=paragraphs(lines);
  if(i===0)body=paragraphs(s.device.summary||[s.device.description]);
  if(i===1)body=`<div class="report-glance"><p class="glance-verdict">${esc(s.problem.verdict)}</p><p>${esc(s.problem.sub||s.problem.principle)}</p></div><div class="report-layer-list">${s.layers.map(l=>`<div class="report-layer ${l.priority?'priority':''}"><h4>${esc(l.part)}</h4><p>${esc(l.text)}</p><p class="report-meta">${esc(l.descriptionStatus)} · ${esc(l.materialStatus)}</p></div>`).join('')}</div><div class="coverage-scroll"><table class="coverage-table"><caption>Where the gap is</caption><thead><tr><th scope="col">Story part</th><th scope="col">Audience needs it</th><th scope="col">Material coverage*</th><th scope="col">Description</th></tr></thead><tbody>${s.layers.map(l=>`<tr class="${l.priority?'priority':''}"><th scope="row">${esc(l.part)}</th><td>${l.needed?'Yes':'—'}</td><td>${l.materialStatus.startsWith('Likely')?'Likely gap':'No gap inferred'}</td><td>${l.descriptionStatus==='Tell us more'?'To confirm':'Described'}</td></tr>`).join('')}</tbody></table></div><p class="report-meta">*Inferred from your selected formats. We have not reviewed the material itself.</p>`;
  if(i===3)body=paragraphs([s.works.principle])+`<ul class="report-requirements">${s.works.requirements.map(line=>`<li>${esc(line)}</li>`).join('')}</ul>`+(s.works.secondary?`<div class="report-secondary"><strong>Once that’s fixed, watch for ${esc(s.works.secondary.name)}</strong>${paragraphs([s.works.secondary.definition,s.works.secondary.firstFix])}</div>`:'');
  if(i===4)body=`<p class="report-meta">${esc(report.disclaimer)}</p><ol class="report-outline">${s.outline.map(scene=>`<li><h4>${scene.number}. ${esc(scene.title)}</h4><p class="report-meta">${esc(scene.layer)}</p><p class="${scene.text.startsWith('[')?'unknown':''}">${esc(scene.text)}</p></li>`).join('')}</ol>`;
  if(i===5)body=`<p>Each question closes a gap in the outline.</p><ol class="report-questions">${s.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ol>`;
  if(i===7&&s.client)body=`<div class="report-case">${paragraphs([s.client.summary||s.client.problem])}${s.client.insight?`<blockquote>“${esc(s.client.insight)}”<cite>${esc(s.client.insightBy)}</cite></blockquote>`:''}${s.client.url?`<a href="${esc(s.client.url)}">${esc(s.client.urlLabel||'Read the case study')}</a>`:''}</div>`;
  if(i===8)body=paragraphs([s.next.text])+`<a class="button" href="${esc(s.next.url)}">Book a clarity review</a><p>Or simply reply to your report email.</p>`;
  return `<section class="report-chapter"><h3>${i+1}. ${esc(title)}</h3>${body}</section>`;
 }).join('')+`<p class="report-meta">${esc(report.disclaimer)}</p><button class="button" id="download">Download report (.txt)</button>`;
 document.querySelector('.report-body').append(container);
 document.querySelector('#download').onclick=()=>{const text=formatReportText(report);const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='my-device-report.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
}
function renderCalculator(){
 const params=new URLSearchParams(location.search),style=RATES[params.get('style')]?params.get('style'):'3D',detail=['Standard','Premium'].includes(params.get('detail'))?params.get('detail'):'Standard';
 const requested=Number(params.get('minutes')),minutes=Number.isInteger(requested)&&requested>=1&&requested<=10?requested:2;
 app.innerHTML=`<div class="quiz-card calculator"><img class="studio-logo" src="/assets/F-logo-h-b.svg" width="160" height="35" alt="F.Learning Studio"><h1 class="question-title">Adjust your estimate</h1><p class="question-hint">Your recommended options are selected. Change them to explore your budget.</p><form id="calculator-form"><label for="calc-style">Animation style</label><select id="calc-style">${Object.keys(RATES).map(s=>`<option ${s===style?'selected':''}>${s}</option>`).join('')}</select><label for="calc-detail">Visual detail</label><select id="calc-detail">${['Standard','Premium'].map(d=>`<option ${d===detail?'selected':''}>${d}</option>`).join('')}</select><label for="calc-minutes">Video length (minutes)</label><input id="calc-minutes" type="number" min="1" max="10" step="1" value="${minutes}"><label class="report-consent"><input id="calc-script" type="checkbox" ${params.get('script')==='0'?'':'checked'}>Scriptwriting</label><label class="report-consent"><input id="calc-voice" type="checkbox" ${params.get('voice')==='0'?'':'checked'}>Human voice-over</label></form><div id="calculator-result" class="verdict-panel" role="status"></div><p class="result-note">Rates match the public F.Learning calculator snapshot dated December 3, 2026. Ballpark only, not a quote.</p><a href="https://flearningstudio.com/animation-cost-calculator/">Visit the F.Learning calculator</a></div>`;
 const update=()=>{const area=document.querySelector('#calculator-result');try{const p=estimate(document.querySelector('#calc-style').value,document.querySelector('#calc-detail').value,Number(document.querySelector('#calc-minutes').value),document.querySelector('#calc-script').checked,document.querySelector('#calc-voice').checked);area.textContent=`Estimated ${money(p.low)}–${money(p.high)}`;}catch{area.textContent='Choose a whole number of minutes from 1 to 10.';}};
 document.querySelector('#calculator-form').addEventListener('input',update);document.querySelector('#calculator-form').addEventListener('submit',e=>e.preventDefault());update();
}
document.querySelector('#close-report').innerHTML=icon('close');
document.querySelector('#cancel-processing').innerHTML=icon('close');
document.querySelector('.processing-confirmation').insertAdjacentHTML('afterbegin',icon('checkCircle'));
document.querySelector('#close-report').onclick=()=>document.querySelector('#report-dialog').close();
document.querySelector('#report-dialog').addEventListener('close',()=>clearTimeout(reportPollTimer));
if(location.pathname==='/calculator')renderCalculator();else renderIntro();
