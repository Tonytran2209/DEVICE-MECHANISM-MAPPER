import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import { AppError } from './errors.js';
export const hash = text => createHash('sha256').update(text).digest('hex');
export class Store {
  constructor(url) { this.pool = new pg.Pool({connectionString:url,max:5,connectionTimeoutMillis:10000}); }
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
      await client.query("INSERT INTO mapper_jobs(report_id,kind) VALUES($1,'report') ON CONFLICT DO NOTHING",[rows[0].id]);
      await client.query('COMMIT');return rows[0];
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  }
  async getReport(id,token){const {rows}=await this.pool.query('SELECT r.* FROM mapper_reports r JOIN mapper_maps m ON r.map_id=m.id WHERE r.id=$1 AND m.token_hash=$2',[id,hash(token)]);if(!rows[0])throw new AppError('NOT_FOUND','Report not found.',404);return rows[0];}
  async claim(){
    const lockId=randomUUID();
    const {rows}=await this.pool.query(`UPDATE mapper_jobs SET state='working',locked_at=now(),lock_id=$1,attempts=attempts+1 WHERE id=(SELECT id FROM mapper_jobs WHERE (state='pending' AND available_at<=now()) OR (state='working' AND locked_at<now()-interval '5 minutes') ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[lockId]);return rows[0];
  }
  async jobData(job){const {rows}=await this.pool.query('SELECT r.*,m.answers,m.extraction,m.result FROM mapper_reports r JOIN mapper_maps m ON r.map_id=m.id WHERE r.id=$1',[job.report_id]);return rows[0];}
  async complete(job,report=null,providerId=null){
    const c=await this.pool.connect();try{
      await c.query('BEGIN');
      const locked=await c.query("UPDATE mapper_jobs SET state='done',lock_id=NULL,locked_at=NULL WHERE id=$1 AND lock_id=$2 RETURNING id",[job.id,job.lock_id]);
      if(!locked.rowCount){await c.query('ROLLBACK');return;}
      if(job.kind==='report'){
        await c.query("UPDATE mapper_reports SET report=$2,state='generated' WHERE id=$1",[job.report_id,report]);
        await c.query("INSERT INTO mapper_jobs(report_id,kind) VALUES($1,'email'),($1,'sheet') ON CONFLICT DO NOTHING",[job.report_id]);
      }
      if(job.kind==='email')await c.query("UPDATE mapper_reports SET state='sent',provider_id=$2,sent_at=now() WHERE id=$1",[job.report_id,providerId]);
      await c.query('COMMIT');
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }
  async fail(job,code){
    const exhausted=job.attempts>=4;
    await this.pool.query("UPDATE mapper_jobs SET state=$3,available_at=now()+$4*interval '1 second',locked_at=NULL,lock_id=NULL,error_code=$5 WHERE id=$1 AND lock_id=$2",[job.id,job.lock_id,exhausted?'failed':'pending',Math.min(3600,30*2**job.attempts),code]);
    if(exhausted&&job.kind!=='sheet')await this.pool.query("UPDATE mapper_reports SET state=$2 WHERE id=$1 AND state!='sent'",[job.report_id,job.kind==='report'?'generation_failed':'email_failed']);
  }
  async recordDelivery(eventId,providerId,type){
    const c=await this.pool.connect();try{
      await c.query('BEGIN');const inserted=await c.query('INSERT INTO mapper_webhook_events(id) VALUES($1) ON CONFLICT DO NOTHING RETURNING id',[eventId]);
      if(inserted.rowCount)await c.query('UPDATE mapper_reports SET delivery_state=$2 WHERE provider_id=$1',[providerId,type]);await c.query('COMMIT');
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }
}
