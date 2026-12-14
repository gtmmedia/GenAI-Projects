// Dependency-free trace using the actual UI reducer, API helper and backend service.
import { randomUUID } from 'node:crypto';
import { initialState, chatReducer as reduce } from '../client/src/chatState.js';
import { sendChat } from '../client/src/api.js';
import { createTutorService } from '../src/services/tutor.js';
import { createMapMemory } from '../src/services/memory.js';
import { createAIService } from '../src/services/ai.js';
import { createTutorController } from '../src/controllers/tutor.js';
import { mockModel } from './mock-model.js';
const calls=[], memory=createMapMemory();
const controller=createTutorController(createTutorService(memory,createAIService(mockModel(calls))));
const fetcher=async (url,opts)=>{
  const body=JSON.parse(opts.body);const res={status(n){this.code=n;return this;},json(data){this.data=data;}};
  try{await controller.chat({body},res);}catch(e){res.status(e.status||500).json({error:e.message});}
  console.log(JSON.stringify({request:{url,body},status:res.code,response:res.data},null,2));
  return new Response(JSON.stringify(res.data),{status:res.code});
};
const A=randomUUID(), B=randomUUID();let state=initialState(A);
async function send(prompt, switchTo){const id=state.activeId;state=reduce(state,{type:'start',id,prompt});const pending=sendChat(id,prompt,{fetcher});if(switchTo)state=reduce(state,{type:'select',id:switchTo});try{state=reduce(state,{type:'success',id,response:await pending});}catch(e){state=reduce(state,{type:'failure',id,error:e.message});}}
console.log('SIMULATED PROVIDER / IN-PROCESS FETCH ADAPTER / NOT BROWSER OR REAL HTTP');
await send('My preferred language is JavaScript.');await send('Which language?');
state=reduce(state,{type:'new',id:B});await send('Which language?');await send('My preferred language is Python.',A);await send('simulate-provider-error');
console.log('Exact LangChain tuples:',JSON.stringify(calls,null,2));
console.log('UI state:',JSON.stringify(state,null,2));
console.log('Server memory:',JSON.stringify({A:memory.get(A),B:memory.get(B)},null,2));
console.log('Simulated refresh UI:',JSON.stringify(initialState(randomUUID()),null,2));
