# Чат в реальном времени — практическое задание 5.2

Полноценный чат: несколько пользователей подключаются под разными именами,
мгновенно видят сообщения друг друга и получают системные уведомления о
подключении/отключении участников.

Backend — FastAPI (WebSocket, `ConnectionManager`, `receive_json`/`send_json`),
frontend — React + Vite (нативный WebSocket API).

![Две вкладки одновременно](docs/screenshots/04-two-tabs.png)

## Структура проекта

```
chat-app/
├── backend/
│   ├── main.py                     # FastAPI: ConnectionManager + /ws/{username}
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.jsx                 # экран входа + экран чата
│   │   ├── hooks/useChat.js        # WebSocket, парсинг сообщений, ws.send()
│   │   ├── components/JoinForm.jsx     # ввод имени пользователя
│   │   ├── components/MessageList.jsx  # лента сообщений + автоскролл
│   │   ├── components/MessageItem.jsx  # обычное / системное сообщение
│   │   ├── components/MessageForm.jsx  # отправка сообщения
│   │   ├── components/OnlineUsers.jsx  # список участников онлайн
│   │   ├── components/StatusBadge.jsx  # статус соединения
│   │   ├── utils/time.js
│   │   └── styles.css
│   ├── vite.config.js              # прокси /api и /ws → 127.0.0.1:8011
│   └── package.json
├── tests/test_websocket_flow.py    # интеграционный тест backend (2 клиента)
├── docs/screenshots/               # скриншоты проверки
├── run-backend.cmd
└── run-frontend.cmd
```

## Запуск

Нужны два терминала. Порты: backend — **8011**, frontend — **5181**.
WebSocket идёт через Vite-прокси на том же origin, что и страница.

### 1. Backend

```powershell
cd chat-app
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
uvicorn main:app --reload --port 8011 --app-dir backend
```

Проверка: <http://127.0.0.1:8011/api/health> → `{"status":"ok","connections":0,"users":[]}`.

### 2. Frontend

```powershell
cd chat-app\frontend
npm install
npm run dev
```

Открыть <http://localhost:5181>, ввести имя, затем **вторую вкладку** по тому же
адресу с другим именем.

Быстрый старт в Windows: `run-backend.cmd`, затем `run-frontend.cmd`.

## Как устроено

### Протокол

Подключение: `ws://<host>/ws/{username}` — имя передаётся path-параметром
(URL-encoded, поэтому кириллица работает).

Все серверные сообщения — JSON с полями `type`, `username`, `text`, `timestamp`
(UTC, ISO 8601):

```json
{"type": "message", "username": "Аня", "text": "Привет!", "timestamp": "2025-11-26T09:15:02+00:00"}
{"type": "system",  "username": "system", "text": "К чату подключился новый участник: Борис", "timestamp": "..."}
```

Клиент отправляет `{"type": "message", "text": "..."}`; поле `username`
подставляет сервер по своему соединению, поэтому подменить имя в теле запроса
нельзя. Пустые и неизвестные типы сообщений игнорируются.

Служебные сообщения (не отображаются в ленте, используются интерфейсом):

| type | Назначение |
|------|-----------|
| `history` | история последних 100 сообщений — приходит новому участнику |
| `users` | актуальный список участников онлайн |

### Backend: `ConnectionManager`

| Что | Реализация |
|-----|-----------|
| Хранение соединений | `_rooms: dict[str, set[WebSocket]]` (имя → соединения) и обратный индекс `_owners: dict[WebSocket, str]` |
| Несколько вкладок под одним именем | множество соединений на имя; уведомление «покинул чат» отправляется только при закрытии последней вкладки |
| `connect` / `disconnect` | регистрация и снятие соединения, рассылка системного уведомления и списка `users` |
| `broadcast` | снимок соединений, последовательный `send_json`, битые соединения отключаются автоматически |
| История | последние 100 сообщений в памяти, новый участник видит переписку |

### Frontend

- `useChat(username)` — `new WebSocket(...)` в `useEffect`, очистка в `return`,
  повторное подключение по кнопке.
- Отправка — только через `ws.send(JSON.stringify({ type: "message", text }))`.
- Системные сообщения отличаются визуально: **курсив, по центру, жёлтый цвет,
  без пузыря**; обычные — пузыри с именем и временем, свои — справа и подсвечены.
- Отдельно показаны список онлайн-участников и статус соединения.

## Проверка

### Интеграционный тест backend (17 проверок)

```powershell
cd chat-app
.venv\Scripts\python.exe tests\test_websocket_flow.py
```

Проверяются: получение истории новичком, системные уведомления о входе/выходе,
список участников, broadcast обычных сообщений обоим клиентам, структура JSON
(`type`/`username`/`text`/`timestamp`), защита от подмены имени, игнорирование
пустых сообщений, история для переподключившегося клиента.
Результат: `Пройдено: 17, провалено: 0`.

### Проверка в двух вкладках браузера

Сценарий выполнен в Chromium (Playwright, один браузер — две вкладки, Аня и
Борис): вход по имени, мгновенное появление сообщений в обеих вкладках без
перезагрузки (проверяется сохранностью маркера `window`), курсив/центрирование
системных сообщений, уведомление о выходе и обновление списка участников.
Результат: `Пройдено: 18, провалено: 0`, ошибок в консоли нет.

Скрипт проверки — `tests/chat-e2e.mjs`. Повторный запуск:

```powershell
cd chat-app\tests
npm install            # playwright-core
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"   # или свой Chromium
node chat-e2e.mjs
```

Скриншоты в `docs/screenshots/` перезаписываются при каждом запуске.

## Скриншоты

| Экран входа | Чат: Аня | Чат: Борис | Борис вышел |
|---|---|---|---|
| ![Вход](docs/screenshots/01-join.png) | ![Аня](docs/screenshots/02-chat-anya.png) | ![Борис](docs/screenshots/03-chat-boris.png) | ![Выход](docs/screenshots/05-boris-left.png) |

## Соответствие критериям

| № | Критерий | Балл | Где реализовано |
|---|----------|------|-----------------|
| 1 | `ConnectionManager` и broadcast | 3 | `backend/main.py`: класс `ConnectionManager`, `_rooms`/`_owners`, `broadcast()` |
| 2 | Структура сообщений и системные события | 2 | `handle_user_message()` (JSON `type`/`username`/`text`/`timestamp`), `connect()`/`disconnect()` — `type: "system"` |
| 3 | Подключение по имени и обмен сообщениями | 3 | `useChat.js`: `/ws/{encodeURIComponent(username)}`, `ws.send()`, `onmessage` → лента |
| 4 | Многопользовательский сценарий и визуал | 2 | `docs/screenshots/04-two-tabs.png`, `MessageItem.jsx` (курсив vs пузыри), `OnlineUsers.jsx` |

## Стек

- Python 3.12, FastAPI 0.115, uvicorn 0.34, websockets 14.1
- React 18.3, Vite 5.4, WebSocket API
