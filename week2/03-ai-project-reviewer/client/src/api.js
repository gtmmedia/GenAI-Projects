export async function api(path, { method = 'GET', body, signal } = {}) {
  let response;
  try { response = await fetch(`/api${path}`, { method, signal, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Cannot reach API. Check the backend.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error || `Request failed (${response.status})`);
  return data;
}
