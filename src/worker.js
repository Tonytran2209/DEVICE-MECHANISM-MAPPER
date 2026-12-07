import {buildReport} from './reports.js';
import {sendReport,syncSheet} from './integrations.js';
import {evidencePlan} from './report-plan.js';
// The report reuses the map saved at quiz time. One optional model call then rewrites the scenario, outline lines and
// clinical questions; if it fails or runs out of time, the rule-based report is sent unchanged.
export function startWorker(store,env=process.env,integrations={sendReport,syncSheet},ai=null){
 let stopped=false;const active=new Set(),timers=[];
 async function tick(kind=null,lane=kind||'manual'){
  if(stopped||active.has(lane))return;active.add(lane);let job;const start=Date.now();
  try{
   job=await store.claim(kind);if(!job)return;
   const row=await store.jobData(job);
   if(job.kind==='report'){
    const plan=row.result.narrative?{scenes:[]}:row.result.summary?.plan||evidencePlan(row.extraction);
    let report=buildReport(row.answers,row.result,row.extraction,plan);
    if(ai?.ready()&&!row.result.narrative){
     const started=Date.now();
     // Stays well inside the 90-second job lease.
     try{report=await ai.report(report,row.extraction,AbortSignal.timeout(50000));console.log(JSON.stringify({event:'report_ai_completed',reportId:row.id,durationMs:Date.now()-started}));}
     catch(error){console.warn(JSON.stringify({event:'report_rule_fallback',reportId:row.id,code:error.code||error.name,durationMs:Date.now()-started}));}
    }
    await store.complete(job,report);
   }else if(job.kind==='email')await store.complete(job,null,await integrations.sendReport(row,env));
   else{await integrations.syncSheet(row,env);await store.complete(job);}
   console.log(JSON.stringify({event:'job_completed',kind:job.kind,reportId:row.id,durationMs:Date.now()-start,requestAgeMs:Date.now()-new Date(row.created_at).getTime()}));
  }catch(error){
   const code=error.code||'JOB_ERROR';console.error(JSON.stringify({event:'job_failed',kind:job?.kind,jobId:job?.id,code,durationMs:Date.now()-start}));
   if(job)await store.fail(job,code).catch(()=>{});
  }finally{active.delete(lane);}
 }
 // Independent lanes: a slow Sheets API cannot hold an email behind it. Reports are built in milliseconds, so one lane is enough.
 for(const [lane,kind] of [['report','report'],['email-1','email'],['email-2','email'],['sheet','sheet']]){
  const timer=setInterval(()=>tick(kind,lane),1000);timer.unref();timers.push(timer);
 }
 let checking=false;
 if(store.checkDeliverySla){const timer=setInterval(async()=>{if(stopped||checking)return;checking=true;try{for(const row of await store.checkDeliverySla())console.warn(JSON.stringify({event:'delivery_sla_exceeded',reportId:row.id,state:row.state,providerAccepted:Boolean(row.provider_id),deliveryState:row.delivery_state,targetSeconds:180}));}catch{console.error(JSON.stringify({event:'delivery_sla_check_failed'}));}finally{checking=false;}},15000);timer.unref();timers.push(timer);}
 if(store.pruneLimits){const timer=setInterval(()=>store.pruneLimits().catch(()=>console.error(JSON.stringify({event:'limit_prune_failed'}))),600000);timer.unref();timers.push(timer);}
 return {tick,async stop(){stopped=true;for(const timer of timers)clearInterval(timer);while(active.size||checking)await new Promise(resolve=>setTimeout(resolve,50));}};
}
