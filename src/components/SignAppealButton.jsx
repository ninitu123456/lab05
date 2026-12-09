import { memo, useState } from 'react';
import { useAppState, useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes } from '../context/appReducer.js';
import { signAppeal } from '../api/reels.js';
import { getCurrentIdToken } from '../lib/firebase.js';

function SignAppealButton({ reelId }) {
  const { authStatus } = useAppState();
  const dispatch = useAppDispatch();
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const signedIn = authStatus === 'signedIn';

  const handleClick = async () => {
    if (!signedIn || signed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const reel = await signAppeal(reelId, await getCurrentIdToken());
      dispatch({ type: ActionTypes.REEL_ENDORSED, payload: reel });
      setSigned(true);
    } catch (err) {
      if (err.status === 409) {
        // Idempotent: already signed → show as signed, sync count, NOT an error
        setSigned(true);
        if (Number.isInteger(err.body?.endorsements)) {
          dispatch({ type: ActionTypes.REEL_ENDORSED, payload: { _id: reelId, endorsements: err.body.endorsements } });
        }
      } else {
        setError(err.status === 401 ? 'Please sign in again.' : `Sign failed: ${err.message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const label = !signedIn ? 'Sign in to sign the appeal' : signed ? 'Appeal signed' : 'Sign the appeal for this reel';

  return (
    <div className="sign">
      <button
        type="button"
        className="reel-card__btn sign__btn"
        aria-pressed={signed}
        aria-busy={busy}
        aria-label={label}
        title={label}
        disabled={!signedIn}
        onClick={handleClick}
      >
        <span aria-hidden="true">{signed ? '✔' : '✍'}</span>
      </button>
      {error && <p role="alert" className="endorse__error">{error}</p>}
    </div>
  );
}

export default memo(SignAppealButton);