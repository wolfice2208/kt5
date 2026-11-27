/** Список участников онлайн — приходит с сервера сообщением type: "users". */
export default function OnlineUsers({ users, currentUser }) {
  return (
    <aside className="users">
      <h2 className="users__title">
        Онлайн <span className="users__count">{users.length}</span>
      </h2>
      {users.length === 0 ? (
        <p className="users__empty">Пока никого</p>
      ) : (
        <ul className="users__list">
          {users.map((user) => (
            <li
              key={user}
              className={`users__item${user === currentUser ? " users__item--me" : ""}`}
            >
              <span className="users__dot" aria-hidden="true" />
              {user}
              {user === currentUser ? " (вы)" : ""}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
