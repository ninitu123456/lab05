// Firebase v10+ Modular SDK — Slide 29 #02: NO firebase.initializeApp / firebase.auth() namespaces
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Missing .env must not white-screen the whole app → degrade auth only
const missing = Object.entries(firebaseConfig).filter(([, v]) => !v).map(([k]) => k);
export const isFirebaseConfigured = missing.length === 0;
if (!isFirebaseConfigured) {
  console.error(`[firebase] missing config: ${missing.join(', ')} — set VITE_FIREBASE_* in .env`);
}

export const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const signInAsGuest = () => signInAnonymously(auth);
export const signOutUser = () => signOut(auth);

/** Subscribe to auth changes; returns the unsubscribe function (effect teardown) */
export function subscribeToAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

/** Firebase User → small serializable snapshot for the reducer */
export function toAuthUser(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName || (user.isAnonymous ? `Guest-${user.uid.slice(0, 5)}` : 'User'),
    photoURL: user.photoURL ?? null,
    isAnonymous: user.isAnonymous,
  };
}

/** Fresh Firebase ID token for Bearer auth (SDK refreshes it automatically when near expiry) */
export async function getCurrentIdToken() {
  const user = auth?.currentUser;
  if (!user) throw new Error('Not signed in');
  return user.getIdToken();
}