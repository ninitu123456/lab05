import { useEffect } from 'react';
import { useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes } from '../context/appReducer.js';
import { fetchRoomHistory } from '../api/chat.js';

/** Load the last 50 messages when entering a room; abort if the user switches rooms mid-request */
export function useRoomHistory(roomId) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const controller = new AbortController();
    fetchRoomHistory(roomId, { signal: controller.signal })
      .then((messages) => dispatch({ type: ActionTypes.CHAT_HISTORY_LOADED, payload: { roomId, messages } }))
      .catch((err) => {
        if (!controller.signal.aborted) console.error('[chat] history load failed:', err.message);
      });
    return () => controller.abort();
  }, [roomId, dispatch]);
}