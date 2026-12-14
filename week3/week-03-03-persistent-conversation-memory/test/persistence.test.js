import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeModels } from './fake-models.js';
import { createMongoMemory } from '../src/services/mongoMemory.js';
import { createTutorService } from '../src/services/tutor.js';
import { createTutorController } from '../src/controllers/tutor.js';
import { createAIService } from '../src/services/ai.js';
const fixture = () => {
  const models = fakeModels(); const memory = createMongoMemory(models); const inputs = [];
  const invoke = async messages => { inputs.push(structuredClone(messages)); return 'Synthetic response'; };
  const tutor = createTutorService(memory, invoke);
  return { ...models, memory, inputs, invoke, tutor };
};
const status = code => error => error.status === code;
test('first turn: one metadata record, two ordered messages and one current prompt', async () => {
  const f=fixture(); assert.deepEqual(await f.tutor.chat('A','Hello'),{conversationId:'A',response:'Synthetic response'});
  assert.equal(f.db.conversations.size,1); assert.equal(f.db.conversations.get('A').title,'Hello');
  assert.deepEqual(f.db.messages.map(m=>m.role),['user','assistant']);
  assert.deepEqual(f.inputs[0].map(m=>m.role),['system','user']);
  assert.deepEqual(f.db.calls.find(c=>c[0]==='Conversation.updateOne').slice(1),[{_id:'A'},{$setOnInsert:{title:'Hello'}},{upsert:true,runValidators:true}]);
});
test('second turn preserves first title and creation time, updates activity and passes prior assistant', async () => {
  const f=fixture(); const long='x'.repeat(120); await f.tutor.chat('A',long); const first=f.db.conversations.get('A');
  await f.tutor.chat('A','Explain again'); const updated=f.db.conversations.get('A');
  assert.equal(updated.title,long.slice(0,100)); assert.equal(updated.createdAt,first.createdAt); assert.ok(updated.updatedAt>first.updatedAt);
  assert.equal(f.db.messages.length,4); assert.deepEqual(f.inputs[1].map(m=>m.role),['system','user','assistant','user']);
  assert.equal(f.inputs[1].at(-2).content,'Synthetic response'); assert.equal(f.inputs[1].filter(m=>m.content==='Explain again').length,1);
});
test('new service reads prior database history (simulated restart, not real DB)', async () => {
  const f=fixture(); await f.tutor.chat('A','My preferred language is JavaScript');
  const restarted=createTutorService(createMongoMemory(f),f.invoke); await restarted.chat('A','Which language?');
  assert.equal(f.inputs[1][1].content,'My preferred language is JavaScript');
});
test('different IDs are isolated, including prototype-like strings', async () => {
  const f=fixture(); await f.tutor.chat('A','JavaScript'); await f.tutor.chat('__proto__','Python');
  assert.deepEqual(f.inputs[1].map(m=>m.role),['system','user']); assert.equal((await f.memory.read('A')).messages[0].content,'JavaScript');
  assert.equal((await f.memory.read('__proto__')).messages[0].content,'Python');
});
test('history query uses exact ID, compound order, projection and lean; tie breaker is deterministic',async()=>{
  const f=fixture(); await f.tutor.chat('A','Hello'); f.db.messages.reverse();
  const rows=await f.memory.get('A'); assert.deepEqual(rows,[{role:'user',content:'Hello'},{role:'assistant',content:'Synthetic response'}]);
  assert.ok(f.db.calls.some(c=>c[0]==='Message.find'&&c[1].conversationId==='A'));
  assert.ok(f.db.calls.some(c=>c[0]==='Message'&&c[1]==='sort'&&c[2].createdAt===1&&c[2]._id===1));
  assert.ok(f.db.calls.some(c=>c[0]==='Message'&&c[1]==='lean'));
});
test('list sorts latest activity first and returns only public fields, no model invocation',async()=>{
  const f=fixture(); await f.tutor.chat('A','First'); await f.tutor.chat('B','Second'); await f.tutor.chat('A','Third');
  const list=await f.memory.list(); assert.deepEqual(list.map(r=>r.id),['A','B']); assert.equal(list[0].title,'First');
  assert.deepEqual(Object.keys(list[0]),['id','title','updatedAt']); assert.equal(f.inputs.length,3);
});
test('unknown retrieval returns 404 without calling AI',async()=>{
  const f=fixture(); await assert.rejects(f.memory.read('missing'),status(404)); assert.equal(f.inputs.length,0);
});
test('provider rejection leaves existing and new conversation records unchanged',async()=>{
  const f=fixture(); await f.tutor.chat('A','Hello'); const snapshot=structuredClone(f.db.conversations.get('A'));
  const bad=createTutorService(f.memory,async()=>{throw Error('secret provider error');});
  await assert.rejects(bad.chat('A','Fail'),status(502)); await assert.rejects(bad.chat('B','Fail'),status(502));
  assert.deepEqual(f.db.conversations.get('A'),snapshot); assert.equal(f.db.conversations.size,1); assert.equal(f.db.messages.length,2);
});
test('empty provider output creates nothing',async()=>{
  const f=fixture(); await assert.rejects(createTutorService(f.memory,async()=> '  ').chat('A','Hi'),status(502)); assert.equal(f.db.conversations.size,0);
});
test('database read failure is not a provider failure and invokes no model',async()=>{
  const f=fixture(); f.db.failRead=true; await assert.rejects(f.tutor.chat('A','Hi'),e=>!e.status&&/database read/.test(e.message)); assert.equal(f.inputs.length,0);
});
test('upsert failure rejects success and creates no messages',async()=>{
  const f=fixture(); f.db.failUpsert=true; await assert.rejects(f.tutor.chat('A','Hi'),/upsert error/); assert.equal(f.db.messages.length,0); assert.equal(f.inputs.length,1);
});
test('insert failure leaves metadata; no false success and no atomicity claim',async()=>{
  const f=fixture(); f.db.failInsert=true; await assert.rejects(f.tutor.chat('A','Hi'),/insert failure/); assert.equal(f.db.conversations.size,1); assert.equal(f.db.messages.length,0);
});
test('ordered insert may leave one message after partial failure',async()=>{
  const f=fixture(); f.db.partialInsert=true; await assert.rejects(f.tutor.chat('A','Hi'),/first message/); assert.equal(f.db.messages.length,1); assert.equal(f.db.messages[0].role,'user');
});
test('controller rejects invalid IDs and empty/oversized prompts before any query',async()=>{
  const f=fixture(); const c=createTutorController(f.tutor,f.memory); for(const body of [{prompt:'Hi'},{conversationId:'bad id',prompt:'Hi'},{conversationId:'A',prompt:' '},{conversationId:'A',prompt:'x'.repeat(4001)}]) await assert.rejects(c.chat({body},{}),status(400));
  await assert.rejects(c.messages({params:{id:'bad id'}},{}),status(400)); assert.equal(f.db.calls.length,0);
});
test('HTTP success is not sent until database append resolves',async()=>{
  let release, entered; const waiting=new Promise(r=>release=r); const started=new Promise(r=>entered=r); let sent=false;
  const memory={get:async()=>[],appendTurn:async()=>{entered();await waiting;}};
  const c=createTutorController(createTutorService(memory,async()=> 'answer'),memory);
  const run=c.chat({body:{conversationId:'A',prompt:'Hi'}},{status(code){assert.equal(code,200);return this;},json(){sent=true;}});
  await started; assert.equal(sent,false);release();await run;assert.equal(sent,true);
});
test('same-ID guard rejects overlap; releases on failure; different IDs run independently',async()=>{
  const f=fixture(); let release;const wait=new Promise(r=>release=r);const service=createTutorService(f.memory,async messages=>{if(messages.at(-1).content==='hold'){await wait;throw Error('fail');}return 'ok';});
  const pending=service.chat('A','hold'); await assert.rejects(service.chat('A','second'),status(409)); await service.chat('B','independent');release();await assert.rejects(pending,status(502)); await service.chat('A','retry');assert.equal(f.db.messages.length,4);
});
test('actual AI adapter transforms stored roles into LangChain tuples',async()=>{
  let input;const invoke=createAIService({async invoke(messages){input=messages;return {content:[{type:'text',text:'result'}]};}});
  assert.equal(await invoke([{role:'system',content:'S'},{role:'user',content:'U'},{role:'assistant',content:'A'}]),'result');assert.deepEqual(input,[['system','S'],['human','U'],['ai','A']]);
});
