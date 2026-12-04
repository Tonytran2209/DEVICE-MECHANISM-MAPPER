import {readFile,writeFile,mkdir} from 'node:fs/promises';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {evidencePlan} from '../src/report-plan.js';
import {OpenAI} from '../src/ai.js';
import {decide} from '../src/rules.js';
import {decorateMap,buildReport,reportHtml} from '../src/reports.js';
import {customerReport} from '../src/customer-report.js';
const [source,out]=process.argv.slice(2);if(!source||!out)throw Error('Usage: node scripts/compare-prototype.mjs Prototype.html output-directory');
const html=await readFile(source,'utf8'),start=html.indexOf('const $=s=>'),end=html.indexOf('/* ---------- UI:',start);
const engineEnd=html.indexOf('\n}',html.indexOf('function engine(a)'))+2;
const code=html.slice(start,engineEnd).replace("const $=s=>document.querySelector(s)","const $=s=>null");
const reference=vm.runInNewContext(code+";Object.fromEntries(Object.entries(EX).map(([key,ex])=>{cur=key;const r=engine(ex.a);return [key,{...ex,expected:{diagnosis:r.fail[0],verdict:r.v1,sub:r.v2,missing:r.missing,style:r.st[0],detail:r.det[0],minutes:Number(r.len.match(/\\d+/)[0]),requirements:r.req,scenes:r.scenes,client:r.cs.client}}]}))");
const env=JSON.parse(execFileSync('railway',['variable','list','-p','f9e3bb64-83de-43fa-a883-612725302a25','-s','af58e4a7-e715-4187-bc64-c3c429ca7016','-e','production','--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
const ai=new OpenAI(env);await mkdir(out,{recursive:true});const results={};
for(const [key,ex] of Object.entries(reference)){
 const extraction=await ai.extract(ex.a,AbortSignal.timeout(60000));
 const map=decorateMap(decide(ex.a,extraction));
 let plan,plannerError=null;try{plan=await ai.outline(ex.a,map,extraction,AbortSignal.timeout(60000));}catch(e){plannerError=e.code||e.message;plan=evidencePlan(extraction);}
 const report=buildReport(ex.a,map,extraction,plan);
 const actual={diagnosis:map.main,verdict:map.verdict,sub:map.sub,missing:map.missing,style:map.style,detail:map.detail,minutes:map.minutes,requirements:map.requirements,scenes:map.sceneData,client:report.sections.client?.name};
 const matches=Object.fromEntries(Object.keys(ex.expected).map(k=>[k,JSON.stringify(ex.expected[k])===JSON.stringify(actual[k])]));
 const result={input:ex.a,prototype:{...ex,expected:ex.expected},actual:{summary:actual,extraction,report:customerReport(report)},comparison:{plannerError,matches,outlineCounts:{prototype:ex.outline.length,actual:report.sections.outline.length},questionsCounts:{prototype:ex.qs.length,actual:report.sections.questions.length}}};
 await writeFile(out+'/'+key+'.json',JSON.stringify(result,null,2));
 await writeFile(out+'/'+key+'-email.html',reportHtml(report,'Test','https://device-mechanism-mapper-production.up.railway.app'));
 results[key]=result.comparison;console.log(key,JSON.stringify(result.comparison));
}
await writeFile(out+'/summary.json',JSON.stringify(results,null,2));
