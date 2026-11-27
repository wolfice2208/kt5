@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Создаю виртуальное окружение .venv ...
    python -m venv .venv || goto :error
)

echo [2/3] Проверяю зависимости ...
".venv\Scripts\python.exe" -c "import fastapi, uvicorn, websockets" 2>nul
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto :error
)

echo [3/3] Запускаю backend на http://127.0.0.1:8011 ...
echo       Документация: http://127.0.0.1:8011/docs
".venv\Scripts\python.exe" -m uvicorn main:app --reload --host 127.0.0.1 --port 8011 --app-dir backend
goto :eof

:error
echo Ошибка запуска backend. Проверьте, что установлен Python 3.11+.
pause
exit /b 1
