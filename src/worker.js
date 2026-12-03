import { buildReport } from './reports.js';
import { sendReport,syncSheet } from './integrations.js';
export function startWorker(store,ai,env=process.env,integrations={sendReport,syncSheet}){
  let stopped=false,busy=false;
  async function tick(){
    if(stopped||busy)return;busy=true;let job;
    try{
      job=await store.claim();if(!job)return;
      const row=await store.jobData(job);
      if(job.kind==='report'){
        const plan=await ai.outline(row.answers,row.result,row.extraction);
        await store.complete(job,buildReport(row.answers,row.result,row.extraction,plan));
      }else if(job.kind==='email')await store.complete(job,null,await integrations.sendReport(row,env));
      else{await integrations.syncSheet(row,env);await store.complete(job);}
    }catch(error){
      const code=error.code||'JOB_ERROR';console.error(JSON.stringify({event:'job_failed',kind:job?.kind,jobId:job?.id,code}));
      if(job)await store.fail(job,code).catch(()=>{});
    }finally{busy=false;}
  }
  const timer=setInterval(tick,1000);timer.unref();
  return {tick,async stop(){stopped=true;clearInterval(timer);while(busy)await new Promise(resolve=>setTimeout(resolve,50));}};
}
