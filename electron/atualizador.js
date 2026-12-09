'use strict';

const { app } = require('electron');

/**
 * Atualização automática pelo GitHub (electron-updater).
 *
 * Só funciona no app instalado (empacotado): em desenvolvimento não existe
 * `app-update.yml` e o electron-updater não tem de onde buscar a release.
 * O download é manual (autoDownload: false): a tela verifica, mostra o
 * progresso e só instala quando o usuário clica em "Instalar atualização".
 *
 * O electron-updater é carregado com preguiça e com try/catch: se a
 * dependência faltar, as funções devolvem erro claro em vez de derrubar o app.
 */

const REPO = 'Dawison-Alves/gerenciador-de-contexto-v-h';

let configurado = false;
let baixada = false;
let versaoDisponivel = null;

function carregarAtualizador() {
    try {
        // eslint-disable-next-line global-require
        return require('electron-updater').autoUpdater;
    } catch {
        return null;
    }
}

/** Liga os eventos do electron-updater ao estado enviado para a tela. */
function configurarAtualizador(janela) {
    if (configurado || !app.isPackaged) {
        return;
    }
    const autoUpdater = carregarAtualizador();
    if (!autoUpdater) {
        return;
    }
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = null;

    const enviar = (estado) => {
        if (janela && !janela.isDestroyed()) {
            janela.webContents.send('atualizacao:estado', estado);
        }
    };

    autoUpdater.on('checking-for-update', () => {
        enviar({ fase: 'verificando' });
    });
    autoUpdater.on('update-available', (info) => {
        versaoDisponivel = info && info.version ? String(info.version) : null;
        enviar({ fase: 'disponivel', versao: versaoDisponivel });
    });
    autoUpdater.on('update-not-available', () => {
        enviar({ fase: 'sem-atualizacao', versao: app.getVersion() });
    });
    autoUpdater.on('download-progress', (progresso) => {
        const percentual = progresso && Number.isFinite(progresso.percent)
            ? Math.round(progresso.percent)
            : 0;
        enviar({ fase: 'baixando', versao: versaoDisponivel, progresso: percentual });
    });
    autoUpdater.on('update-downloaded', (info) => {
        baixada = true;
        versaoDisponivel = info && info.version ? String(info.version) : versaoDisponivel;
        enviar({ fase: 'pronta', versao: versaoDisponivel });
    });
    autoUpdater.on('error', (erro) => {
        enviar({
            fase: 'erro',
            erro: 'Não foi possível verificar atualizações no GitHub ('
                + REPO + '). Verifique a conexão com a internet e tente de novo. '
                + (erro && erro.message ? 'Detalhe: ' + erro.message : ''),
        });
    });
    configurado = true;
}

/**
 * Verifica se há atualização no GitHub. Devolve { disponivel, versao }.
 * Em desenvolvimento ou sem a dependência, lança erro claro em pt-BR.
 */
async function verificarAtualizacao() {
    if (!app.isPackaged) {
        throw new Error(
            'A verificação de atualizações só funciona no app instalado. '
            + 'Em desenvolvimento, baixe a versão nova no GitHub (' + REPO + ').',
        );
    }
    const autoUpdater = carregarAtualizador();
    if (!autoUpdater) {
        throw new Error('O módulo de atualização não está instalado neste app.');
    }
    baixada = false;
    versaoDisponivel = null;
    let resultado;
    try {
        resultado = await autoUpdater.checkForUpdates();
    } catch (erro) {
        throw new Error(
            'Não foi possível verificar atualizações no GitHub (' + REPO + '). '
            + 'Verifique a conexão com a internet e tente de novo. '
            + (erro && erro.message ? 'Detalhe: ' + erro.message : ''),
        );
    }
    const remota = resultado && resultado.updateInfo && resultado.updateInfo.version
        ? String(resultado.updateInfo.version)
        : null;
    const disponivel = Boolean(remota);
    if (disponivel) {
        versaoDisponivel = remota;
        try {
            await autoUpdater.downloadUpdate();
        } catch (erro) {
            throw new Error(
                'A atualização ' + remota + ' foi encontrada, mas o download falhou. '
                + 'Verifique a conexão com a internet e tente de novo. '
                + (erro && erro.message ? 'Detalhe: ' + erro.message : ''),
            );
        }
    }
    return { disponivel, versao: remota };
}

/** Fecha o app e instala a atualização já baixada. */
function instalarAtualizacao() {
    if (!baixada) {
        throw new Error('Nenhuma atualização baixada para instalar. Verifique antes se há atualização.');
    }
    const autoUpdater = carregarAtualizador();
    if (!autoUpdater) {
        throw new Error('O módulo de atualização não está instalado neste app.');
    }
    autoUpdater.quitAndInstall();
}

module.exports = {
    configurarAtualizador,
    verificarAtualizacao,
    instalarAtualizacao,
};
