import { useState } from 'react';
import { useAppState } from '../context/useAppContext.js';
import { sendChatMessage } from '../api/chat.js';
import { getCurrentIdToken } from '../lib/firebase.js';

const MAX_LEN = 1000;

export default function ChatComposer() {
  const { chatRoomId, authStatus } = useAppState();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const signedIn = authStatus === 'signedIn';
  const trimmed = text.trim();
  const canSend = signedIn && !sending && trimmed.length > 0 && trimmed.length <= MAX_LEN;

  const submit = async (event) => {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      const token = await getCurrentIdToken();
      await sendChatMessage(chatRoomId, trimmed, token);
      setText(''); // the bubble itself arrives via Change Stream → Pusher (single source of truth)
    } catch (err) {
      setError(err.status === 401 ? 'Session expired — please sign in again.' : `Send failed: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  // Enter = send, Shift+Enter = new line; ignore Enter while a Vietnamese IME is composing
  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  return (
    <form className="composer" onSubmit={submit}>
      <label htmlFor="chat-input" className="visually-hidden">Message</label>
      <textarea
        id="chat-input"
        className="composer__input"
        rows={2}
        maxLength={MAX_LEN}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={!signedIn}
        placeholder={
          signedIn
            ? 'Write a public appeal message… (Enter to send, Shift+Enter for new line)'
            : 'Sign in to join the chat'
        }
        aria-describedby="chat-counter"
      />
      <div className="composer__bar">
        <span id="chat-counter" className="composer__counter">{text.length}/{MAX_LEN}</span>
        <button type="submit" className="composer__send" disabled={!canSend} aria-busy={sending}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
      {error && <p role="alert" className="composer__error">{error}</p>}
    </form>
  );
}