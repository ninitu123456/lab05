import { useEffect } from 'react';
import Pusher from 'pusher-js';
import { useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes } from '../context/appReducer.js';

// Slide 16 fix: keys from .env (public key + cluster ONLY — secret never reaches the browser)
const PUSHER_KEY = import.meta.env.VITE_PUSHER_KEY;
const PUSHER_CLUSTER = import.meta.env.VITE_PUSHER_CLUSTER;
export const CHAT_EVENT = 'chat-message';

/** Normalize an untrusted socket frame → safe message shape (or null to drop it) */
function toMessage(data, roomId) {
  if (!data?._id || typeof data.text !== 'string') return null;
  return {
    _id: String(data._id),
    roomId,
    text: data.text.slice(0, 2000),
    senderName: String(data.senderName ?? 'Unknown').slice(0, 60),
    senderUid: data.senderUid ? String(data.senderUid) : null,
    createdAt: data.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Leak-free real-time room subscription (contract: Slides 26 & Exercise 2.1).
 * - Deps strictly [roomId, dispatch]: NO [messages] array → zero reconnect cycles
 *   (Slide 29 #01 Reactive Loop WebSocket).
 * - Messages go to the reducer via dispatch(APPEND_MESSAGE) — the effect never reads state.
 * - Mandatory teardown: unbind_all → unsubscribe → disconnect.
 */
export function useRealtimeRoom(roomId) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!PUSHER_KEY || !PUSHER_CLUSTER) {
      console.error('[realtime] VITE_PUSHER_KEY / VITE_PUSHER_CLUSTER missing in .env');
      dispatch({ type: ActionTypes.CHAT_CONNECTION_CHANGED, payload: 'unconfigured' });
      return undefined;
    }

    const channelName = `room-${roomId}`;
    const pusher = new Pusher(PUSHER_KEY, { cluster: PUSHER_CLUSTER, forceTLS: true });

    // Surface connection lifecycle (connecting → connected / unavailable / failed) to the UI
    const onStateChange = ({ current }) =>
      dispatch({ type: ActionTypes.CHAT_CONNECTION_CHANGED, payload: current });
    pusher.connection.bind('state_change', onStateChange);

    const channel = pusher.subscribe(channelName);
    channel.bind(CHAT_EVENT, (data) => {
      const message = toMessage(data, roomId);
      if (message) dispatch({ type: ActionTypes.APPEND_MESSAGE, payload: message });
    });

    // ===== Mandatory teardown: prevents socket accumulation =====
    return () => {
      channel.unbind_all();
      pusher.unsubscribe(channelName);
      pusher.connection.unbind('state_change', onStateChange);
      pusher.disconnect();
      dispatch({ type: ActionTypes.CHAT_CONNECTION_CHANGED, payload: 'disconnected' });
    };
  }, [roomId, dispatch]); // Strict dependency: NO messages state
}