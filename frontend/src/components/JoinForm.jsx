import { useState } from "react";

/** Экран входа: имя уходит в path-параметр WebSocket-URL. */
export default function JoinForm({ onJoin, error }) {
  const [name, setName] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed) onJoin(trimmed);
  };

  return (
    <main className="join">
      <div className="join__card">
        <h1 className="join__title">Чат в реальном времени</h1>
        <p className="join__subtitle">
          FastAPI WebSocket + React. Откройте страницу во второй вкладке под другим именем — сообщения
          появятся у обоих участников без перезагрузки.
        </p>

        <form className="join__form" onSubmit={handleSubmit}>
          <label className="join__label" htmlFor="username">
            Ваше имя
          </label>
          <input
            id="username"
            className="join__input"
            type="text"
            value={name}
            maxLength={32}
            autoComplete="off"
            autoFocus
            placeholder="Например, Аня"
            onChange={(event) => setName(event.target.value)}
          />
          <button className="join__button" type="submit" disabled={!name.trim()}>
            Войти в чат
          </button>
        </form>

        {error ? <p className="join__error">{error}</p> : null}
      </div>
    </main>
  );
}
