import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initialState, chatReducer as reduce, validPrompt } from '../client/src/chatState.js';
import { sendChat } from '../client/src/api.js';
import { createTutorService } from '../src/services/tutor.js';
import { createMapMemory } from '../src/services/memory.js';
import { createAIService } from '../src/services/ai.js';
import { createTutorController } from '../src/controllers/tutor.js';
const A = randomUUID(), B = randomUUID();
const turn = (state,id,prompt,response) => reduce(reduce(state,{type:'start',id,prompt}),{type:'success',id,response});
const setup = () => {
  const calls=[], requests=[];
  const memory=createMapMemory();
  const service=createTutorService(memory,createAIService({async invoke(messages){calls.push(messages);if(messages.at(-1)[1]==='fail')throw Error('synthetic');return {content:'SIMULATED answer'};}}));
  const controller=createTutorController(service);
  const fetcher=async (url,options)=>{
    const body=JSON.parse(options.body);requests.push({url,body});
    const res={status(n){this.code=n;return this;},json(data){this.data=data;}};
    try{await controller.chat({body},res);return new Response(JSON.stringify(res.data),{status:res.code});}
    catch(e){return new Response(JSON.stringify({error:e.message}),{status:e.status||500});}
  };
  return {calls,requests,memory,fetcher};
};
test('two sends in A keep the same UUID in the actual API helper payload',async()=>{
  const {fetcher,requests,calls}=setup();
  await sendChat(A,'JavaScript',{fetcher}); await sendChat(A,'Which language?',{fetcher});
  assert.deepEqual(requests.map(r=>r.body.conversationId),[A,A]);
  assert.deepEqual(calls[1].slice(1),[['human','JavaScript'],['ai','SIMULATED answer'],['human','Which language?']]);
});
test('new chat has a distinct ID and blank transcript; switching restores A',()=>{
  const original=turn(initialState(A),A,'First question','First reply');
  let state=reduce(original,{type:'new',id:B});
  assert.notEqual(A,B);assert.equal(state.activeId,B);assert.deepEqual(state.chats[B].messages,[]);
  state=reduce(state,{type:'select',id:A});assert.equal(state.activeId,A);assert.deepEqual(state.chats[A].messages,original.chats[A].messages);
});
test('new conversation API invocation receives no A context',async()=>{
  const {fetcher,calls}=setup();await sendChat(A,'JavaScript',{fetcher});await sendChat(B,'Which language?',{fetcher});
  assert.equal(calls[1].length,2);assert.deepEqual(calls[1][1],['human','Which language?']);
});
test('in-flight reply after switch is appended only to originating A',async()=>{
  let finish;const fetcher=()=>new Promise(resolve=>{finish=resolve;});
  let state=reduce(initialState(A),{type:'start',id:A,prompt:'React'});
  const promise=sendChat(A,'React',{fetcher});state=reduce(state,{type:'new',id:B});
  finish(new Response(JSON.stringify({conversationId:A,response:'Hooks'})));
  state=reduce(state,{type:'success',id:A,response:await promise});
  assert.equal(state.activeId,B);assert.equal(state.chats[A].messages[1].content,'Hooks');assert.equal(state.chats[B].messages.length,0);
});
test('second send is blocked while pending and origin cannot be deleted',()=>{
  let state=reduce(initialState(A),{type:'start',id:A,prompt:'slow'});state=reduce(state,{type:'new',id:B});
  assert.equal(reduce(state,{type:'start',id:B,prompt:'other'}),state);
  assert.equal(reduce(state,{type:'delete',id:A,fallbackId:randomUUID()}),state);
});
test('502 keeps prior successful UI and backend history and restores draft',async()=>{
  const {fetcher,memory}=setup();const response=await sendChat(A,'ok',{fetcher});
  let state=turn(initialState(A),A,'ok',response);const prior=state.chats[A].messages;const before=memory.get(A);
  state=reduce(state,{type:'start',id:A,prompt:'fail'});
  try{await sendChat(A,'fail',{fetcher});assert.fail('expected rejection');}catch(error){assert.match(error.message,/502/);state=reduce(state,{type:'failure',id:A,error:error.message});}
  assert.deepEqual(state.chats[A].messages,prior);assert.deepEqual(memory.get(A),before);assert.equal(state.chats[A].draft,'fail');assert.match(state.chats[A].error,/502/);assert.equal(state.pending,null);
});
test('failure after switching appears in A only',()=>{
  let state=reduce(initialState(A),{type:'start',id:A,prompt:'x'});state=reduce(state,{type:'new',id:B});state=reduce(state,{type:'failure',id:A,error:'HTTP 502'});
  assert.equal(state.activeId,B);assert.equal(state.chats[B].error,'');assert.equal(state.chats[A].error,'HTTP 502');
});
test('reject empty or oversized input and invalid backend IDs',async()=>{
  for(const value of ['','  ','x'.repeat(4001),null])assert.equal(validPrompt(value),false);
  assert.equal(validPrompt('  x  '),true);
  const {fetcher,calls}=setup();await assert.rejects(sendChat('bad id','hello',{fetcher}),/400/);assert.equal(calls.length,0);
});
test('response mismatch, empty response and network failure reject',async()=>{
  for(const data of [{conversationId:B,response:'bad'},{conversationId:A,response:' '}])await assert.rejects(sendChat(A,'x',{fetcher:async()=>new Response(JSON.stringify(data))}),/Invalid response/);
  await assert.rejects(sendChat(A,'x',{fetcher:async()=>{throw Error('network');}}),/Cannot reach/);
});
test('refresh resets UI while existing server Map retains history',async()=>{
  const {fetcher,memory}=setup();await sendChat(A,'x',{fetcher});const fresh=initialState(B);assert.deepEqual(Object.keys(fresh.chats),[B]);assert.equal(fresh.chats[B].messages.length,0);assert.equal(memory.get(A).length,2);
});
test('local deletion does not clear backend; final local deletion creates new blank chat',async()=>{
  const {fetcher,memory}=setup();await sendChat(A,'x',{fetcher});const state=reduce(initialState(A),{type:'delete',id:A,fallbackId:B});assert.equal(state.activeId,B);assert.equal(state.chats[A],undefined);assert.equal(memory.get(A).length,2);
});
test('immutable updates retain original state and first-message title',()=>{
  const original=initialState(A);const first=turn(original,A,'  Explain   closures ','answer');const second=turn(first,A,'follow-up','reply');assert.deepEqual(original.chats[A].messages,[]);assert.equal(first.chats[A].messages.length,2);assert.equal(second.chats[A].title,'Explain closures');assert.equal(second.chats[A].messages.length,4);
});
