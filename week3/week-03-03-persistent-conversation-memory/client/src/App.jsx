import React, { useEffect, useReducer, useRef, useState } from 'react';
import { chatReducer, initialState, MAX_PROMPT, validPrompt } from './chatState.js';
import { sendChat, listChats, loadMessages } from './api.js';

export default function App() {
  // Generate an ID at initialization, not on render or on each send.
  const [state, dispatch] = useReducer(chatReducer, undefined, () => initialState(crypto.randomUUID()));
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [bootFailed, setBootFailed] = useState(false);
  const reading = useRef(false);
  const sending = useRef(false); // immediate guard against duplicate event submissions
  const active = state.chats[state.activeId];
  const pendingHere = state.pending?.id === active.id;
  const busy = !!state.pending || loadingHistory;
  const blocked = busy || bootFailed;
  const transcript = useRef(null);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [active.id, active.messages.length, pendingHere]);
  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const records = await listChats();
        if (records.length) {
          const selectedId = records[0].id;
          const messages = await loadMessages(selectedId);
          if (!cancelled) dispatch({ type: 'restore', records, selectedId, messages });
        }
      } catch (error) {
        if (!cancelled) { setHistoryError(error.message); setBootFailed(true); }
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }
    restore();
    return () => { cancelled = true; };
  }, []);
  const createChat = () => {
    if (!blocked && !reading.current && !sending.current) {
      setHistoryError('');
      dispatch({ type: 'new', id: crypto.randomUUID() });
    }
  };
  async function selectChat(id) {
    if (blocked || reading.current || sending.current) return;
    setHistoryError('');
    if (!state.chats[id].saved) { dispatch({ type: 'select', id }); return; }
    reading.current = true;
    setLoadingHistory(true);
    try {
      const messages = await loadMessages(id);
      dispatch({ type: 'hydrate', id, messages });
    } catch (error) { setHistoryError(error.message); }
    finally { reading.current = false; setLoadingHistory(false); }
  }
  async function handleSend(event) {
    event.preventDefault();
    if (sending.current || reading.current || blocked || !validPrompt(active.draft)) return;
    const id = active.id; // capture the originating ID before awaiting
    const prompt = active.draft;
    sending.current = true;
    dispatch({ type: 'start', id, prompt });
    try {
      const response = await sendChat(id, prompt);
      dispatch({ type: 'success', id, response });
    } catch (error) {
      dispatch({ type: 'failure', id, error: error.message });
    } finally {
      sending.current = false;
    }
  }
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">CT</span><div><strong>Code Tutor</strong><small>WEEK 03 / MEMORY LAB</small></div></div>
        <button className="new" disabled={blocked} onClick={createChat}>+ New Chat</button>
        <p className="eyebrow">CONVERSATIONS</p>
        <nav aria-label="Conversations" className="chat-list">
          {state.order.map(id => state.chats[id]).map(chat => (
            <div key={chat.id} className={`chat-row ${chat.id === active.id ? 'selected' : ''}`}>
              <button className="chat-select" aria-current={chat.id === active.id ? 'page' : undefined} disabled={blocked} onClick={() => selectChat(chat.id)} title={chat.id}>
                <span className="chat-title">{chat.title}</span><small>{chat.id.slice(0,8)}{state.pending?.id === chat.id ? ' · Thinking…' : chat.error ? ' · Failed' : ''}</small>
              </button>
            </div>
          ))}
        </nav>
        <div className="side-note"><strong>MongoDB workspace</strong><p>Successful chats reopen after refresh and server restart. Empty chats exist only on this page.</p></div>
      </aside>
      <main className="main">
        <header><div><p className="eyebrow">CODING TUTOR / ACTIVE CHAT</p><h1>{active.title}</h1><code className="id">{active.id}</code></div><span className="status">{loadingHistory ? 'Loading history…' : state.pending ? 'Request in progress' : bootFailed ? 'History unavailable' : 'Ready'}</span></header>
        <section ref={transcript} className="transcript" aria-label="Conversation transcript" aria-live="polite">
          {!active.messages.length && !pendingHere && <div className="empty"><span className="empty-mark">&lt;/&gt;</span><h2>What are we learning today?</h2><p>Start with JavaScript, React, or an interview question. Each chat has its own memory.</p><div className="suggestions">{['Explain closures with an example.','Help me practice React hooks.','Ask me an interview question.'].map(text => <button key={text} disabled={blocked} onClick={() => dispatch({type:'draft',id:active.id,text})}>{text}</button>)}</div></div>}
          {active.messages.map((message,index) => <article key={index} className={`message ${message.role}`}><strong>{message.role === 'user' ? 'You' : 'Tutor'}</strong><div>{message.content}</div></article>)}
          {pendingHere && <><article className="message user"><strong>You · sending</strong><div>{state.pending.prompt}</div></article><p role="status" className="thinking">Tutor is thinking…</p></>}
        </section>
        <form className="composer" onSubmit={handleSend}>
          {historyError && <p role="alert" className="error">{historyError} {bootFailed ? 'Refresh the page to retry.' : 'Select the conversation again to retry.'}</p>}
          {active.error && <p role="alert" className="error">{active.error} Your question is kept for retry.</p>}
          {loadingHistory && <p className="notice">Loading saved messages from MongoDB…</p>}
          <label htmlFor="prompt">Your question</label>
          <textarea id="prompt" value={active.draft} maxLength={MAX_PROMPT} disabled={blocked} onChange={event => dispatch({type:'draft',id:active.id,text:event.target.value})} placeholder="Ask a coding question or follow up…" rows={3}/>
          <div className="composer-footer"><small>{active.draft.length}/{MAX_PROMPT} characters · Synthetic classroom data only</small><button className="send" disabled={blocked || !validPrompt(active.draft)}>{pendingHere ? 'Sending…' : 'Send message ↑'}</button></div>
        </form>
      </main>
    </div>
  );
}
