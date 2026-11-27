"""Чат в реальном времени: FastAPI WebSocket + ConnectionManager.

Практическое задание 5.2. Один процесс хранит все активные соединения,
рассылает сообщения всем участникам и уведомляет о подключении/отключении.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, Iterable

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

logger = logging.getLogger("chat")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

MAX_TEXT_LENGTH = 2000
MAX_HISTORY = 100
MAX_USERNAME_LENGTH = 32


def now_iso() -> str:
    """Текущее время в ISO 8601 (UTC) — поле timestamp любого сообщения."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def normalize_username(raw: str) -> str:
    name = " ".join(str(raw).split()).strip()
    return name[:MAX_USERNAME_LENGTH]


class ConnectionManager:
    """Хранит активные WebSocket-соединения с привязкой к имени пользователя."""

    def __init__(self) -> None:
        # username -> набор соединений (у одного имени может быть несколько вкладок)
        self._rooms: dict[str, set[WebSocket]] = {}
        # обратный индекс, чтобы по соединению быстро найти имя
        self._owners: dict[WebSocket, str] = {}
        self._lock = asyncio.Lock()
        self._history: list[dict[str, Any]] = []

    # --------------------------------------------------------------- служебное

    @property
    def online_users(self) -> list[str]:
        return sorted(self._rooms)

    @property
    def connections_count(self) -> int:
        return len(self._owners)

    @property
    def history(self) -> list[dict[str, Any]]:
        return list(self._history)

    def _remember(self, message: dict[str, Any]) -> None:
        self._history.append(message)
        if len(self._history) > MAX_HISTORY:
            del self._history[: len(self._history) - MAX_HISTORY]

    async def _users_payload(self) -> dict[str, Any]:
        return {"type": "users", "users": self.online_users, "timestamp": now_iso()}

    # ------------------------------------------------------------------ connect

    async def connect(self, websocket: WebSocket, username: str) -> None:
        await websocket.accept()
        async with self._lock:
            self._rooms.setdefault(username, set()).add(websocket)
            self._owners[websocket] = username

        logger.info("подключился %s (соединений: %d)", username, self.connections_count)

        # новичок получает историю переписки и список участников
        history_message = {
            "type": "history",
            "messages": self._history,
            "timestamp": now_iso(),
        }
        await websocket.send_json(history_message)

        # системное уведомление о подключении — всем участникам
        await self.broadcast(
            {
                "type": "system",
                "username": "system",
                "text": f"К чату подключился новый участник: {username}",
                "timestamp": now_iso(),
            }
        )
        await self.broadcast(await self._users_payload())

    # --------------------------------------------------------------- disconnect

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            username = self._owners.pop(websocket, None)
            if username is None:
                return
            connections = self._rooms.get(username, set())
            connections.discard(websocket)
            still_online = bool(connections)
            if not still_online:
                self._rooms.pop(username, None)

        logger.info("отключился %s (соединений: %d)", username, self.connections_count)

        # если у пользователя закрылась последняя вкладка — сообщаем остальным
        if not still_online:
            await self.broadcast(
                {
                    "type": "system",
                    "username": "system",
                    "text": f"Участник {username} покинул чат",
                    "timestamp": now_iso(),
                }
            )
        await self.broadcast(await self._users_payload())

    # ----------------------------------------------------------------- broadcast

    async def broadcast(self, message: dict[str, Any], *, exclude: Iterable[WebSocket] = ()) -> None:
        """Рассылает сообщение всем активным клиентам."""
        excluded = set(exclude)
        # снимок соединений: во время await словарь может измениться
        targets: list[tuple[WebSocket, str]] = [
            (ws, owner) for ws, owner in list(self._owners.items()) if ws not in excluded
        ]

        if message.get("type") != "users":
            self._remember(message)

        dead: list[WebSocket] = []
        for websocket, username in targets:
            try:
                await websocket.send_json(message)
            except Exception:  # соединение уже разорвано
                logger.warning("не удалось отправить сообщение %s — соединение закрыто", username)
                dead.append(websocket)

        for websocket in dead:
            await self.disconnect(websocket)

    # -------------------------------------------------------------- user message

    async def handle_user_message(self, websocket: WebSocket, payload: Any) -> None:
        """Приводит клиентский JSON к серверной структуре и рассылает его."""
        username = self._owners.get(websocket)
        if username is None:
            return
        if not isinstance(payload, dict):
            return

        # принимаем только обычные сообщения; system-сообщения формирует сервер
        message_type = payload.get("type", "message")
        if message_type != "message":
            return

        text = str(payload.get("text", "")).strip()[:MAX_TEXT_LENGTH]
        if not text:
            return

        message = {
            "type": "message",
            "username": username,  # имя берём из соединения, а не из тела запроса
            "text": text,
            "timestamp": now_iso(),
        }
        await self.broadcast(message)


manager = ConnectionManager()

app = FastAPI(title="Real-time chat", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5181", "http://127.0.0.1:5181", "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {"status": "ok", "connections": manager.connections_count, "users": manager.online_users}


@app.get("/api/users")
async def users() -> dict[str, Any]:
    return {"users": manager.online_users, "connections": manager.connections_count}


@app.get("/api/history")
async def history() -> dict[str, Any]:
    return {"messages": manager.history}


@app.websocket("/ws/{username}")
async def chat_endpoint(websocket: WebSocket, username: str) -> None:
    name = normalize_username(username)
    if not name:
        await websocket.close(code=1008, reason="Имя пользователя не может быть пустым")
        return

    await manager.connect(websocket, name)
    try:
        while True:
            payload = await websocket.receive_json()
            await manager.handle_user_message(websocket, payload)
    except WebSocketDisconnect:
        pass
    except ValueError:
        # пришёл не JSON — просто закрываем соединение
        logger.warning("некорректный JSON от %s", name)
    finally:
        await manager.disconnect(websocket)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8011)
