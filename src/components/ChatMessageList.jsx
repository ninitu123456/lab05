import { memo } from 'react';
import { useAppState } from '../context/useAppContext.js';

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Asia/Ho_Chi_Minh',
});

// memo + stable key={_id}: a new message renders ONE new <li>, old bubbles untouched
const ChatMessage = memo(function ChatMessage({ message, isOwn }) {
  return (
    <li className={`chat-msg chat-bubble${isOwn ? ' chat-msg--own' : ''}`}>
      <div className="chat-msg__meta">
        <span className="chat-msg__sender">{message.senderName}</span>
        <time dateTime={message.createdAt}>{timeFormatter.format(new Date(message.createdAt))}</time>
      </div>
      <p className="chat-msg__text">{message.text}</p>
    </li>
  );
});

export default function ChatMessageList() {
  const { chatMessages, authUser } = useAppState();

  return (
    <div className="chat__scroller" tabIndex={0} aria-label="Messages">
      {chatMessages.length === 0 ? (
        <p className="chat__empty">No messages yet. Waiting for live events…</p>
      ) : (
        <ol className="chat__list" aria-live="polite" aria-relevant="additions">
          {chatMessages.map((m) => (
            <ChatMessage key={m._id} message={m} isOwn={!!authUser && m.senderUid === authUser.uid} />
          ))}
        </ol>
      )}
    </div>
  );
}