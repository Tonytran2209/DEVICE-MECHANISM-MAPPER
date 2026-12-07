import {applyEditorial} from './editorial.js';
import {buildReport} from './reports.js';
import {sendReport,syncSheet} from './integrations.js';
import {evidencePlan} from './report-plan.js';
export function startWorker(store,ai,env=process.env,integrations={sendReport,syncSheet}){
 let stopped=false;const active=new Set(),timers=[];
 async function tick(kind=null,lane=kind||'manual'){
  if(stopped||active.has(lane))return;active.add(lane);let job;const start=Date.now();
  try{
   job=await store.claim(kind);if(!job)return;
   const row=await store.jobData(job);
   if(job.kind==='report'){
    let plan;const controller=new AbortController();let timer;
    try{
     plan=row.result.narrative?{scenes:[]}:row.result.summary?.plan?row.result.summary.plan:Date.now()-new Date(row.created_at).getTime()>45000?evidencePlan(row.extraction):await Promise.race([ai.outline(row.answers,row.result,row.extraction,controller.signal),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Planner deadline'));},45000);})]);
    }catch(error){
     plan=evidencePlan(row.extraction);
     console.warn(JSON.stringify({event:'outline_evidence_fallback',reportId:row.id,code:error.code||'PLANNER_DEADLINE_OR_UNAVAILABLE'}));
    }finally{clearTimeout(timer);}
    let report=buildReport(row.answers,row.result,row.extraction,plan);
    if(row.result.narrative)console.log(JSON.stringify({event:'report_narrative_reused',reportId:row.id,quality:row.result.narrative.quality.status,rejectedCount:row.result.narrative.quality.rejected.length}));
    const remaining=75000-(Date.now()-start);
    if(!row.result.narrative&&ai.edit&&remaining>1000){
     const editorController=new AbortController();let editorTimer;
     try{
      const draft=await Promise.race([ai.edit(report,row.extraction,editorController.signal),new Promise((_,reject)=>{editorTimer=setTimeout(()=>{editorController.abort();reject(Error('Editor deadline'));},Math.min(remaining,60000));})]);
      report=applyEditorial(report,draft);
      console.log(JSON.stringify({event:'report_editorial_approved',reportId:row.id}));
     }catch(error){console.warn(JSON.stringify({event:'report_editorial_fallback',reportId:row.id,code:error.code||'EDITOR_DEADLINE_OR_UNAVAILABLE'}));}
     finally{clearTimeout(editorTimer);}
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
 // Independent lanes: a slow model or Sheets API cannot hold an email behind it.
 for(const [lane,kind] of [['report-1','report'],['report-2','report'],['email-1','email'],['email-2','email'],['sheet','sheet']]){
  const timer=setInterval(()=>tick(kind,lane),500);timer.unref();timers.push(timer);
 }
 let checking=false;
 if(store.checkDeliverySla){const timer=setInterval(async()=>{if(stopped||checking)return;checking=true;try{for(const row of await store.checkDeliverySla())console.warn(JSON.stringify({event:'delivery_sla_exceeded',reportId:row.id,state:row.state,providerAccepted:Boolean(row.provider_id),deliveryState:row.delivery_state,targetSeconds:180}));}catch{console.error(JSON.stringify({event:'delivery_sla_check_failed'}));}finally{checking=false;}},15000);timer.unref();timers.push(timer);}
 return {tick,async stop(){stopped=true;for(const timer of timers)clearInterval(timer);while(active.size||checking)await new Promise(resolve=>setTimeout(resolve,50));}};
}
