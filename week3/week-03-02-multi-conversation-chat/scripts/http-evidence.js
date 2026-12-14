// Actual HTTP integration on an ephemeral loopback port; model is mock by default.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createApp } from '../src/app.js';
import { createAIService } from '../src/services/ai.js';
import { createModel } from '../src/config/model.js';
import { mockModel } from './mock-model.js';
const live = process.argv.includes('--live');
const calls = [], records = [];
const model = live ? createModel() : mockModel(calls);
const invoke = createAIService(model);
const server = createApp(invoke).listen(0,'127.0.0.1');
await once(server,'listening');
const base = `http://127.0.0.1:${server.address().port}`;
const A=randomUUID(), B=randomUUID();
async function request(label,id,prompt,expected=200) {
  const body={conversationId:id,prompt};
  const res=await fetch(`${base}/api/tutor/chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
  const response=await res.json();
  records.push({label,body,status:res.status,expected,response,pass:res.status===expected&&(expected!==200||response.conversationId===id&&typeof response.response==='string'&&!!response.response.trim())});
}
try {
  await request('A first',A,'My preferred language is JavaScript.');
  await request('A follow-up',A,'Which language?');
  await request('B first (no A context)',B,'Which language?');
  await request('B sets language',B,'My preferred language is Python.');
  await request('A selected again',A,'Which language?');
  await request('B selected again',B,'Which language?');
  await request('invalid ID','bad id','hello',400);
  await request('empty prompt',A,' ',400);
  if (!live) await request('forced simulated provider failure',A,'simulate-provider-error',502);
  await request('A after failure test',A,'Which language?');
} finally {
  await new Promise(resolve=>server.close(resolve));
  const filename=`evidence/http-${live?'live':'mock'}.json`;
  await writeFile(filename,JSON.stringify({kind:live?'Real Gemini HTTP calls; manually inspect semantic quality':'Actual Express HTTP calls with simulated provider; not live Gemini',records,...(!live?{modelInputs:calls}:{})},null,2));
  console.log(`Saved ${filename}: ${records.filter(r=>r.pass).length}/${records.length} status/contract checks passed.`);
  if(records.some(r=>!r.pass))process.exitCode=1;
}
