import { useId, useState } from 'react';
import { useAppState, useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes, CHAT_ROOMS } from '../context/appReducer.js';
import { ROOM_LABELS, ROOM_DESCRIPTIONS } from '../constants/chat.js';
import { useRealtimeRoom } from '../hooks/useRealtimeRoom.js';
import { useRoomHistory } from '../hooks/useRoomHistory.js';
import ChatMessageList from './ChatMessageList.jsx';
import ChatComposer from './ChatComposer.jsx';

const STATUS_TEXT = Object.freeze({
  idle: 'Idle',
  initialized: 'Starting…',
  connecting: 'Connecting…',
  connected: 'Live',
  unavailable: 'Reconnecting…',
  failed: 'WebSockets unsupported',
  disconnected: 'Disconnected',
  unconfigured: 'Pusher not configured (.env)',
});

/**
 * Homework 3 — ChatWorkspace (Slide 32).
 * Wide container: rooms sidebar + conversation. Container < 600px: rooms collapse into a drawer
 * opened by a toggle whose aria-expanded mirrors the drawer state.
 */
export default function ChatPanel() {
  const { chatRoomId, chatConnection } = useAppState();
  const dispatch = useAppDispatch();
  const [drawerOpen, setDrawerOpen] = useState(false); // local UI state, not global
  const drawerId = useId();

  // ONE socket per mounted panel; re-subscribes only when the room changes
  useRealtimeRoom(chatRoomId);
  useRoomHistory(chatRoomId);

  const selectRoom = (room) => {
    dispatch({ type: ActionTypes.CHAT_SET_ROOM, payload: room });
    setDrawerOpen(false); // close the drawer after picking a room (narrow layout)
  };

  return (
    <div className="chat-workspace-container">
      <div className="chat-workspace">
        <button
          type="button"
          className="drawer-toggle"
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
          onClick={() => setDrawerOpen((open) => !open)}
        >
          <span aria-hidden="true">☰</span> Rooms · {ROOM_LABELS[chatRoomId]}
        </button>

        <nav id={drawerId} className="chat-drawer" data-open={drawerOpen} aria-label="Chat rooms">
          <ul className="chat-drawer__list">
            {CHAT_ROOMS.map((room) => (
              <li key={room}>
                <button
                  type="button"
                  className="chat-drawer__room"
                  aria-current={room === chatRoomId ? 'true' : undefined}
                  onClick={() => selectRoom(room)}
                >
                  <span className="chat-drawer__name">{ROOM_LABELS[room]}</span>
                  <span className="chat-drawer__desc">{ROOM_DESCRIPTIONS[room]}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section className="chat-main" aria-label={`${ROOM_LABELS[chatRoomId]} conversation`}>
          <header className="chat-main__header">
            <h3 className="chat-main__title">{ROOM_LABELS[chatRoomId]}</h3>
            <p className={`chat__status chat__status--${chatConnection}`} role="status">
              <span className="chat__dot" aria-hidden="true" />
              {STATUS_TEXT[chatConnection] ?? chatConnection}
            </p>
          </header>
          <ChatMessageList />
          <ChatComposer />
        </section>
      </div>
    </div>
  );
}