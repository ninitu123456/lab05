import { useState } from 'react';
import { useAppState } from '../context/useAppContext.js';
import { isFirebaseConfigured, signInAsGuest, signInWithGoogle, signOutUser } from '../lib/firebase.js';

export default function AuthBar() {
  const { authStatus, authUser } = useAppState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = (fn) => async () => {
    setBusy(true);
    setError(null);
    try {
      await fn(); // result arrives via onAuthStateChanged → reducer
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') setError(err.code ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!isFirebaseConfigured) {
    return <p className="auth-bar" role="status">Auth disabled — Firebase is not configured (.env).</p>;
  }
  if (authStatus === 'checking') {
    return <p className="auth-bar" role="status">Checking sign-in…</p>;
  }

  return (
    <div className="auth-bar">
      {authStatus === 'signedIn' ? (
        <>
          <span className="auth-bar__user">
            Signed in as <strong>{authUser.displayName}</strong>
            {authUser.isAnonymous && ' (guest)'}
          </span>
          <button type="button" className="auth-bar__btn" onClick={run(signOutUser)} disabled={busy}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <button type="button" className="auth-bar__btn" onClick={run(signInWithGoogle)} disabled={busy}>
            Sign in with Google
          </button>
          <button type="button" className="auth-bar__btn" onClick={run(signInAsGuest)} disabled={busy}>
            Continue as guest
          </button>
        </>
      )}
      {error && <p role="alert" className="auth-bar__error">Sign-in failed: {error}</p>}
    </div>
  );
}