import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createStatelessMemory, createArrayMemory, createMapMemory } from '../src/services/memory.js';
import { createTutorService } from '../src/services/tutor.js';
import { createAIService, extractText } from '../src/services/ai.js';
import { createTutorController } from '../src/controllers/tutor.js';
import { validateChat, validateId } from '../src/utils/validation.js';
import { TUTOR_SYSTEM } from '../src/prompts/tutor.js';

function setup(memory = createMapMemory(), options = {}) {
  const calls = [];
  let output = 'Example response';
  let fail = false;
  const model = { async invoke(messages) {
    calls.push(messages);
    if (fail) throw new Error('simulated provider failure');
    return { content: output };
  } };
  const service = createTutorService(memory, createAIService(model), options);
  return { memory, service, calls, setOutput: x => { output = x; }, fail: x => { fail = x; } };
}
const user = content => ['human', content];
const assistant = content => ['ai', content];
const system = ['system', TUTOR_SYSTEM];

test('stateless follow-up has no previous messages', async () => {
  const { service, calls } = setup(createStatelessMemory());
  await service.chat('A', 'First');
  await service.chat('A', 'Follow-up');
  assert.deepEqual(calls, [[system, user('First')], [system, user('Follow-up')]]);
});
test('global array leaks A history into B (intentional demonstration)', async () => {
  const { service, calls } = setup(createArrayMemory(), { shared: true });
  await service.chat('A', 'JavaScript');
  await service.chat('B', 'Python');
  assert.deepEqual(calls[1], [system, user('JavaScript'), assistant('Example response'), user('Python')]);
});
test('Map selects only matching history for two IDs, with latest prompt once', async () => {
  const { service, calls, setOutput } = setup();
  setOutput('JavaScript noted'); await service.chat('A', 'My preferred language is JavaScript');
  setOutput('Python noted'); await service.chat('B', 'My preferred language is Python');
  await service.chat('A', 'Which language?');
  await service.chat('B', 'Which language?');
  assert.deepEqual(calls[1], [system, user('My preferred language is Python')]);
  assert.deepEqual(calls[2], [system, user('My preferred language is JavaScript'), assistant('JavaScript noted'), user('Which language?')]);
  assert.deepEqual(calls[3], [system, user('My preferred language is Python'), assistant('Python noted'), user('Which language?')]);
});
test('previous assistant example is included in follow-up', async () => {
  const { service, calls, setOutput } = setup();
  setOutput('const x = 1;'); await service.chat('A', 'Show example');
  await service.chat('A', 'Simplify previous example');
  assert.deepEqual(calls[1], [system, user('Show example'), assistant('const x = 1;'), user('Simplify previous example')]);
});
test('clearing one ID leaves other untouched and is idempotent', async () => {
  const { service, calls } = setup();
  await service.chat('A', 'JavaScript'); await service.chat('B', 'Python');
  service.clear('A'); service.clear('A'); service.clear('unseen');
  await service.chat('A', 'Again?'); await service.chat('B', 'Again?');
  assert.deepEqual(calls[2], [system, user('Again?')]);
  assert.deepEqual(calls[3], [system, user('Python'), assistant('Example response'), user('Again?')]);
});
test('fresh Map instance has no prior history', async () => {
  const { service } = setup(); await service.chat('A', 'Remember');
  assert.deepEqual(createMapMemory().get('A'), []);
});
test('separate Node process does not retain RAM history', () => {
  const source = new URL('../src/services/memory.js', import.meta.url).href;
  const run = code => execFileSync(process.execPath, ['--input-type=module', '-e', `import {createMapMemory} from ${JSON.stringify(source)}; const m=createMapMemory(); ${code}`], { encoding: 'utf8' }).trim();
  assert.equal(run("m.appendTurn('A','x','y'); console.log(m.get('A').length)"), '2');
  assert.equal(run("console.log(m.get('A').length)"), '0');
});
test('invalid IDs and prompts are rejected before provider call', async () => {
  const { service, calls } = setup();
  const controller = createTutorController(service);
  for (const body of [{ prompt:'ok' }, {conversationId:'a b',prompt:'ok'}, {conversationId:'a\n',prompt:'ok'}, {conversationId:'a',prompt:' '}, {conversationId:'a',prompt:42}, {conversationId:'a',prompt:'x'.repeat(4001)}, null]) {
    await assert.rejects(controller.chat({body}, {}), {status:400});
  }
  assert.equal(calls.length, 0);
  assert.throws(() => validateId('x'.repeat(101)), {status:400});
  assert.equal(validateId('x'.repeat(100)).length, 100);
  assert.equal(validateChat({conversationId:'a-1_B',prompt:'  question  '}).prompt, '  question  ');
});
test('provider failure leaves successful-turn history unchanged', async () => {
  const { service, memory, fail } = setup();
  await service.chat('A','first'); const prior = memory.get('A');
  fail(true); await assert.rejects(service.chat('A','failed'), {status:502});
  assert.deepEqual(memory.get('A'), prior);
  fail(false); await service.chat('A','retry'); assert.equal(memory.get('A').length,4);
});
test('blank/missing provider response is not stored', async () => {
  const { service, memory, setOutput } = setup();
  for (const output of ['  ', [], undefined]) {
    setOutput(output); await assert.rejects(service.chat('A','x'), {status:502});
    assert.deepEqual(memory.get('A'), []);
  }
});
test('text extraction supports content blocks but excludes metadata', () => {
  assert.equal(extractText([{type:'text',text:'one'},{type:'reasoning',text:'secret'},{type:'text',text:'two'}]),'one\ntwo');
});
test('read copies cannot mutate stored messages', () => {
  const memory = createMapMemory(); memory.appendTurn('A','x','y');
  const read = memory.get('A'); read[0].content='changed'; read.pop();
  assert.equal(memory.get('A').length,2); assert.equal(memory.get('A')[0].content,'x');
});
test('overlapping same-ID turn and clear are rejected; another ID can run', async () => {
  let resolveA;
  const memory = createMapMemory();
  const service = createTutorService(memory, messages => messages.at(-1).content === 'slow' ? new Promise(resolve => {resolveA=resolve;}) : Promise.resolve('fast'));
  const running = service.chat('A','slow');
  await assert.rejects(service.chat('A','second'), {status:409});
  assert.throws(() => service.clear('A'), {status:409});
  await service.chat('B','other'); resolveA('done'); await running;
  assert.equal(memory.get('A').length,2); assert.equal(memory.get('B').length,2);
});
test('controller returns required 200 body and 204 on clear', async () => {
  const { service } = setup(); const controller = createTutorController(service);
  const res = { status(code){this.code=code; return this;}, json(body){this.body=body;}, end(){this.ended=true;} };
  await controller.chat({body:{conversationId:'A',prompt:'hello'}},res);
  assert.equal(res.code,200); assert.deepEqual(res.body,{conversationId:'A',response:'Example response'});
  controller.clear({params:{id:'A'}},res); assert.equal(res.code,204); assert.equal(res.ended,true);
});
