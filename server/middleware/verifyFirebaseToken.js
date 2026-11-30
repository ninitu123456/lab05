import { adminAuth } from '../config/firebaseAdmin.js';
import { HttpError } from '../utils/HttpError.js';

/**
 * Express 5 Bearer guard: Authorization: Bearer <Firebase ID token>
 * - Missing / malformed / expired / forged token → 401 (never 500)
 * - On success attaches a minimal req.user; identity is taken from the TOKEN, never from the body.
 */
export async function verifyFirebaseToken(req, res, next) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new HttpError(401, 'Missing Bearer token'));
  if (!adminAuth) return next(new HttpError(401, 'Token verification unavailable'));

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      name: decoded.name ?? null,
      isAnonymous: decoded.firebase?.sign_in_provider === 'anonymous',
    };
    return next();
  } catch (err) {
    const message = err.code === 'auth/id-token-expired' ? 'Token expired' : 'Invalid token';
    return next(new HttpError(401, message));
  }
}