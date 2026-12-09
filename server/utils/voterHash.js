import { createHash } from 'node:crypto';

const SALT = process.env.SIGNATURE_SALT ?? '';
if (!SALT) console.warn('[signatures] SIGNATURE_SALT missing in server/.env → voter hashes are unsalted');

// sha256(salt + uid): stable per user, not reversible to the uid without the server salt
export function voterHashFor(uid) {
  return createHash('sha256').update(`${SALT}:${uid}`).digest('hex');
}