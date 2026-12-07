import { Store } from './src/store.js';
import { OpenAI } from './src/ai.js';
import { createServer } from './src/http.js';
import { startWorker } from './src/worker.js';
const env=process.env,ai=new OpenAI(env);
const store=env.DATABASE_URL?new Store(env.DATABASE_URL):null;
if(store)await store.init();
else console.warn('DATABASE_URL is not configured; analysis endpoints will remain unavailable.');
const server=createServer({store,ai,env});
const worker=store?startWorker(store,env,undefined,ai):null;
server.requestTimeout=90000;
server.listen(Number(env.PORT||3000),'0.0.0.0',()=>console.log(`Device Mapper: http://localhost:${server.address().port}`));
async function stop(){server.close();await worker?.stop();await store?.close();process.exit(0);}
process.once('SIGTERM',stop);process.once('SIGINT',stop);
