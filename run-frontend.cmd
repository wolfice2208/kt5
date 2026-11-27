@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo [1/2] Устанавливаю зависимости ...
    call npm install || goto :error
)

echo [2/2] Запускаю frontend на http://localhost:5181 ...
echo       Откройте две вкладки с разными именами.
call npm run dev
goto :eof

:error
echo Ошибка запуска frontend. Проверьте, что установлен Node.js 18+.
pause
exit /b 1
