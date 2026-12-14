import { setTimeout as sleep } from 'node:timers/promises';
// Deliberately simulated provider for local classroom testing only.
export function mockModel(calls = [], delay = 0) {
  return { async invoke(messages) {
    calls.push(structuredClone(messages));
    if (delay) await sleep(delay);
    const prompt = messages.at(-1)[1];
    if (prompt === 'simulate-provider-error') throw new Error('Synthetic provider failure');
    const preferred = messages.slice(1).filter(m => m[0] === 'human').map(m => /preferred language is (JavaScript|Python)/i.exec(m[1])?.[1]).filter(Boolean).at(-1);
    return {content: `[SIMULATED — not Gemini] ${preferred ? `Preferred language: ${preferred}.` : 'No preferred language in supplied context.'}`};
  }};
}
