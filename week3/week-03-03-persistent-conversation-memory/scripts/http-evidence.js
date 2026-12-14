// Real Express processes and MongoDB; default model is explicitly simulated.
import 'dotenv/config';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFile } from 'node:fs/promises';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
const live=process.argv.includes('--live');
const idA=`evidence-${randomUUID()}`,idB=`evidence-${randomUUID()}`,unknown=`missing-${randomUUID()}`;
const records=[]; let child,port,models;
async function freePort(){const s=createServer().listen(0,'127.0.0.1');await once(s,'listening');const n=s.address().port;await new Promise(r=>s.close(r));return n;}
async function stop(){if(child && child.exitCode===null && child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}child=null;}
async function start(){port=await freePort();child=spawn(process.execPath,[live?'src/server.js':'scripts/mock-server.js'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});for(let i=0;i<120;i++){if(child.exitCode!==null)throw Error('Backend exited before readiness. Check local .env and dependencies.');try{if((await fetch(`http://127.0.0.1:${port}/health`,{signal:AbortSignal.timeout(500)})).ok)return;}catch{}await sleep(250);}throw Error('Backend readiness timeout.');}
async function req(label,path,expected,body,check=()=>true){const res=await fetch(`http://127.0.0.1:${port}${path}`,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(65000)});const data=await res.json();records.push({label,path,request:body,status:res.status,expected,response:path==='/api/conversations'&&Array.isArray(data)?data.filter(row=>[idA,idB].includes(row.id)):data,pass:res.status===expected&&check(data)});return data;}
const chat=(label,id,prompt,expected=200)=>req(label,'/api/tutor/chat',expected,{conversationId:id,prompt},data=>expected!==200||data.conversationId===id&&typeof data.response==='string'&&!!data.response.trim());
async function count(label,id,expected){const conversations=await models.Conversation.countDocuments({_id:id});const messages=await models.Message.countDocuments({conversationId:id});records.push({label,conversations,messages,expected,pass:conversations===expected[0]&&messages===expected[1]});}
let snapshot;
try{
  models=await connectDatabase();await start();
  await chat('A first turn',idA,'My preferred language is JavaScript.');await count('first turn count',idA,[1,2]);
  await chat('A follow-up',idA,'Which language?');await count('second turn count',idA,[1,4]);
  await chat('B first turn (no A context)',idB,'Which language?');
  await chat('B sets language',idB,'My preferred language is Python.');
  await stop();await start();
  await chat('A after actual backend process restart',idA,'Which language?');await count('restart count',idA,[1,6]);
  await req('list sorted latest first','/api/conversations',200,undefined,data=>{const own=data.filter(r=>[idA,idB].includes(r.id));return own.length===2&&own[0].id===idA&&own[0].title==='My preferred language is JavaScript.';});
  await req('existing history',`/api/conversations/${idA}/messages`,200,undefined,data=>data.conversationId===idA&&data.messages.length===6&&data.messages.every((m,i)=>m.role===(i%2?'assistant':'user')));
  await req('unknown conversation',`/api/conversations/${unknown}/messages`,404);
  await chat('invalid ID','bad id','Hello',400);await chat('empty prompt',idA,' ',400);
  if(!live){await chat('simulated provider failure',idA,'simulate-provider-error',502);await count('unchanged count after failure',idA,[1,6]);await chat('failed new ID',unknown,'simulate-provider-error',502);await count('no metadata after failed first turn',unknown,[0,0]);}
  snapshot={conversations:await models.Conversation.find({_id:{$in:[idA,idB]}}).lean(),messages:await models.Message.find({conversationId:{$in:[idA,idB]}}).sort({conversationId:1,createdAt:1,_id:1}).lean()};
}catch(error){records.push({label:'execution blocker',error:error.name,pass:false});console.error('Evidence stopped. Check MongoDB, provider configuration and setup.');}
finally{await stop();await disconnectDatabase();const filename=`evidence/http-${live?'live':'mock'}.json`;await writeFile(filename,JSON.stringify({kind:live?'Real Gemini + real MongoDB + real HTTP; inspect semantic quality':'Simulated provider + real MongoDB + real HTTP',records,syntheticDatabaseRecords:snapshot},null,2));console.log(`${records.filter(r=>r.pass).length}/${records.length} checks passed; ${filename}`);if(records.some(r=>!r.pass))process.exitCode=1;}
