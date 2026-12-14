import React, { useEffect, useReducer, useRef } from 'react';
import { chatReducer, initialState, MAX_PROMPT, validPrompt } from './chatState.js';
import { sendChat } from './api.js';

export default function App() {
  // Generate an ID at initialization, not on render or on each send.
  const [state, dispatch] = useReducer(chatReducer, undefined, () => initialState(crypto.randomUUID()));
  const sending = useRef(false); // immediate guard against duplicate event submissions
  const active = state.chats[state.activeId];
  const pendingHere = state.pending?.id === active.id;
  const busy = !!state.pending;
  const transcript = useRef(null);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [active.id, active.messages.length, pendingHere]);
  const createChat = () => dispatch({ type: 'new', id: crypto.randomUUID() });
  const deleteChat = id => {
    // Local only: the backend Map keeps this ID until cleared or restarted.
    dispatch({ type: 'delete', id, fallbackId: crypto.randomUUID() });
  };
  async function handleSend(event) {
    event.preventDefault();
    if (sending.current || busy || !validPrompt(active.draft)) return;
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
        <button className="new" onClick={createChat}>+ New Chat</button>
        <p className="eyebrow">CONVERSATIONS</p>
        <nav aria-label="Conversations" className="chat-list">
          {Object.values(state.chats).map(chat => (
            <div key={chat.id} className={`chat-row ${chat.id === active.id ? 'selected' : ''}`}>
              <button className="chat-select" aria-current={chat.id === active.id ? 'page' : undefined} onClick={() => dispatch({type:'select', id:chat.id})} title={chat.id}>
                <span className="chat-title">{chat.title}</span><small>{chat.id.slice(0,8)}{state.pending?.id === chat.id ? ' · Thinking…' : chat.error ? ' · Failed' : ''}</small>
              </button>
              <button className="delete" aria-label={`Delete local chat ${chat.title} ${chat.id.slice(0,8)}`} title="Delete local chat only" disabled={state.pending?.id === chat.id} onClick={() => deleteChat(chat.id)}>×</button>
            </div>
          ))}
        </nav>
        <div className="side-note"><strong>RAM-only workspace</strong><p>Chat lists reset on refresh. Server memory resets on restart. Delete removes a chat from this page only.</p></div>
      </aside>
      <main className="main">
        <header><div><p className="eyebrow">CODING TUTOR / ACTIVE CHAT</p><h1>{active.title}</h1><code className="id">{active.id}</code></div><span className="status">{busy ? 'Request in progress' : 'Ready'}</span></header>
        <section ref={transcript} className="transcript" aria-label="Conversation transcript" aria-live="polite">
          {!active.messages.length && !pendingHere && <div className="empty"><span className="empty-mark">&lt;/&gt;</span><h2>What are we learning today?</h2><p>Start with JavaScript, React, or an interview question. Each chat has its own memory.</p><div className="suggestions">{['Explain closures with an example.','Help me practice React hooks.','Ask me an interview question.'].map(text => <button key={text} onClick={() => dispatch({type:'draft',id:active.id,text})}>{text}</button>)}</div></div>}
          {active.messages.map((message,index) => <article key={index} className={`message ${message.role}`}><strong>{message.role === 'user' ? 'You' : 'Tutor'}</strong><div>{message.content}</div></article>)}
          {pendingHere && <><article className="message user"><strong>You · sending</strong><div>{state.pending.prompt}</div></article><p role="status" className="thinking">Tutor is thinking…</p></>}
        </section>
        <form className="composer" onSubmit={handleSend}>
          {active.error && <p role="alert" className="error">{active.error} Your question is kept for retry.</p>}
          {busy && !pendingHere && <p className="notice">Another chat is generating a reply. You can switch chats, but sending is paused.</p>}
          <label htmlFor="prompt">Your question</label>
          <textarea id="prompt" value={active.draft} maxLength={MAX_PROMPT} disabled={pendingHere} onChange={event => dispatch({type:'draft',id:active.id,text:event.target.value})} placeholder="Ask a coding question or follow up…" rows={3}/>
          <div className="composer-footer"><small>{active.draft.length}/{MAX_PROMPT} characters · Synthetic classroom data only</small><button className="send" disabled={busy || !validPrompt(active.draft)}>{pendingHere ? 'Sending…' : 'Send message ↑'}</button></div>
        </form>
      </main>
    </div>
  );
}
