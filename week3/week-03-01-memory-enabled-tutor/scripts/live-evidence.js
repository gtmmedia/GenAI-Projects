// Opt-in: starts its own local backend, uses real Gemini calls (quota/cost), then restarts.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import 'dotenv/config';

if (!process.env.GOOGLE_API_KEY) throw new Error('Configure GOOGLE_API_KEY in .env first.');
const probe = createServer();
await new Promise((resolve,reject) => { probe.once('error',reject); probe.listen(0,'127.0.0.1',resolve); });
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const records = [];
let child;
async function start() {
  child = spawn(process.execPath,['src/server.js'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
  for(let i=0;i<80;i++) {
    if(child.exitCode!==null) throw new Error('Backend exited before readiness.');
    try { if((await fetch(base+'/health',{signal:AbortSignal.timeout(500)})).ok) return; } catch {}
    await sleep(250);
  }
  throw new Error('Backend did not become ready.');
}
async function stop() {
  if(child && child.exitCode===null && child.signalCode===null) { const exited=once(child,'exit'); child.kill(); await exited; }
  child=undefined;
}
async function call(label, path, method, body, expected) {
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(60000)});
  const text=await response.text();
  let data; try {data=JSON.parse(text);} catch {data=text;}
  records.push({label,method,path,request:body??null,status:response.status,expectedStatus:expected,response:data,statusMatches:response.status===expected});
  console.log(`${label}: HTTP ${response.status} (expected ${expected})`);
}
const chat=(label,id,prompt,route='/chat')=>call(label,'/api/tutor'+route,'POST',{conversationId:id,prompt},200);
try {
  await start();
  await chat('Stateless first','S','My preferred language is JavaScript.','/demo/stateless');
  await chat('Stateless follow-up','S','What is my preferred language?','/demo/stateless');
  await chat('Shared array A','A','My preferred language is JavaScript.','/demo/array');
  await chat('Shared array B','B','What preferred language was stated earlier?','/demo/array');
  await chat('Map A','A','My preferred language is JavaScript. Give me a tiny closure example.');
  await chat('Map B','B','My preferred language is Python.');
  await chat('Recall A','A','What is my preferred language? Simplify the previous example.');
  await chat('Recall B','B','What is my preferred language?');
  await call('Clear A','/api/tutor/conversations/A','DELETE',undefined,204);
  await chat('A after clear','A','What is my preferred language?');
  await chat('B after clearing A','B','What is my preferred language?');
  await call('Missing ID','/api/tutor/chat','POST',{prompt:'test'},400);
  await call('Blank prompt','/api/tutor/chat','POST',{conversationId:'A',prompt:' '},400);
  await stop(); await start();
  await chat('B after actual restart','B','What is my preferred language?');
} finally {
  await stop();
  await writeFile('evidence/live-results.json',JSON.stringify({kind:'Actual HTTP responses from local Gemini-backed server; semantic quality requires manual inspection',records},null,2));
  console.log('Saved evidence/live-results.json. Inspect model wording manually.');
  if(records.some(r=>!r.statusMatches)) process.exitCode=1;
}
