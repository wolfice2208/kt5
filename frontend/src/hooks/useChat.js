import { useCallback, useEffect, useRef, useState } from "react";

/**
 * URL WebSocket. По умолчанию — тот же origin, что и страница (Vite проксирует
 * /ws на backend). Можно переопределить через VITE_WS_URL при прямом подключении.
 */
function resolveWsBase() {
  const fromEnv = import.meta.env.VITE_WS_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const scheme = window.location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${window.location.host}/ws`;
}

/**
 * Подключение к чату по имени пользователя.
 * Имя передаётся прямо в path-параметре URL: /ws/{username}.
 *
 * @param {string | null} username имя текущего пользователя (null — не подключены)
 */
export function useChat(username) {
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | connecting | open | closed
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!username) {
      setStatus("idle");
      setMessages([]);
      setUsers([]);
      return undefined;
    }

    const url = `${resolveWsBase()}/${encodeURIComponent(username)}`;
    setStatus("connecting");
    setError(null);
    const socket = new WebSocket(url);
    socketRef.current = socket;

    socket.onopen = () => {
      setStatus("open");
      setError(null);
    };

    socket.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      if (data.type === "history") {
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        return;
      }
      if (data.type === "users") {
        setUsers(Array.isArray(data.users) ? data.users : []);
        return;
      }
      // message | system — показываем в ленте
      setMessages((previous) => [...previous, data]);
    };

    socket.onerror = () => {
      setError("Не удалось установить WebSocket-соединение с сервером");
    };

    socket.onclose = () => {
      setStatus("closed");
    };

    return () => {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
      socketRef.current = null;
    };
  }, [username, attempt]);

  const sendMessage = useCallback((text) => {
    const trimmed = text.trim();
    const socket = socketRef.current;
    if (!trimmed || !socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify({ type: "message", text: trimmed, timestamp: new Date().toISOString() }));
    return true;
  }, []);

  const reconnect = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { messages, users, status, error, sendMessage, reconnect };
}
