import { useState } from 'react';
import { useAppState, useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes } from '../context/appReducer.js';
import { sendChatMessage } from '../api/chat.js';
import { getCurrentIdToken } from '../lib/firebase.js';

export default function AppealDraftPanel() {
  const { appealDraft, authStatus } = useAppState();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!appealDraft) return null;

  const discard = () => dispatch({ type: ActionTypes.APPEAL_DRAFT_CLEARED });

  // Posting is a HUMAN action (button click), never triggered by the agent
  const post = async () => {
    setBusy(true);
    setError(null);
    try {
      await sendChatMessage('appeal', appealDraft.text, await getCurrentIdToken());
      discard();
    } catch (err) {
      setError(`Post failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="appeal-draft" aria-labelledby="appeal-draft-title" aria-live="polite">
      <h2 id="appeal-draft-title" className="appeal-draft__title">
        {appealDraft.title} <span className="appeal-draft__tag">staged by AI agent — review before posting</span>
      </h2>
      <pre className="appeal-draft__text">{appealDraft.text}</pre>
      <div className="appeal-draft__actions">
        <button type="button" className="auth-bar__btn" onClick={post} disabled={busy || authStatus !== 'signedIn'}>
          {authStatus === 'signedIn' ? 'Post to Community Appeal Hub' : 'Sign in to post'}
        </button>
        <button type="button" className="auth-bar__btn" onClick={() => navigator.clipboard?.writeText(appealDraft.text)}>
          Copy
        </button>
        <button type="button" className="auth-bar__btn" onClick={discard} disabled={busy}>
          Discard
        </button>
      </div>
      {error && <p role="alert" className="composer__error">{error}</p>}
    </section>
  );
}