import { useEffect } from 'react';
import { registerTool } from '../lib/webmcp.js';
import { sendChatMessage } from '../api/chat.js';
import { auth, getCurrentIdToken } from '../lib/firebase.js';
import { CHAT_ROOMS } from '../context/appReducer.js';

const MAX_LEN = 1000;
const SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    roomId: { type: 'string', enum: [...CHAT_ROOMS], description: 'Chat room, default "appeal"' },
    text: { type: 'string', minLength: 1, maxLength: MAX_LEN, description: 'Public support message' },
  },
  required: ['text'],
});

/** Untrusted agent input → validated payload (throws BEFORE any consent prompt or request) */
function validate({ roomId = 'appeal', text } = {}) {
  if (!CHAT_ROOMS.includes(roomId)) throw new Error(`roomId must be one of: ${CHAT_ROOMS.join(', ')}`);
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean || clean.length > MAX_LEN) throw new Error(`text must be 1-${MAX_LEN} characters`);
  return { roomId, text: clean };
}

/**
 * Exercise 3.2 — MUTATING tool (Slide 29 #05): posts a public chat message as the signed-in user.
 * Consent gate: nothing is sent unless client.requestUserInteraction() resolves to exactly `true`.
 */
async function sendSupportMessage(input, client) {
  const { roomId, text } = validate(input);
  if (!auth?.currentUser) throw new Error('Not signed in: the user must sign in before an agent can post');
  if (typeof client?.requestUserInteraction !== 'function') {
    throw new Error('Consent channel unavailable: refusing to post without user confirmation');
  }

  const approved = await client.requestUserInteraction({
    reason: `An AI agent wants to post this PUBLIC message to the "${roomId}" room as you:\n\n"${text}"`,
  });
  if (approved !== true) return { status: 'cancelled', sent: false };

  const token = await getCurrentIdToken();
  const { _id, createdAt } = await sendChatMessage(roomId, text, token);
  return { status: 'sent', sent: true, _id, roomId, createdAt };
}

export function useSupportMcp() {
  useEffect(
    () =>
      registerTool({
        name: 'sendSupportMessage',
        description: 'Post a public support message to a chat room as the signed-in user. Requires user confirmation.',
        inputSchema: SCHEMA,
        parameters: SCHEMA,
        readOnlyHint: false,
        annotations: { readOnlyHint: false, destructiveHint: false },
        execute: (input, client) => sendSupportMessage(input, client),
      }),
    [], // returned function = unregisterTool on unmount
  );
}
