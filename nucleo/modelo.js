'use strict';

/**
 * Instalação do template de contexto vh-2 e do guia de projeto vazio.
 *
 * Template: `modelo-contexto/` na raiz do repositório.
 * Guia: `guia-projeto-vazio/Instalacaoambiente.md` na raiz do repositório.
 * Padrão base: `biblioteca-padroes/Laravel sem Vite - Tailwind.md` (semente
 * versionada) — a instalação copia o padrão base da biblioteca
 * (`dados/padroes/Laravel sem Vite - Tailwind.md`, semeada na hora se
 * preciso) para `<destino>/contexto/padroes-projeto.md`, com a tag
 * `<!-- padrão: Laravel sem Vite - Tailwind -->`. O `padroes-projeto.md`
 * NÃO mora mais no template. Caso extremo (sem biblioteca e sem semente):
 * a instalação segue sem o `padroes-projeto.md` e devolve `padrao: null` —
 * o projeto continua válido, só mostra "não identificado" até receber um
 * padrão.
 *
 * Nunca sobrescreve: recusa se o destino já tiver `contexto/pendencias.md`
 * ou `Instalacaoambiente.md`.
 */

const fs = require('node:fs');
const path = require('node:path');
const padroes = require('./padroes');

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
 * Depois, copia o padrão base para `<destino>/contexto/padroes-projeto.md`
 * com a tag: da biblioteca (`dadosDir/padroes/Laravel sem Vite - Tailwind.md`, semeada na hora se
 * preciso) ou, sem `dadosDir` ou sem a biblioteca, da semente versionada
 * `biblioteca-padroes/Laravel sem Vite - Tailwind.md`. Sem nenhuma das duas, instala sem o padrão
 * (`padrao: null`) e não quebra. Nunca sobrescreve um `padroes-projeto.md`
 * que já exista no destino.
 * `opcoes.sementeBase` (só para testes) substitui o caminho da semente.
 * @returns {{contexto: string, padrao: string|null}}
 */
function instalarContexto(destinoRaiz, dadosDir, opcoes) {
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
    const padrao = instalarPadraoBase(contextoDestino, dadosDir, opcoes);
    return { contexto: contextoDestino, padrao };
}

/**
 * Copia o padrão base para `<contextoDestino>/padroes-projeto.md` com a tag.
 * Ordem: biblioteca (`dadosDir/padroes/Laravel sem Vite - Tailwind.md`, semeada antes) → semente
 * versionada. Sem nenhuma das duas, ou se o arquivo já existir no destino,
 * não escreve nada.
 * @returns {string|null} `'Laravel sem Vite - Tailwind'` quando copiou, `null` caso contrário
 */
function instalarPadraoBase(contextoDestino, dadosDir, opcoes) {
    const destino = path.join(contextoDestino, 'padroes-projeto.md');
    if (fs.existsSync(destino)) {
        return null; // nunca sobrescreve um padroes-projeto.md existente
    }
    let origem = null;
    const dadosLimpo = String(dadosDir ?? '').trim();
    if (dadosLimpo !== '') {
        try {
            padroes.semearPadraoBase(dadosLimpo);
        } catch {
            // Semeadura falhou: tenta a semente versionada abaixo.
        }
        const daBiblioteca = path.join(path.resolve(dadosLimpo), 'padroes', padroes.PADRAO_BASE + '.md');
        if (fs.existsSync(daBiblioteca)) {
            origem = daBiblioteca;
        }
    }
    if (!origem) {
        const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
        const semente = opcoesObjeto.sementeBase
            ? String(opcoesObjeto.sementeBase)
            : padroes.caminhoSementeBase();
        if (fs.existsSync(semente)) {
            origem = semente;
        }
    }
    if (!origem) {
        return null;
    }
    const texto = padroes.comTag(fs.readFileSync(origem, 'utf8'), padroes.PADRAO_BASE);
    fs.writeFileSync(destino, texto, { encoding: 'utf8' });
    return padroes.PADRAO_BASE;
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
