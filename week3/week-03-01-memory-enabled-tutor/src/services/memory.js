// Store plain role/content pairs; no LangChain memory abstraction.
const copy = messages => messages.map(message => ({ ...message }));
const pair = (prompt, response) => [
  { role: 'user', content: prompt },
  { role: 'assistant', content: response }
];

export function createStatelessMemory() {
  return { get: () => [], appendTurn: () => {} };
}

// Deliberately unsafe demonstration: every ID reads the same array.
export function createArrayMemory() {
  const history = [];
  return {
    get: () => copy(history),
    appendTurn: (_id, prompt, response) => history.push(...pair(prompt, response))
  };
}

// Final milestone: each ID has its own history array.
export function createMapMemory() {
  const conversations = new Map();
  return {
    get(id) { return copy(conversations.get(id) ?? []); },
    appendTurn(id, prompt, response) {
      if (!conversations.has(id)) conversations.set(id, []);
      conversations.get(id).push(...pair(prompt, response));
    },
    clear(id) { conversations.delete(id); }
  };
}
