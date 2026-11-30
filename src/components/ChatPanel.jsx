import { useAppState, useAppDispatch } from '../context/useAppContext.js';
import { ActionTypes, CHAT_ROOMS } from '../context/appReducer.js';
import { ROOM_LABELS } from '../constants/chat.js';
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

export default function ChatPanel() {
  const { chatRoomId, chatConnection } = useAppState();
  const dispatch = useAppDispatch();

  // ONE socket per mounted panel; re-subscribes only when the room changes
  useRealtimeRoom(chatRoomId);
  // History once per room (AbortController-guarded)
  useRoomHistory(chatRoomId);

  return (
    <div className="chat">
      <div className="chat__toolbar">
        <div className="chat__rooms" role="group" aria-label="Chat rooms">
          {CHAT_ROOMS.map((room) => (
            <button
              key={room}
              type="button"
              className="chat__room"
              aria-pressed={room === chatRoomId}
              onClick={() => dispatch({ type: ActionTypes.CHAT_SET_ROOM, payload: room })}
            >
              {ROOM_LABELS[room]}
            </button>
          ))}
        </div>
        <p className={`chat__status chat__status--${chatConnection}`} role="status">
          <span className="chat__dot" aria-hidden="true" />
          {STATUS_TEXT[chatConnection] ?? chatConnection}
        </p>
      </div>

      <ChatMessageList />
      <ChatComposer />
    </div>
  );
}