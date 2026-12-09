import { Message, CHAT_ROOMS } from './models/Message.js';
import { pusher } from './config/pusher.js';

// Exercise 2.2 + Homework 3: watch INSERTS only, SCOPED to the known rooms (filtered inside MongoDB)
const PIPELINE = [{ $match: { operationType: 'insert', 'fullDocument.roomId': { $in: [...CHAT_ROOMS] } } }];
const RETRY_MS = 2000;

/** Mongo document → wire payload. _id as STRING = stable React key on every client */
export function toChatEvent(doc) {
  return {
    _id: doc._id.toString(),
    roomId: doc.roomId,
    text: doc.text,
    senderName: doc.senderName,
    senderUid: doc.senderUid,
    role: doc.role,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

/**
 * Resilient Change Stream → Pusher bridge.
 * - Remembers the last resume token; on error it reopens with { resumeAfter } so no insert is lost.
 * - Returns stop() for graceful shutdown (closes the cursor before the DB pool).
 * - broadcaster/model are injectable → testable without MongoDB or Pusher.
 */
export function startMessageStream({ broadcaster = pusher, model = Message } = {}) {
  let stream = null;
  let resumeToken = null;
  let retryTimer = null;
  let stopped = false;

  const open = () => {
    if (stopped) return;
    stream = model.watch(PIPELINE, resumeToken ? { resumeAfter: resumeToken } : {});
    console.log(`[stream] watching messages in rooms: ${CHAT_ROOMS.join(', ')}${resumeToken ? ' (resumed)' : ''}`);

    stream.on('change', async (change) => {
      resumeToken = change._id;
      const doc = change.fullDocument;
      if (!doc || !broadcaster) return;
      try {
        await broadcaster.trigger(`room-${doc.roomId}`, 'chat-message', toChatEvent(doc));
      } catch (err) {
        console.error('[stream] pusher trigger failed:', err.message);
      }
    });

    stream.on('error', (err) => {
      console.error('[stream] error:', err.message, `→ reopening in ${RETRY_MS}ms`);
      stream?.close().catch(() => {});
      stream = null;
      if (!stopped) retryTimer = setTimeout(open, RETRY_MS);
    });
  };

  open();

  return async function stop() {
    stopped = true;
    clearTimeout(retryTimer);
    await stream?.close();
    console.log('[stream] closed');
  };
}