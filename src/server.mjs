import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {handlers,setup,operations,serviceName} from './domain.mjs';
const base=dirname(fileURLToPath(import.meta.url));
export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function required(value,name){if(typeof value!=='string'||!value.trim())fail(name+' is required');return value.trim();}
export function number(value,name,min=0){if(typeof value==='string'&&!value.trim())fail(name+' must be numeric');const n=Number(value);if(!Number.isFinite(n)||n<min)fail(name+' must be at least '+min);return n;}
export function id(){return randomUUID();}
export function now(){return new Date().toISOString();}
export const words=(s)=>String(s).toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[];
export function similarity(a,b){const x=new Set(words(a)),y=new Set(words(b));return x.size&&y.size?[...x].filter(t=>y.has(t)).length/Math.sqrt(x.size*y.size):0;}
export async function completion(messages,{base=process.env.AI_BASE_URL,key=process.env.AI_API_KEY,model=process.env.AI_MODEL,temperature=0.2}={}){
 if(!base||!key||!model)return null;
 const response=await fetch(base.replace(/\/$/,'')+'/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,messages,temperature}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new Error('Model provider returned HTTP '+response.status);
 const data=await response.json();const content=data.choices?.[0]?.message?.content;
 if(typeof content!=='string')throw new Error('Invalid provider response');
 return {content,usage:data.usage||null,model:data.model||model};
}
export function createApp(filename=process.env.DB_PATH||'data/app.sqlite'){
 if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true});
 const db=new DatabaseSync(filename);db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');setup(db);
 const apiKey=process.env.APP_API_KEY;
 const dispatch=async(method,path,body={},headers={})=>{
  if(path==='/health')return {ok:true,service:serviceName};
  if(apiKey){const a=Buffer.from(String(headers.authorization||'')),b=Buffer.from('Bearer '+apiKey);if(a.length!==b.length||!timingSafeEqual(a,b))fail('Unauthorized',401);}
  if(method==='GET'&&path==='/api/operations')return operations;
  const handler=handlers[method+' '+path];if(!handler)fail('Not found',404);
  if(!body||typeof body!=='object'||Array.isArray(body))fail('A JSON object is required');
  return await handler(db,body,headers);
 };
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'&&['/','/app.js','/styles.css'].includes(url.pathname)){
   const asset=url.pathname==='/'?'index.html':url.pathname.slice(1);
   try{res.setHeader('Content-Type',asset.endsWith('.html')?'text/html; charset=utf-8':asset.endsWith('.css')?'text/css':'text/javascript');res.end(readFileSync(join(base,'../public',asset)));}catch{res.writeHead(404).end();}return;
  }
  try{
   let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>1048576)fail('Request exceeds 1 MiB',413);}
   let body={};if(raw){try{body=JSON.parse(raw);}catch{fail('Invalid JSON');}}
   const result=await dispatch(req.method,url.pathname,body,req.headers);
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(result));
  }catch(e){res.writeHead(e.status||500,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify({error:e.status?e.message:'Operation failed'}));if(!e.status)console.error(e.message);}
 });
 return {db,server,dispatch,close(){server.close();db.close();}};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const app=createApp();const port=Number(process.env.PORT||3000);app.server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(serviceName+' running on port '+port));
 const stop=()=>{app.close();process.exit(0);};process.on('SIGTERM',stop);process.on('SIGINT',stop);
}
