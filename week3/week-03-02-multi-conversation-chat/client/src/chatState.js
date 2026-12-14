// Pure state transitions: no requests, randomness or mutations inside this module.
export const MAX_PROMPT = 4000;
export const newChat = id => ({ id, title: 'New chat', messages: [], draft: '', error: '' });
export function initialState(id) {
  return { activeId: id, chats: { [id]: newChat(id) }, pending: null };
}
export const titleFrom = text => {
  const compact = text.trim().replace(/\s+/g, ' ');
  return compact.length > 40 ? `${compact.slice(0, 40)}…` : compact;
};
export const validPrompt = text => typeof text === 'string' && !!text.trim() && text.length <= MAX_PROMPT;
function updateChat(state, id, changes) {
  if (!Object.hasOwn(state.chats, id)) return state;
  return { ...state, chats: { ...state.chats, [id]: { ...state.chats[id], ...changes } } };
}
export function chatReducer(state, action) {
  const { id } = action;
  switch (action.type) {
    case 'new':
      if (Object.hasOwn(state.chats, id)) return state;
      return { ...state, activeId: id, chats: { ...state.chats, [id]: newChat(id) } };
    case 'select':
      return Object.hasOwn(state.chats, id) ? { ...state, activeId: id } : state;
    case 'draft':
      if (state.pending?.id === id) return state;
      return updateChat(state, id, { draft: action.text, error: '' });
    case 'start': {
      if (state.pending || !Object.hasOwn(state.chats, id) || !validPrompt(action.prompt)) return state;
      const updated = updateChat(state, id, { error: '' });
      return { ...updated, pending: { id, prompt: action.prompt } };
    }
    case 'success': {
      if (state.pending?.id !== id || !Object.hasOwn(state.chats, id)) return state;
      const chat = state.chats[id];
      const prompt = state.pending.prompt;
      const updated = updateChat(state, id, {
        messages: [...chat.messages, { role: 'user', content: prompt }, { role: 'assistant', content: action.response }],
        title: chat.messages.length ? chat.title : titleFrom(prompt), draft: '', error: ''
      });
      return { ...updated, pending: null };
    }
    case 'failure': {
      if (state.pending?.id !== id) return state;
      const updated = updateChat(state, id, { draft: state.pending.prompt, error: action.error });
      return { ...updated, pending: null };
    }
    case 'delete': {
      if (!Object.hasOwn(state.chats, id) || state.pending?.id === id) return state;
      const { [id]: removed, ...remaining } = state.chats;
      const ids = Object.keys(remaining);
      if (!ids.length) return { ...state, activeId: action.fallbackId, chats: { [action.fallbackId]: newChat(action.fallbackId) } };
      return { ...state, chats: remaining, activeId: state.activeId === id ? ids[0] : state.activeId };
    }
    default: return state;
  }
}
