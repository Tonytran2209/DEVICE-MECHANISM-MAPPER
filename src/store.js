import {retrySeconds} from './report-plan.js';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import { AppError } from './errors.js';
import { RULE_VERSION } from './rules.js';
export const hash = text => createHash('sha256').update(text).digest('hex');
export class Store {
  constructor(url) { this.pool = new pg.Pool({connectionString:url,max:10,connectionTimeoutMillis:10000}); }
  async init() {
    const client=await this.pool.connect();
    try { await client.query('BEGIN');await client.query("SELECT pg_advisory_xact_lock(7280195)");await client.query(await readFile(new URL('../migrations/001-initial.sql',import.meta.url),'utf8'));await client.query('COMMIT'); }
    catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  }
  async ready(){await this.pool.query('SELECT 1');}
  async close(){await this.pool.end();}
  async rate(key,limit,seconds) {
    const {rows}=await this.pool.query(`INSERT INTO mapper_limits(key,expires_at) VALUES($1,now()+$2*interval '1 second') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN mapper_limits.expires_at<now() THEN 1 ELSE mapper_limits.hits+1 END,expires_at=CASE WHEN mapper_limits.expires_at<now() THEN excluded.expires_at ELSE mapper_limits.expires_at END RETURNING hits`,[key,seconds]);
    if(rows[0].hits>limit)throw new AppError('RATE_LIMITED','Too many requests. Please try again later.',429);
  }
  async pruneLimits(){await this.pool.query('DELETE FROM mapper_limits WHERE expires_at<now()');}
  // Same answers give the same analysis, so a model result is reused instead of paid for again. Rule-only fallbacks are not reused.
  async mapByAnswers(answers){const {rows}=await this.pool.query("SELECT extraction,result FROM mapper_maps WHERE answers=$1::jsonb AND result->>'fallback' IS NULL AND result->>'ruleVersion'=$2 ORDER BY created_at DESC LIMIT 1",[JSON.stringify(answers),RULE_VERSION]);return rows[0];}
  async mapByRequest(key,token){const {rows}=await this.pool.query('SELECT * FROM mapper_maps WHERE request_key=$1 AND token_hash=$2',[key,hash(token)]);return rows[0];}
  async saveMap(key,token,answers,extraction,result){
    const {rows}=await this.pool.query('INSERT INTO mapper_maps(id,request_key,token_hash,answers,extraction,result) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(request_key) DO NOTHING RETURNING *',[randomUUID(),key,hash(token),answers,extraction,result]);
    const row=rows[0]||await this.mapByRequest(key,token);if(!row)throw new AppError('REQUEST_CONFLICT','Please start a new request.',409);return row;
  }
  async getMap(id,token){const {rows}=await this.pool.query('SELECT * FROM mapper_maps WHERE id=$1 AND token_hash=$2',[id,hash(token)]);if(!rows[0])throw new AppError('NOT_FOUND','Map not found.',404);return rows[0];}
  async requestReport(mapId,email,firstName){
    const client=await this.pool.connect();
    try{
      await client.query('BEGIN');
      const {rows}=await client.query(`INSERT INTO mapper_reports(id,map_id,email,first_name,consent_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(map_id,email) DO UPDATE SET email=excluded.email RETURNING *`,[randomUUID(),mapId,email,firstName]);
      await client.query("INSERT INTO mapper_jobs(report_id,kind) VALUES($1,'report'),($1,'sheet') ON CONFLICT DO NOTHING",[rows[0].id]);
      await client.query('COMMIT');return rows[0];
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  }
  async getReport(id,token){const {rows}=await this.pool.query('SELECT r.* FROM mapper_reports r JOIN mapper_maps m ON r.map_id=m.id WHERE r.id=$1 AND m.token_hash=$2',[id,hash(token)]);if(!rows[0])throw new AppError('NOT_FOUND','Report not found.',404);return rows[0];}
  async claim(kind=null){
    const lockId=randomUUID();
    const {rows}=await this.pool.query(`UPDATE mapper_jobs SET state='working',locked_at=now(),lock_id=$1,attempts=attempts+1 WHERE id=(SELECT id FROM mapper_jobs WHERE ($2::text IS NULL OR kind=$2) AND ((state='pending' AND available_at<=now()) OR (state='working' AND locked_at<now()-interval '90 seconds')) ORDER BY CASE kind WHEN 'email' THEN 0 WHEN 'report' THEN 1 ELSE 2 END,available_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[lockId,kind]);return rows[0];
  }
  async jobData(job){const {rows}=await this.pool.query('SELECT r.*,m.answers,m.extraction,m.result FROM mapper_reports r JOIN mapper_maps m ON r.map_id=m.id WHERE r.id=$1',[job.report_id]);return rows[0];}
  async complete(job,report=null,providerId=null){
    const c=await this.pool.connect();try{
      await c.query('BEGIN');
      const locked=await c.query("UPDATE mapper_jobs SET state='done',lock_id=NULL,locked_at=NULL WHERE id=$1 AND lock_id=$2 RETURNING id",[job.id,job.lock_id]);
      if(!locked.rowCount){await c.query('ROLLBACK');return;}
      if(job.kind==='report'){
        await c.query("UPDATE mapper_reports SET report=$2,state='generated',generated_at=now() WHERE id=$1",[job.report_id,report]);
        // Older queued requests may predate early Sheet scheduling.
        await c.query("INSERT INTO mapper_jobs(report_id,kind) VALUES($1,'email'),($1,'sheet') ON CONFLICT DO NOTHING",[job.report_id]);
      }
      if(job.kind==='email'){await c.query("UPDATE mapper_reports SET state='sent',provider_id=$2,sent_at=now() WHERE id=$1",[job.report_id,providerId]);await this.reconcileDelivery(c);}
      await c.query('COMMIT');
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }
  async fail(job,code){
    const exhausted=job.attempts>=4;
    await this.pool.query("UPDATE mapper_jobs SET state=$3,available_at=now()+$4*interval '1 second',locked_at=NULL,lock_id=NULL,error_code=$5 WHERE id=$1 AND lock_id=$2",[job.id,job.lock_id,exhausted?'failed':'pending',retrySeconds(job.attempts,job.kind),code]);
    if(exhausted&&job.kind!=='sheet')await this.pool.query("UPDATE mapper_reports SET state=$2 WHERE id=$1 AND state!='sent'",[job.report_id,job.kind==='report'?'generation_failed':'email_failed']);
  }
  async recordDelivery(eventId,providerId,type,occurredAt=new Date()){
    const c=await this.pool.connect();try{
      await c.query('BEGIN');
      await c.query('INSERT INTO mapper_webhook_events(id,provider_id,event_type,occurred_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[eventId,providerId,type,occurredAt]);
      await this.reconcileDelivery(c);
      await c.query('COMMIT');
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }
  async reconcileDelivery(client=this.pool){
    await client.query(`UPDATE mapper_reports r SET delivery_state=e.event_type,delivery_updated_at=e.occurred_at,delivered_at=CASE WHEN e.event_type='email.delivered' THEN COALESCE(r.delivered_at,e.occurred_at) ELSE r.delivered_at END FROM (SELECT DISTINCT ON(provider_id) provider_id,event_type,occurred_at FROM mapper_webhook_events WHERE provider_id IS NOT NULL ORDER BY provider_id,occurred_at DESC) e WHERE r.provider_id=e.provider_id AND (r.delivery_updated_at IS NULL OR r.delivery_updated_at<e.occurred_at) AND NOT(COALESCE(r.delivery_state,'')='email.delivered' AND e.event_type IN ('email.sent','email.delivery_delayed'))`);
  }
  async checkDeliverySla(){
    // Reconcile early webhook events that arrived before the send receipt was saved.
    await this.reconcileDelivery();
    const {rows}=await this.pool.query(`UPDATE mapper_reports SET sla_alerted_at=now() WHERE created_at<now()-interval '180 seconds' AND sla_alerted_at IS NULL AND delivered_at IS NULL AND COALESCE(delivery_state,'')!='email.delivered' RETURNING id,state,provider_id,delivery_state`);return rows;
  }
}
