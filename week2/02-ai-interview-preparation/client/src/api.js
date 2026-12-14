export async function api(path, body, signal) {
  const options = body === undefined ? { signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal };
  let response;
  try { response = await fetch(`/api${path}`, options); }
  catch (error) { if (error.name === 'AbortError') throw error; throw new Error('Cannot reach the server. Check that the backend is running.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error || `Request failed (${response.status})`);
  return data;
}
