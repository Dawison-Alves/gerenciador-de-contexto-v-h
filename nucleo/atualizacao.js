'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Funções puras da atualização automática (sem Electron, sem rede):
 * comparar versões, decidir se há atualização e ler o CHANGELOG.
 * A parte de rede (baixar/instalar) vive em `electron/atualizador.js`.
 */

/** Caminho do CHANGELOG.md empacotado com o app. */
function caminhoChangelog() {
    return path.join(__dirname, '..', 'CHANGELOG.md');
}

/** Lê o CHANGELOG.md e devolve o texto integral. */
function lerChangelog(caminho) {
    const arquivo = caminho || caminhoChangelog();
    return fs.readFileSync(arquivo, 'utf8');
}

/**
 * Normaliza uma versão para comparar: aceita "1.4.0" ou "v1.4.0";
 * descarta sufixo de pré-lançamento ("-beta.1") e de build ("+x").
 * Devolve [maior, menor, patch] como números (parte ausente vale 0).
 */
function partesDaVersao(versao) {
    if (typeof versao !== 'string') {
        return [0, 0, 0];
    }
    const limpa = versao.trim().replace(/^v/i, '').split('-')[0].split('+')[0];
    return limpa.split('.').slice(0, 3).map((parte) => {
        const numero = Number.parseInt(parte, 10);
        return Number.isFinite(numero) ? numero : 0;
    });
}

/**
 * Compara duas versões: -1 se `a` < `b`, 0 se iguais, 1 se `a` > `b`.
 * Ex.: compararVersoes('1.10.0', '1.9.0') === 1.
 */
function compararVersoes(a, b) {
    const partesA = partesDaVersao(a);
    const partesB = partesDaVersao(b);
    for (let i = 0; i < 3; i++) {
        const pa = partesA[i] || 0;
        const pb = partesB[i] || 0;
        if (pa !== pb) {
            return pa < pb ? -1 : 1;
        }
    }
    return 0;
}

/** Verdadeiro quando a versão remota é maior que a versão atual. */
function ehAtualizacaoDisponivel(atual, remota) {
    if (!atual || !remota) {
        return false;
    }
    return compararVersoes(remota, atual) > 0;
}

module.exports = {
    caminhoChangelog,
    lerChangelog,
    compararVersoes,
    ehAtualizacaoDisponivel,
};
