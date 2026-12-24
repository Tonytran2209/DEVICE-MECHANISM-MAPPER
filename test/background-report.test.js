import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {validWorkEmail} from '../public/mapper.js';

// Runs the report dialog code from app.js against a tiny fake DOM.
function reportDialog(api){
 const elements=new Map(),calls=[],timers=[],rendered=[];
 const element=()=>({innerHTML:'',hidden:false,open:false,handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},showModal(){this.open=true;},close(){this.open=false;},replaceChildren(){this.innerHTML='';},focus(){},classList:{toggle(){}}});
 const nested=['report-done','report-live','open-report'];
 for(const id of ['report-content','email-report-form','report-status','report-error','report-dialog','report-intro',...nested])elements.set('#'+id,element());
 const form=elements.get('#email-report-form'),button={disabled:false,textContent:'Send my full report'};
 Object.assign(form,{firstName:{value:'Test'},email:{value:'lead@example.com',focus(){}},querySelector:()=>button});
 const scrolls=[],at=box=>({getBoundingClientRect:()=>box});
 Object.assign(elements.get('#report-dialog'),{querySelector:s=>at(s==='.dialog-top'?{bottom:80}:{top:500}),scrollBy:o=>scrolls.push(o.top)});
 // A nested element exists only once its parent markup has rendered it.
 const present=id=>[...elements.values()].some(el=>el.innerHTML.includes(`id="${id}"`));
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const context=vm.createContext({matchMedia:()=>({matches:false}),document:{querySelector(selector){const id=selector.slice(1);if(nested.includes(id)&&!present(id))return null;return elements.get(selector)||null;}},mapId:'map',
  esc:s=>String(s).replaceAll('<','&lt;'),icon:()=>'',validWorkEmail,clearTimeout(){},setTimeout(fn,ms){timers.push(ms);},renderReport(r){rendered.push(r);},
  api:async(...args)=>{calls.push(args);return api(...args);}});
 vm.runInContext(source.slice(source.indexOf('let reportPollTimer='),source.indexOf('function renderReport(')),context);
 context.showReport();
 return {context,elements,form,button,calls,timers,rendered,scrolls,submit:()=>form.handlers.submit({preventDefault(){},currentTarget:form})};
}
const flush=()=>new Promise(r=>setTimeout(r,0));

test('after the request is saved, progress updates live while the report is written',async()=>{
 let accept;
 const ui=reportDialog((path,opts={})=>opts.method==='POST'?new Promise(resolve=>{accept=resolve;}):{id:'report',state:'queued',report:null});
 const submitting=ui.submit();
 assert.equal(ui.button.disabled,true);
 assert.equal(ui.form.hidden,false,'do not claim success before the server commits the request');
 assert.equal(ui.elements.get('#report-status').innerHTML,'');
 accept({id:'report',state:'queued'});await submitting;await flush();
 assert.equal(ui.form.hidden,true);
 const confirmation=ui.elements.get('#report-status').innerHTML;
 assert.ok(confirmation.includes('You’re all set')&&confirmation.includes('lead@example.com'));
 assert.ok(!confirmation.includes('Check report status'),'the optional check link is replaced by live progress');
 assert.deepEqual(ui.calls.map(c=>c[0]),['/api/reports','/api/reports/report']);
 const button=ui.elements.get('#open-report');
 assert.match(button.innerHTML,/Writing your full report/);assert.equal(button.disabled,true,'locked while the report is written');
 assert.match(ui.elements.get('#report-live').textContent,/Writing your outline/);
 assert.deepEqual(ui.timers,[2500],'keeps polling while the dialog is open');
 ui.elements.get('#report-done').handlers.click();
 assert.equal(ui.elements.get('#report-dialog').open,false);
});

test('the button shows the email step, then unlocks Check full report once done',async()=>{
 const report={sections:{}};let state='generated';
 const ui=reportDialog((path,opts={})=>opts.method==='POST'?{id:'report',state:'queued'}:{id:'report',state,report});
 await ui.submit();await flush();
 const button=ui.elements.get('#open-report');
 assert.match(button.innerHTML,/Emailing it to you/);assert.equal(button.disabled,true);
 button.handlers.click();assert.deepEqual(ui.rendered,[],'a locked button opens nothing');
 state='sent';ui.context.pollReport('report');await flush();
 assert.match(button.innerHTML,/Check full report/);assert.equal(button.disabled,false);
 button.handlers.click();
 assert.deepEqual(ui.rendered,[report]);
 assert.deepEqual(ui.scrolls,[420],'only the popup scrolls, so a page around the embed stays still');
});

test('reopening the dialog resumes progress without resubmitting',async()=>{
 const ui=reportDialog((path,opts={})=>opts.method==='POST'?{id:'report',state:'queued'}:{id:'report',state:'sent',deliveryState:'email.delivered',report:{sections:{}}});
 await ui.submit();await flush();
 ui.context.showReport();await flush();
 assert.equal(ui.calls.filter(c=>c[1]?.method==='POST').length,1);
 assert.ok(ui.elements.get('#report-status').innerHTML.includes('Your report request is saved'));
 assert.match(ui.elements.get('#report-live').textContent,/Delivered to lead@example\.com/);assert.equal(ui.elements.get('#open-report').disabled,false);
});

test('a failed submission keeps the email form retryable without a saved-request confirmation',async()=>{
 const ui=reportDialog(()=>{throw Error('Request unavailable');});
 await ui.submit();
 assert.equal(ui.form.hidden,false);assert.equal(ui.button.disabled,false);
 assert.equal(ui.elements.get('#report-error').textContent,'Request unavailable');
 assert.equal(ui.elements.get('#report-status').innerHTML,'');
});
