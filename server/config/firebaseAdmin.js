import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

// Modular Admin SDK. verifyIdToken() only needs projectId: it checks the JWT signature
// against Google's public certs — no service-account secret required.
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) {
  console.error('[firebase-admin] FIREBASE_PROJECT_ID missing in server/.env → all protected routes will return 401');
}

const app = projectId ? (getApps()[0] ?? initializeApp({ projectId })) : null;
export const adminAuth = app ? getAuth(app) : null;