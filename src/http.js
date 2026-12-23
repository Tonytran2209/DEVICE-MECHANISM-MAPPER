import {embedOrigins} from '../public/embed.js';
import {publicMap,customerReport} from './customer-report.js';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {normalizeAnswers} from './rules.js';
import {ruleMap} from './ai.js';
import {validWorkEmail} from '../public/mapper.js';
import {AppError} from './errors.js';
import {emailReady,verifyWebhook} from './integrations.js';
import {hash} from './store.js';
const ASSETS=new Map([
 ['/', ['index.html','text/html; charset=utf-8']],['/calculator',['index.html','text/html; charset=utf-8']],
 ...['app.js','embed.js','report-content.js','report-view.js','mapper.js','pricing.js','icons.js'].map(n=>['/'+n,[n,'text/javascript; charset=utf-8']]),
 ['/assets/F-logo-email.png',['assets/F-logo-email.png','image/png']],
 ['/assets/device-map-high-five.png',['assets/device-map-high-five.png','image/png']],
 ...['clients/uv-smart.png','clients/exem-womens-health.png','clients/cargoful.png','clients/prof-manish-chand.png'].map(n=>['/assets/'+n,['assets/'+n,'image/png']]),
 ...['style-3d.jpg','style-2d-character.jpg','style-motion-graphics.jpg'].map(n=>['/assets/'+n,['assets/'+n,'image/jpeg']]),
 ['/style.css',['style.css','text/css; charset=utf-8']],
 ...['full-outline-preview.svg','processing-high-five.svg','F-logo-h-b.svg','mechanism-map-loop.svg','mechanism-map-still.svg','device-map-outline.svg','device-map-outline-still.svg','four-parts-story.svg'].map(n=>['/assets/'+n,['assets/'+n,'image/svg+xml']]),
 ...['style-3d.webp','style-2d-character.webp','style-motion-graphics.webp'].map(n=>['/assets/'+n,['assets/'+n,'image/webp']]),
 ...['InterVariable.ttf','RethinkSans-SemiBold.ttf'].map(n=>['/assets/fonts/'+n,['assets/fonts/'+n,'font/ttf']])
]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function token(req){const t=req.headers.authorization?.replace(/^Bearer /,'');if(!t||!/^[0-9a-f]{64}$/.test(t))throw new AppError('UNAUTHORIZED','Please create a new device map.',401);return t;}
async function rawBody(req){const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>24000)throw new AppError('BODY_TOO_LARGE','Request is too large.',413);chunks.push(chunk);}return Buffer.concat(chunks).toString('utf8');}
async function jsonBody(req){if(!req.headers['content-type']?.startsWith('application/json'))throw new AppError('INVALID_CONTENT_TYPE','Use JSON.',415);try{return JSON.parse(await rawBody(req));}catch(e){if(e instanceof AppError)throw e;throw new AppError('INVALID_JSON','Request could not be read.');}}
export function createServer({store,ai,env=process.env,verifier=verifyWebhook}){
 const inflight=new Map();
 async function analyzeMap(answers,requestId){
  const cached=await store.mapByAnswers(answers);
  if(cached){console.log(JSON.stringify({event:'map_cache_hit',requestId}));return {extraction:cached.extraction,result:cached.result};}
  let useAi=ai.ready();
  // Over the hourly model budget, users still get the rule-based map instead of an error.
  if(useAi)try{await store.rate('map-global',100,3600);}catch(error){if(error.code!=='RATE_LIMITED')throw error;useAi=false;}
  if(useAi){
   const started=Date.now();
   try{const out=await ai.analyze(answers,AbortSignal.timeout(45000));console.log(JSON.stringify({event:'map_ai_completed',requestId,model:env.OPENAI_MAP_MODEL||env.OPENAI_MODEL,durationMs:Date.now()-started}));return out;}
   catch(error){if(error.code==='AI_REFUSAL')throw error;console.warn(JSON.stringify({event:'map_rule_fallback',requestId,code:error.code||error.name,durationMs:Date.now()-started}));}
  }else console.warn(JSON.stringify({event:'map_rule_fallback',requestId,code:ai.ready()?'AI_BUDGET':'AI_NOT_CONFIGURED'}));
  return ruleMap(answers);
 }
 return http.createServer(async(req,res)=>{
  const requestId=randomUUID();
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Request-ID',requestId);
  const embedded=req.url.startsWith('/?')&&new URLSearchParams(req.url.slice(2)).get('embed')==='1';
  const ancestors=embedded?"'self' "+embedOrigins.join(' '):"'self'";
  res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors ${ancestors}; base-uri 'self'; form-action 'self'`);
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
   const url=new URL(req.url,'http://localhost'),path=url.pathname;
   if(path==='/health')return send(200,{status:'ok'});
   if(path==='/api/config'&&req.method==='GET')return send(200,{analysisAvailable:Boolean(store),aiAvailable:Boolean(store&&ai.ready()),emailAvailable:Boolean(store&&emailReady(env))});
   if(path.startsWith('/api/')){
    if(!store)throw new AppError('DATABASE_NOT_CONFIGURED','The service is being configured. Please try again later.',503);
    if(req.method==='POST'&&path!=='/api/webhooks/resend'){
      const origin=req.headers.origin;
      if(origin){const expected=env.PUBLIC_APP_URL?new URL(env.PUBLIC_APP_URL).origin:`http://${req.headers.host}`;if(origin!==expected)throw new AppError('INVALID_ORIGIN','Request origin is not allowed.',403);}
      if(req.headers['sec-fetch-site']==='cross-site')throw new AppError('INVALID_ORIGIN','Request origin is not allowed.',403);
    }
    if(path==='/api/maps'&&req.method==='POST'){
      const access=token(req),body=await jsonBody(req),answers=normalizeAnswers(body.answers);
      if(!UUID.test(body.requestKey||''))throw new AppError('INVALID_REQUEST_KEY','Please retry the request.');
      const saved=await store.mapByRequest(body.requestKey,access);
      if(saved){if(JSON.stringify(saved.answers)!==JSON.stringify(answers))throw new AppError('REQUEST_CONFLICT','Answers changed. Please create a new map.',409);return send(200,{id:saved.id,result:publicMap(saved.result),emailAvailable:emailReady(env)});}
      const forwarded=env.TRUST_PROXY==='1'?req.headers['x-forwarded-for']?.split(',').at(-1)?.trim():null;
      const ip=forwarded||req.socket.remoteAddress||'unknown';
      await store.rate(`map-ip:${hash(ip)}`,20,600);
      // Identical answers in flight share one analysis, so double submits and retries cost one model call.
      const key=JSON.stringify(answers);
      let analysis=inflight.get(key);
      if(!analysis){analysis=analyzeMap(answers,requestId).finally(()=>inflight.delete(key));inflight.set(key,analysis);}
      const {extraction,result}=await analysis;
      const row=await store.saveMap(body.requestKey,access,answers,extraction,result);
      return send(201,{id:row.id,result:publicMap(row.result),emailAvailable:emailReady(env)});
    }
    if(path==='/api/reports'&&req.method==='POST'){
      const access=token(req),body=await jsonBody(req);
      if(!UUID.test(body.mapId||''))throw new AppError('INVALID_MAP','Please create a map first.');
      await store.getMap(body.mapId,access);
      if(body.consent!==true)throw new AppError('CONSENT_REQUIRED','Confirm that you want this report sent to your email.');
      if(!validWorkEmail(body.email))throw new AppError('INVALID_EMAIL','Please use a valid work email address.');
      if(typeof body.firstName!=='string'||body.firstName.length>80||/[\r\n]/.test(body.firstName))throw new AppError('INVALID_NAME','Use a first name under 80 characters.');
      if(!emailReady(env))throw new AppError('EMAIL_NOT_CONFIGURED','Email delivery is being configured. Your map is still available.',503);
      await store.rate(`report-map:${body.mapId}`,5,3600);await store.rate(`report-email:${hash(body.email.trim().toLowerCase())}`,3,3600);
      const row=await store.requestReport(body.mapId,body.email.trim().toLowerCase(),body.firstName.trim());
      return send(202,{id:row.id,state:row.state});
    }
    const reportMatch=path.match(/^\/api\/reports\/([0-9a-f-]+)$/i);
    if(reportMatch&&req.method==='GET'){
      if(!UUID.test(reportMatch[1]))throw new AppError('NOT_FOUND','Report not found.',404);
      const row=await store.getReport(reportMatch[1],token(req));
      return send(200,{id:row.id,state:row.state,deliveryState:row.delivery_state,report:row.report?customerReport(row.report):null,timing:{requestedAt:row.created_at,generatedAt:row.generated_at||null,providerAcceptedAt:row.sent_at||null,deliveredAt:row.delivered_at||null,targetSeconds:180,overdue:Date.now()-new Date(row.created_at).getTime()>180000&&!row.delivered_at&&row.delivery_state!=='email.delivered'}});
    }
    if(path==='/api/webhooks/resend'&&req.method==='POST'){
      const event=verifier(await rawBody(req),req.headers,env);
      if(['email.delivered','email.delivery_delayed','email.bounced','email.failed','email.complained','email.suppressed'].includes(event.type)&&typeof event.data?.email_id==='string'){const date=new Date(event.created_at);await store.recordDelivery(req.headers['svix-id'],event.data.email_id,event.type,Number.isFinite(date.getTime())?date:new Date());}
      return send(200,{received:true});
    }
    throw new AppError('NOT_FOUND','Endpoint not found.',404);
   }
   if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');throw new AppError('METHOD_NOT_ALLOWED','Method not allowed.',405);}
   const asset=ASSETS.get(path);if(!asset)throw new AppError('NOT_FOUND','Not found.',404);
   // Only allowlisted, repository-owned SVGs need embedded animation styles.
   // Keep scripts, external resources and document navigation disabled.
   if(asset[1]==='image/svg+xml')res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; base-uri 'none'; form-action 'none'; sandbox");
   const body=await readFile(new URL('../public/'+asset[0],import.meta.url));res.writeHead(200,{'Content-Type':asset[1],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:body);
  }catch(error){
   const status=error instanceof AppError?error.status:503,code=error instanceof AppError?error.code:'SERVICE_ERROR';
   console.error(JSON.stringify({event:'request_failed',requestId,code,status}));
   if(!res.headersSent&&!res.destroyed)send(status,{error:{code,message:error instanceof AppError?error.message:'The service is temporarily unavailable. Your answers are saved; please try again.',requestId}});
  }
 });
}
