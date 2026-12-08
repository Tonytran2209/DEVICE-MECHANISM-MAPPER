import {RULE_VERSION} from '../src/rules.js';
import {randomUUID} from 'node:crypto';
// In-memory store only for isolated HTTP tests; production always uses PostgreSQL.
export class TestStore{
 maps=new Map();reports=new Map();jobs=[];limits=new Map();scheduled=new Set();
 enqueue(reportId,kind){const key=reportId+kind;if(this.scheduled.has(key))return;this.scheduled.add(key);this.jobs.push({id:this.scheduled.size,report_id:reportId,kind,attempts:1});}
 async rate(key,limit){const n=(this.limits.get(key)||0)+1;this.limits.set(key,n);if(n>limit){const {AppError}=await import('../src/errors.js');throw new AppError('RATE_LIMITED','Too many requests.',429);}}
 async mapByAnswers(answers){return [...this.maps.values()].reverse().find(m=>JSON.stringify(m.answers)===JSON.stringify(answers)&&!m.result.fallback&&m.result.ruleVersion===RULE_VERSION);}
 async mapByRequest(key,token){return [...this.maps.values()].find(m=>m.request_key===key&&m.token===token);}
 async saveMap(key,token,answers,extraction,result){const row={id:randomUUID(),request_key:key,token,answers,extraction,result};this.maps.set(row.id,row);return row;}
 async getMap(id,token){const row=this.maps.get(id);if(!row||row.token!==token){const {AppError}=await import('../src/errors.js');throw new AppError('NOT_FOUND','Map not found.',404);}return row;}
 async requestReport(mapId,email,firstName){const prior=[...this.reports.values()].find(r=>r.map_id===mapId&&r.email===email);if(prior)return prior;const row={id:randomUUID(),map_id:mapId,email,first_name:firstName,state:'queued',created_at:new Date(),consent_at:new Date(),...this.maps.get(mapId)};row.id=randomUUID();this.reports.set(row.id,row);this.enqueue(row.id,'report');this.enqueue(row.id,'sheet');return row;}
 async getReport(id,token){const row=this.reports.get(id);if(!row){const {AppError}=await import('../src/errors.js');throw new AppError('NOT_FOUND','Report not found.',404);}await this.getMap(row.map_id,token);return row;}
 async claim(kind=null){const i=this.jobs.findIndex(j=>!kind||j.kind===kind);return i<0?undefined:this.jobs.splice(i,1)[0];}
 async jobData(job){return this.reports.get(job.report_id);}
 async complete(job,report,provider){const row=this.reports.get(job.report_id);if(job.kind==='report'){row.report=report;row.state='generated';row.generated_at=new Date();this.enqueue(row.id,'email');this.enqueue(row.id,'sheet');}if(job.kind==='email'){row.state='sent';row.provider_id=provider;row.sent_at=new Date();}}
 async fail(job,code){this.failed={job,code};}
 async recordDelivery(){this.eventReceived=true;}
}
