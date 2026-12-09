'use strict';

/**
 * Instalação do template de contexto vh-2 e do guia de projeto vazio.
 *
 * Template: `modelo-contexto/` na raiz do repositório.
 * Guia: `guia-projeto-vazio/Instalacaoambiente.md` na raiz do repositório.
 *
 * Nunca sobrescreve: recusa se o destino já tiver `contexto/pendencias.md`
 * ou `Instalacaoambiente.md`.
 */

const fs = require('node:fs');
const path = require('node:path');

const RAIZ_REPO = path.join(__dirname, '..');
const PASTA_MODELO = path.join(RAIZ_REPO, 'modelo-contexto');
const GUIA_ORIGEM = path.join(RAIZ_REPO, 'guia-projeto-vazio', 'Instalacaoambiente.md');

function ehPasta(caminho) {
    try {
        return fs.statSync(caminho).isDirectory();
    } catch {
        return false;
    }
}

function validarDestino(destinoRaiz) {
    const limpo = String(destinoRaiz ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta de destino não informada.');
    }
    const destino = path.resolve(limpo);
    if (!ehPasta(destino)) {
        throw new Error('Pasta de destino não encontrada.');
    }
    return destino;
}

/** `true` quando a pasta `modelo-contexto/` existe na raiz do repositório. */
function modeloExiste() {
    return ehPasta(PASTA_MODELO);
}

/**
 * Copia `modelo-contexto/` para `<destino>/contexto/`.
 * O template é um esqueleto de projeto: `modelo-contexto/contexto/` vira
 * `<destino>/contexto/` e os demais arquivos do template (`AGENTS.md`, ...)
 * vão para a raiz do destino (sem sobrescrever os que já existirem).
 * Recusa se já existir `contexto/pendencias.md` (não sobrescrever).
 * @returns {{contexto: string}}
 */
function instalarContexto(destinoRaiz) {
    const destino = validarDestino(destinoRaiz);
    if (!modeloExiste()) {
        throw new Error('Modelo de contexto não encontrado (pasta modelo-contexto/).');
    }
    const contextoDestino = path.join(destino, 'contexto');
    if (fs.existsSync(path.join(contextoDestino, 'pendencias.md'))) {
        throw new Error('Já existe um contexto em ' + contextoDestino + '. Nada foi sobrescrito.');
    }
    const modeloContexto = path.join(PASTA_MODELO, 'contexto');
    if (!ehPasta(modeloContexto)) {
        throw new Error('Modelo de contexto sem a pasta contexto/.');
    }
    fs.cpSync(modeloContexto, contextoDestino, { recursive: true });
    for (const item of fs.readdirSync(PASTA_MODELO)) {
        if (item === 'contexto') {
            continue;
        }
        const origem = path.join(PASTA_MODELO, item);
        const alvo = path.join(destino, item);
        if (fs.existsSync(alvo)) {
            continue; // nunca sobrescreve o que já existe no destino
        }
        fs.cpSync(origem, alvo, { recursive: true });
    }
    return { contexto: contextoDestino };
}

/**
 * Copia `guia-projeto-vazio/Instalacaoambiente.md` para `<destino>/Instalacaoambiente.md`.
 * Recusa se o arquivo já existir.
 * @returns {string} o caminho do arquivo instalado
 */
function instalarGuia(destinoRaiz) {
    const destino = validarDestino(destinoRaiz);
    if (!fs.existsSync(GUIA_ORIGEM)) {
        throw new Error('Guia de instalação não encontrado (guia-projeto-vazio/Instalacaoambiente.md).');
    }
    const guiaDestino = path.join(destino, 'Instalacaoambiente.md');
    if (fs.existsSync(guiaDestino)) {
        throw new Error('Já existe um Instalacaoambiente.md em ' + destino + '. Nada foi sobrescrito.');
    }
    fs.copyFileSync(GUIA_ORIGEM, guiaDestino);
    return guiaDestino;
}

module.exports = {
    instalarContexto,
    instalarGuia,
    modeloExiste,
};
