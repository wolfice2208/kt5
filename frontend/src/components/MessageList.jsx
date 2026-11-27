import { useEffect, useRef } from "react";
import MessageItem from "./MessageItem.jsx";

/** Лента сообщений с автоскроллом к последнему сообщению. */
export default function MessageList({ messages, currentUser }) {
  const listRef = useRef(null);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  return (
    <div className="chat__feed" ref={listRef} data-testid="message-feed" aria-live="polite">
      {messages.length === 0 ? (
        <p className="chat__empty">Сообщений пока нет — напишите первым.</p>
      ) : (
        <ul className="message-list">
          {messages.map((message, index) => (
            <MessageItem key={`${message.timestamp}-${index}`} message={message} currentUser={currentUser} />
          ))}
        </ul>
      )}
    </div>
  );
}
