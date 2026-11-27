import { useState } from "react";

/** Форма отправки: сообщение уходит в сокет через ws.send(). */
export default function MessageForm({ onSend, disabled }) {
  const [text, setText] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    const sent = onSend(trimmed);
    if (sent) setText("");
  };

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <input
        className="composer__input"
        type="text"
        name="message"
        value={text}
        placeholder={disabled ? "Соединение закрыто…" : "Введите сообщение и нажмите Enter"}
        autoComplete="off"
        maxLength={2000}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        aria-label="Сообщение"
      />
      <button className="composer__button" type="submit" disabled={disabled || !text.trim()}>
        Отправить
      </button>
    </form>
  );
}
