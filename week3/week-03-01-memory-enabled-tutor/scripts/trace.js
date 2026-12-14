// Synthetic inputs only. This captures actual tuples passed to a fake LangChain model.
import { createStatelessMemory, createArrayMemory, createMapMemory } from '../src/services/memory.js';
import { createTutorService } from '../src/services/tutor.js';
import { createAIService } from '../src/services/ai.js';

for (const [mode, memory] of [['STATELESS',createStatelessMemory()],['SHARED ARRAY',createArrayMemory()],['ISOLATED MAP',createMapMemory()]]) {
  console.log(`\n=== ${mode} — SIMULATED MODEL, NOT GEMINI ===`);
  const model = { async invoke(messages) {
    console.log(JSON.stringify(messages, null, 2));
    return {content:'Synthetic assistant response (test double)'};
  }};
  const tutor = createTutorService(memory, createAIService(model), {shared:mode==='SHARED ARRAY'});
  for (const [id,prompt] of [['A','My preferred language is JavaScript.'],['B','My preferred language is Python.'],['A','Which language did I prefer?']]) {
    console.log(`\nConversation ${id}:`); await tutor.chat(id,prompt);
  }
}
