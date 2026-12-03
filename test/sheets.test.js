import test from 'node:test';
import assert from 'node:assert/strict';
import {syncSheet,SHEET_HEADERS} from '../src/integrations.js';
const env={GOOGLE_SERVICE_ACCOUNT_JSON:'{}',GOOGLE_SHEET_ID:'sheet',GOOGLE_SHEET_TAB:'Leads'};
const row={id:'report-id',created_at:new Date(),consent_at:new Date(),first_name:'=unsafe',email:'test@example.com',answers:{q1:'device',q2:'doctors',q3:'sales',q4:['parts'],q5:['deck'],q6:'',q7:''},result:{main:'False Certainty',missing:['What happens'],style:'3D',detail:'Standard',minutes:2,price:{low:9540,high:14800}}};
test('Sheet sync anchors records in column A despite blank Q6/Q7 and preserves numeric cells',async()=>{
 const calls=[];const client={async request(req){calls.push(req);return req.url.endsWith('/values/'+encodeURIComponent("'Leads'!A:A"))?{data:{values:[['Report ID'],['existing']]}}:req.url.endsWith(':batchUpdate')?{data:{}}:{data:{sheets:[{properties:{title:'Leads',sheetId:7}}]}};}};
 await syncSheet(row,env,client);
 const append=calls.at(-1).data.requests[0].appendCells;
 assert.equal(append.sheetId,7);assert.equal(append.rows[0].values.length,20);
 assert.equal(append.rows[0].values[0].userEnteredValue.stringValue,row.id);
 assert.equal(append.rows[0].values[2].userEnteredValue.stringValue,'=unsafe');
 assert.deepEqual(append.rows[0].values[16].userEnteredValue,{numberValue:9540});
 assert.ok(!calls.some(c=>c.url.includes(':append')));
});
test('Sheet sync bootstraps empty headers and skips already synced report IDs',async()=>{
 const calls=[];let duplicate=false;const client={async request(req){calls.push(req);if(req.url.includes('/values/'))return {data:{values:duplicate?[[row.id]]:[]}};if(req.url.endsWith(':batchUpdate'))return {data:{}};return {data:{sheets:[{properties:{title:'Leads',sheetId:0}}]}};}};
 await syncSheet(row,env,client);assert.equal(calls.at(-1).data.requests[0].updateCells.rows[0].values.length,SHEET_HEADERS.length);
 duplicate=true;calls.length=0;await syncSheet(row,env,client);assert.equal(calls.length,1);
});
