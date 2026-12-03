import { GoogleAuth } from 'google-auth-library';
import { createHmac,timingSafeEqual } from 'node:crypto';
import { AppError } from './errors.js';
import { reportHtml,reportText } from './reports.js';
export const emailReady=env=>Boolean(env.RESEND_API_KEY&&env.EMAIL_FROM&&env.EMAIL_REPLY_TO&&env.PUBLIC_APP_URL);
export const sheetsReady=env=>Boolean(env.GOOGLE_SERVICE_ACCOUNT_JSON&&env.GOOGLE_SHEET_ID);
export async function sendReport(row,env=process.env,fetcher=fetch){
  if(!emailReady(env))throw new AppError('EMAIL_NOT_CONFIGURED','Email delivery is not configured.',503);
  // Resend retains keys for 24h; never retry ambiguous sends outside that window.
  if(Date.now()-new Date(row.created_at).getTime()>23*3600000)throw new AppError('EMAIL_REVIEW_REQUIRED','Report delivery needs manual review.',503);
  const response=await fetcher('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`device-report/${row.id}`},body:JSON.stringify({from:env.EMAIL_FROM,to:[row.email],reply_to:env.EMAIL_REPLY_TO,subject:row.report.subject,html:reportHtml(row.report,row.first_name,env.PUBLIC_APP_URL),text:reportText(row.report,row.first_name)})});
  if(!response.ok)throw new AppError('EMAIL_PROVIDER_ERROR','Email delivery failed.',503);
  const body=await response.json();if(!body.id)throw new AppError('EMAIL_PROVIDER_ERROR','Missing email receipt.',503);return body.id;
}
export function verifyWebhook(body,headers,env=process.env){
  if(!env.RESEND_WEBHOOK_SECRET)throw new AppError('WEBHOOK_NOT_CONFIGURED','Webhook not configured.',503);
  try{
    const id=headers['svix-id'],timestamp=headers['svix-timestamp'],signatures=headers['svix-signature'];
    if(typeof id!=='string'||id.length>200||typeof timestamp!=='string'||!/^\d+$/.test(timestamp)||typeof signatures!=='string'||Math.abs(Date.now()/1000-Number(timestamp))>300)throw Error('Invalid headers');
    const key=Buffer.from(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/,''),'base64');
    const expected=createHmac('sha256',key).update(`${id}.${timestamp}.${body}`).digest();
    const valid=signatures.split(' ').some(signature=>{const [version,value]=signature.split(',');if(version!=='v1'||!value)return false;const supplied=Buffer.from(value,'base64');return supplied.length===expected.length&&timingSafeEqual(supplied,expected);});
    if(!valid)throw Error('Signature mismatch');
    return JSON.parse(body);
  }catch{throw new AppError('INVALID_SIGNATURE','Invalid webhook signature.',400);}
}
const rawCell=value=>String(value??'').replace(/^[=+@-]/,"'$&");
export async function syncSheet(row,env=process.env){
  if(!sheetsReady(env))throw new AppError('SHEETS_NOT_CONFIGURED','Google Sheets is not configured.',503);
  let credentials;try{credentials=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);}catch{throw new AppError('SHEETS_NOT_CONFIGURED','Google credential is invalid.',503);}
  const auth=new GoogleAuth({credentials,scopes:['https://www.googleapis.com/auth/spreadsheets']});
  const client=await auth.getClient();const base=`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env.GOOGLE_SHEET_ID)}/values/`;
  const tab=env.GOOGLE_SHEET_TAB||'Leads', escapedTab=`'${tab.replaceAll("'","''")}'`;
  // A dedicated append-only sheet + report ID makes retries recoverable after a timeout.
  const existing=await client.request({url:base+encodeURIComponent(`${escapedTab}!A:A`),timeout:20000});
  if((existing.data.values||[]).some(([id])=>id===row.id))return;
  const a=row.answers,m=row.result;
  const values=[row.id,new Date(row.created_at).toISOString(),row.first_name,row.email,...['q1','q2','q3','q4','q5','q6','q7'].map(k=>Array.isArray(a[k])?a[k].join('; '):a[k]),m.main,m.missing.join('; '),m.style,m.detail,m.minutes,m.price.low,m.price.high,'Report requested',new Date(row.consent_at).toISOString()];
  await client.request({url:base+encodeURIComponent(`${escapedTab}!A:T`)+':append',method:'POST',params:{valueInputOption:'RAW',insertDataOption:'INSERT_ROWS'},data:{values:[values.map(rawCell)]},timeout:20000});
}
