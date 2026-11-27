const LABELS = {
  idle: "Не подключено",
  connecting: "Подключение…",
  open: "Подключено",
  closed: "Соединение закрыто",
};

/** Индикатор состояния WebSocket-соединения. */
export default function StatusBadge({ status }) {
  return (
    <span className={`status status--${status}`} data-testid="connection-status">
      <span className="status__dot" aria-hidden="true" />
      {LABELS[status] ?? status}
    </span>
  );
}
