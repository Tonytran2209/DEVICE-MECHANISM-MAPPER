import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {validWorkEmail} from '../public/mapper.js';

function reportDialog(api){
 const elements=new Map(),calls=[];
 const element=()=>({innerHTML:'',hidden:false,open:false,handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},showModal(){this.open=true;},close(){this.open=false;},replaceChildren(){this.innerHTML='';},focus(){}});
 for(const id of ['report-content','email-report-form','report-status','report-error','report-dialog','report-consent','report-done','check-report'])elements.set('#'+id,element());
 const form=elements.get('#email-report-form'),button={disabled:false,textContent:'Send my full report'};
 Object.assign(form,{firstName:{value:'Test'},email:{value:'lead@example.com',focus(){}},querySelector:()=>button});
 elements.get('#report-consent').checked=true;
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const context=vm.createContext({document:{querySelector(selector){if(['#report-done','#check-report'].includes(selector)&&!elements.get('#report-status').innerHTML.includes(selector.slice(1)))return null;return elements.get(selector)||null;}},mapId:'map',esc:s=>String(s).replaceAll('<','&lt;'),validWorkEmail,clearTimeout(){},setTimeout(){assert.fail('Confirmation must not schedule polling');},api:async(...args)=>{calls.push(args);return api(...args);}});
 vm.runInContext(source.slice(source.indexOf('let reportPollTimer='),source.indexOf('function renderReport(')),context);
 context.showReport();
 return {context,elements,form,button,calls,submit:()=>form.handlers.submit({preventDefault(){},currentTarget:form})};
}

test('email confirmation waits only for saved request, starts no polling and supports leaving/reopening',async()=>{
 let accept;
 const ui=reportDialog(()=>new Promise(resolve=>{accept=resolve;}));
 const submitting=ui.submit();
 assert.equal(ui.button.disabled,true);
 assert.equal(ui.form.hidden,false,'do not claim success before the server commits the request');
 assert.equal(ui.elements.get('#report-status').innerHTML,'');
 accept({id:'report',state:'queued'});await submitting;
 assert.equal(ui.form.hidden,true);
 assert.equal(ui.calls.length,1);
 const confirmation=ui.elements.get('#report-status').innerHTML;
 assert.ok(confirmation.includes('You’re all set'));
 assert.ok(confirmation.includes('lead@example.com'));
 assert.ok(confirmation.includes('leave the page'));
 assert.ok(!confirmation.includes('report-progress-steps'));
 ui.elements.get('#report-done').handlers.click();
 assert.equal(ui.elements.get('#report-dialog').open,false);
 ui.context.showReport();
 assert.equal(ui.calls.length,1,'reopening must not resubmit or poll automatically');
 assert.ok(ui.elements.get('#report-status').innerHTML.includes('Your report request is saved'));
});

test('a failed submission keeps the email form retryable without a saved-request confirmation',async()=>{
 const ui=reportDialog(()=>{throw Error('Request unavailable');});
 await ui.submit();
 assert.equal(ui.form.hidden,false);assert.equal(ui.button.disabled,false);
 assert.equal(ui.elements.get('#report-error').textContent,'Request unavailable');
 assert.equal(ui.elements.get('#report-status').innerHTML,'');
});

test('status and full-report preview remain available through the optional check',async()=>{
 const ui=reportDialog(async()=>({id:'report',state:'queued'}));await ui.submit();
 let checked;
 ui.context.pollReport=id=>{checked=id;};
 ui.elements.get('#check-report').handlers.click();
 assert.equal(checked,'report');
 assert.ok(ui.elements.get('#report-status').innerHTML.includes('Checking your report'));
});
