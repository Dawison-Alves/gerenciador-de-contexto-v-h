@echo off
rem Gerenciador de Contexto v-h — gerar o executável em um clique.
rem Duplo clique: instala as dependências, roda os testes e gera o .exe
rem portátil em dist\. Não inventa porcentagem: mostra a etapa atual e o
rem progresso real vem dos logs do npm / electron-builder abaixo.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Gerenciador de Contexto v-h — Gerar executável

echo ==================================================
echo  Gerenciador de Contexto v-h — Gerar executável
echo ==================================================
echo.

rem ---------- Pré-requisito: Node.js e npm ----------
where node >nul 2>nul
if errorlevel 1 (
    echo ERRO: Node.js não encontrado.
    echo Instale o Node.js (versão 20 ou maior) em https://nodejs.org
    echo e rode este arquivo de novo.
    pause
    exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
    echo ERRO: npm não encontrado, mesmo com o Node.js instalado.
    echo Reinstale o Node.js (o npm vem junto) em https://nodejs.org
    echo e rode este arquivo de novo.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('node --version') do echo Node.js %%v encontrado.
echo.

rem ---------- [1/4] Instalar dependências ----------
echo [1/4] Instalando dependências (npm install)...
echo       Isso baixa o Electron e o electron-builder na primeira vez e pode demorar alguns minutos.
call npm install
if errorlevel 1 (
    echo.
    echo ERRO na etapa [1/4]: o "npm install" falhou. Veja a mensagem acima.
    echo Nada foi gerado. Corrija o erro e rode este arquivo de novo.
    pause
    exit /b 1
)
echo.

rem ---------- [2/4] Rodar os testes ----------
echo [2/4] Rodando os testes (npm test)...
call npm test
if errorlevel 1 (
    echo.
    echo ERRO na etapa [2/4]: algum teste falhou. Veja a mensagem acima.
    echo O executável NÃO foi gerado. Corrija o erro e rode este arquivo de novo.
    pause
    exit /b 1
)
echo.

rem ---------- [3/4] Gerar o executável ----------
echo [3/4] Gerando o executável portátil (npm run dist:portable)...
echo       O electron-builder empacota o app; é a etapa mais demorada.
call npm run dist:portable
if errorlevel 1 (
    echo.
    echo ERRO na etapa [3/4]: a geração do executável falhou. Veja a mensagem acima.
    echo Corrija o erro e rode este arquivo de novo.
    pause
    exit /b 1
)
echo.

rem ---------- [4/4] Concluído ----------
echo [4/4] Concluído!
echo.
echo O executável foi gerado em:
dir /b "dist\GerenciadorDeContextoVH-portatil-*.exe"
if errorlevel 1 (
    echo.
    echo ATENÇÃO: o build terminou sem erro, mas o .exe não foi encontrado em dist\.
    echo Confira o log acima.
    pause
    exit /b 1
)
echo.
echo Para usar: copie o .exe para onde quiser e rode. Para por no menu Iniciar,
echo crie um atalho dele (botão direito ^> Criar atalho) e mova o atalho para
echo a pasta do menu Iniciar (Win+R, digite shell:start menu).
echo.
pause
endlocal
