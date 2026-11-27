"""Интеграционный тест WebSocket-чата: два клиента, broadcast, системные события.

Запуск (backend должен быть уже поднят):

    .venv\\Scripts\\python.exe tests\\test_websocket_flow.py
    .venv\\Scripts\\python.exe tests\\test_websocket_flow.py ws://127.0.0.1:8011
"""

from __future__ import annotations

import asyncio
import json
import sys
from typing import Any

import websockets

BASE = sys.argv[1] if len(sys.argv) > 1 else "ws://127.0.0.1:8011"
TIMEOUT = 5.0

passed = 0
failed: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    global passed
    if condition:
        passed += 1
        print(f"  [OK]   {name}")
    else:
        failed.append(name)
        print(f"  [FAIL] {name} {detail}")


async def recv_json(ws: Any) -> dict[str, Any]:
    return json.loads(await asyncio.wait_for(ws.recv(), timeout=TIMEOUT))


async def main() -> int:
    alice_url = f"{BASE}/ws/Аня"
    bob_url = f"{BASE}/ws/Борис"

    print("1. Подключение двух пользователей")
    alice = await websockets.connect(alice_url)
    history = await recv_json(alice)
    check("новичок получает history", history.get("type") == "history", str(history))
    join_system = await recv_json(alice)
    check(
        "системное уведомление о подключении",
        join_system.get("type") == "system" and "Аня" in join_system.get("text", ""),
        str(join_system),
    )
    users = await recv_json(alice)
    check("список участников", users.get("type") == "users" and "Аня" in users.get("users", []), str(users))

    bob = await websockets.connect(bob_url)
    bob_history = await recv_json(bob)
    history_texts = [item.get("text") for item in bob_history.get("messages", [])]
    check(
        "в истории Бориса уже есть вход Ани",
        any("К чату подключился новый участник: Аня" == (text or "") for text in history_texts),
        str(history_texts),
    )
    bob_join = await recv_json(bob)
    check("Борис видит свой вход", bob_join.get("type") == "system" and "Борис" in bob_join.get("text", ""), str(bob_join))
    await recv_json(bob)  # users

    alice_sees_bob = await recv_json(alice)
    check(
        "Аня получает уведомление о подключении Бориса",
        alice_sees_bob.get("type") == "system" and "Борис" in alice_sees_bob.get("text", ""),
        str(alice_sees_bob),
    )
    alice_users = await recv_json(alice)
    check("у Ани в списке оба участника", set(alice_users.get("users", [])) == {"Аня", "Борис"}, str(alice_users))

    print("2. Обмен обычными сообщениями")
    await alice.send(json.dumps({"type": "message", "text": "Привет, Борис!"}))
    to_alice = await recv_json(alice)
    to_bob = await recv_json(bob)
    for target, label in ((to_alice, "Аня"), (to_bob, "Борис")):
        check(
            f"{label} получает сообщение с полями type/username/text/timestamp",
            target.get("type") == "message"
            and target.get("username") == "Аня"
            and target.get("text") == "Привет, Борис!"
            and bool(target.get("timestamp")),
            str(target),
        )
    check("отправителю сообщение не дублируется как system", to_alice.get("type") == "message")

    await bob.send(json.dumps({"type": "message", "text": "Привет, Аня!"}))
    answer_alice = await recv_json(alice)
    answer_bob = await recv_json(bob)
    check(
        "ответ Бориса доходит до Ани",
        answer_alice.get("type") == "message" and answer_alice.get("username") == "Борис",
        str(answer_alice),
    )
    check("обратная доставка работает", answer_bob.get("text") == "Привет, Аня!", str(answer_bob))

    print("3. Подмена имени и пустые сообщения игнорируются")
    await bob.send(json.dumps({"type": "message", "username": "Взломщик", "text": "подмена"}))
    spoofed = await recv_json(alice)
    check("username берётся из соединения", spoofed.get("username") == "Борис", str(spoofed))
    await recv_json(bob)

    await alice.send(json.dumps({"type": "message", "text": "   "}))
    await bob.send(json.dumps({"type": "неизвестный", "text": "мусор"}))
    try:
        extra = await asyncio.wait_for(alice.recv(), timeout=1.0)
        check("пустые/некорректные сообщения не рассылаются", False, str(extra))
    except asyncio.TimeoutError:
        check("пустые/некорректные сообщения не рассылаются", True)

    print("4. Отключение пользователя")
    await bob.close()
    leave = await recv_json(alice)
    check(
        "Аня получает уведомление «Борис покинул чат»",
        leave.get("type") == "system" and leave.get("text") == "Участник Борис покинул чат",
        str(leave),
    )
    users_after = await recv_json(alice)
    check("список участников обновился", users_after.get("users") == ["Аня"], str(users_after))

    print("5. История для нового участника")
    bob = await websockets.connect(bob_url)
    bob_history = await recv_json(bob)
    texts = [m.get("text") for m in bob_history.get("messages", [])]
    check(
        "новый клиент видит предыдущую переписку",
        any(t == "Привет, Борис!" for t in texts),
        str(texts),
    )
    await bob.close()
    await alice.close()

    print(f"\nПройдено: {passed}, провалено: {len(failed)}")
    if failed:
        print("Проваленные проверки:", ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
