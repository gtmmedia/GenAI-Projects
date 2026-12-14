// Only send the selected ID and question; server owns the authoritative history.
export async function sendChat(conversationId, prompt, { fetcher = globalThis.fetch, base = '' } = {}) {
  let result;
  try {
    result = await fetcher(`${base}/api/tutor/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, prompt })
    });
  } catch {
    throw new Error('Cannot reach the tutor. Check the backend connection.');
  }
  const body = await result.json().catch(() => null);
  if (!result.ok) throw new Error(`HTTP ${result.status}: ${typeof body?.error === 'string' ? body.error : 'Request failed.'}`);
  if (body?.conversationId !== conversationId || typeof body.response !== 'string' || !body.response.trim()) {
    throw new Error('Invalid response or conversation ID mismatch.');
  }
  return body.response;
}

async function getJSON(path, { fetcher = globalThis.fetch, base = '' } = {}) {
  let result;
  try { result = await fetcher(`${base}${path}`); }
  catch { throw new Error('Cannot reach history API.'); }
  const body = await result.json().catch(() => null);
  if (!result.ok) throw new Error(`HTTP ${result.status}: ${body?.error || 'History request failed.'}`);
  return body;
}
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id) && !/[\r\n]/.test(id);
export async function listChats(options) {
  const data = await getJSON('/api/conversations', options);
  if (!Array.isArray(data) || data.some(row => !validId(row?.id) || typeof row.title !== 'string' || typeof row.updatedAt !== 'string')) throw new Error('Invalid conversation list.');
  return data;
}
export async function loadMessages(id, options) {
  const data = await getJSON(`/api/conversations/${encodeURIComponent(id)}/messages`, options);
  if (data?.conversationId !== id || !Array.isArray(data.messages) || data.messages.some(m => !['user','assistant'].includes(m?.role) || typeof m.content !== 'string')) throw new Error('Invalid conversation history.');
  return data.messages;
}
