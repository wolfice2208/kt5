import { formatTime } from "../utils/time.js";

/**
 * Одно сообщение ленты.
 * type === "system" — системное уведомление: курсив, по центру, без пузыря.
 * type === "message" — обычное сообщение участника: пузырь с именем и временем.
 */
export default function MessageItem({ message, currentUser }) {
  const isSystem = message.type === "system";
  const own = !isSystem && message.username === currentUser;

  if (isSystem) {
    return (
      <li className="message message--system" data-testid="message-system">
        <span className="message__system-icon" aria-hidden="true">
          ⚙
        </span>
        <span className="message__system-text">{message.text}</span>
        <time className="message__time">{formatTime(message.timestamp)}</time>
      </li>
    );
  }

  return (
    <li className={`message message--user${own ? " message--own" : ""}`} data-testid="message-user">
      <div className="message__bubble">
        <div className="message__meta">
          <span className="message__author">{own ? `${message.username} (вы)` : message.username}</span>
          <time className="message__time">{formatTime(message.timestamp)}</time>
        </div>
        <p className="message__text">{message.text}</p>
      </div>
    </li>
  );
}
