import { useState } from "react";
import JoinForm from "./components/JoinForm.jsx";
import MessageForm from "./components/MessageForm.jsx";
import MessageList from "./components/MessageList.jsx";
import OnlineUsers from "./components/OnlineUsers.jsx";
import StatusBadge from "./components/StatusBadge.jsx";
import { useChat } from "./hooks/useChat.js";

export default function App() {
  const [username, setUsername] = useState(null);
  const { messages, users, status, error, sendMessage, reconnect } = useChat(username);

  if (!username) {
    return <JoinForm onJoin={setUsername} error={error} />;
  }

  const connected = status === "open";

  return (
    <div className="chat">
      <header className="chat__header">
        <div className="chat__identity">
          <span className="chat__avatar" aria-hidden="true">
            {username.trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <p className="chat__name">{username}</p>
            <StatusBadge status={status} />
          </div>
        </div>
        <button className="chat__leave" type="button" onClick={() => setUsername(null)}>
          Выйти
        </button>
      </header>

      {error ? <p className="chat__error">{error}</p> : null}

      {status === "closed" ? (
        <div className="chat__closed">
          Соединение с сервером закрыто.
          <button className="chat__reconnect" type="button" onClick={reconnect}>
            Переподключиться
          </button>
        </div>
      ) : null}

      <div className="chat__body">
        <MessageList messages={messages} currentUser={username} />
        <OnlineUsers users={users} currentUser={username} />
      </div>

      <MessageForm onSend={sendMessage} disabled={!connected} />
    </div>
  );
}
