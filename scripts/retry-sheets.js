import {Store} from '../src/store.js';
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is required');
if(!process.env.GOOGLE_SERVICE_ACCOUNT_JSON||!process.env.GOOGLE_SHEET_ID)throw Error('Configure Google credentials and Sheet ID first');
const store=new Store(process.env.DATABASE_URL);
try{const result=await store.pool.query("UPDATE mapper_jobs SET state='pending',attempts=0,available_at=now(),error_code=NULL WHERE kind='sheet' AND state='failed'");console.log(`Queued ${result.rowCount} failed Sheet jobs. Email jobs were not changed.`);}finally{await store.close();}
