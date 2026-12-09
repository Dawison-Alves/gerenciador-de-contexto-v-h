@echo off
title Painel de contexto
cd /d "%~dp0"
if exist .encerrado del .encerrado >nul 2>&1

set "PHPEXE=php"
where php >nul 2>nul
if errorlevel 1 (
    for /d %%D in ("E:\laragon\bin\php\php-*" "D:\laragon\bin\php\php-*" "C:\laragon\bin\php\php-*") do (
        if exist "%%~D\php.exe" set "PHPEXE=%%~D\php.exe"
    )
)

"%PHPEXE%" -v >nul 2>nul
if errorlevel 1 (
    echo PHP nao encontrado. Instale o PHP ou ajuste o caminho neste arquivo.
    pause
    exit /b 1
)

echo Painel de contexto em http://localhost:8000
echo Para encerrar: botao "Encerrar servidor" na pagina, ou Ctrl+C nesta janela.
echo.

start "" cmd /c "ping -n 2 127.0.0.1 >nul & start http://localhost:8000"
"%PHPEXE%" -S localhost:8000

if exist .encerrado (
    del .encerrado >nul 2>&1
    exit /b 0
)
echo.
echo O servidor parou. Se apareceu erro acima (ex.: porta 8000 em uso), leia antes de fechar.
pause
