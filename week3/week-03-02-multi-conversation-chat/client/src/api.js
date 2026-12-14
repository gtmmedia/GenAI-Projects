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
