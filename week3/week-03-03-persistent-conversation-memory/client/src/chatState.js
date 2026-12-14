// Pure state transitions: no requests, randomness or mutations inside this module.
export const MAX_PROMPT = 4000;
export const newChat = id => ({ id, title: 'New chat', messages: [], draft: '', error: '', saved: false, loaded: true });
export function initialState(id) {
  return { activeId: id, chats: { [id]: newChat(id) }, order: [id], pending: null };
}
export const titleFrom = text => text.slice(0, 100);
export const validPrompt = text => typeof text === 'string' && !!text.trim() && text.length <= MAX_PROMPT;
function updateChat(state, id, changes) {
  if (!Object.hasOwn(state.chats, id)) return state;
  return { ...state, chats: { ...state.chats, [id]: { ...state.chats[id], ...changes } } };
}
export function chatReducer(state, action) {
  const { id } = action;
  switch (action.type) {
    case 'restore': {
      // The server list is already sorted by most recent activity.
      if (!action.records.length) return state;
      const chats = Object.fromEntries(action.records.map(row => [row.id, {
        ...newChat(row.id), title: row.title, saved: true, loaded: row.id === action.selectedId,
        messages: row.id === action.selectedId ? action.messages : []
      }]));
      return { ...state, chats, order: action.records.map(row => row.id), activeId: action.selectedId };
    }
    case 'hydrate': {
      if (!Object.hasOwn(state.chats, id)) return state;
      return { ...updateChat(state, id, { messages: action.messages, loaded: true }), activeId: id };
    }
    case 'new':
      if (Object.hasOwn(state.chats, id)) return state;
      return { ...state, activeId: id, chats: { ...state.chats, [id]: newChat(id) }, order: [id, ...state.order] };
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
        title: chat.saved ? chat.title : titleFrom(prompt), draft: '', error: '', saved: true, loaded: true
      });
      return { ...updated, pending: null, order: [id, ...state.order.filter(key => key !== id)] };
    }
    case 'failure': {
      if (state.pending?.id !== id) return state;
      const updated = updateChat(state, id, { draft: state.pending.prompt, error: action.error });
      return { ...updated, pending: null };
    }
    default: return state;
  }
}
