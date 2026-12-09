@echo off
rem Gerenciador de Contexto v-h — gerar o instalador em um clique.
rem Duplo clique: instala as dependências, roda os testes e gera o
rem instalador (setup.exe) em dist\. Não inventa porcentagem: mostra a
rem etapa atual e o progresso real vem dos logs do npm / electron-builder
rem abaixo.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Gerenciador de Contexto v-h — Gerar instalador

echo ==================================================
echo  Gerenciador de Contexto v-h — Gerar instalador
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
    echo O instalador NÃO foi gerado. Corrija o erro e rode este arquivo de novo.
    pause
    exit /b 1
)
echo.

rem ---------- [3/4] Gerar o instalador ----------
echo [3/4] Gerando o instalador (npm run dist:instalador)...
echo       O electron-builder empacota o app; é a etapa mais demorada.
call npm run dist:instalador
if errorlevel 1 (
    echo.
    echo ERRO na etapa [3/4]: a geração do instalador falhou. Veja a mensagem acima.
    echo Corrija o erro e rode este arquivo de novo.
    pause
    exit /b 1
)
echo.

rem ---------- [4/4] Concluído ----------
echo [4/4] Concluído!
echo.
echo O instalador foi gerado em:
dir /b "dist\GerenciadorDeContextoVH-setup-*.exe"
if errorlevel 1 (
    echo.
    echo ATENÇÃO: o build terminou sem erro, mas o setup.exe não foi encontrado em dist\.
    echo Confira o log acima.
    pause
    exit /b 1
)
echo.
echo Para usar: rode o setup.exe (ele pergunta a pasta, cria o atalho no
echo menu Iniciar e o desinstalador). As atualizações depois chegam pela
echo aba Sobre do app — não é preciso gerar o instalador de novo a cada
echo versão: publicar é só subir o código no main e criar a tag vX.Y.Z,
echo que o GitHub Actions gera o instalador e anexa na Release sozinho.
echo.
pause
endlocal
