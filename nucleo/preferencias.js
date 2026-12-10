'use strict';

/**
 * Preferências do Gerenciador de Contexto (tema escolhido etc.).
 *
 * Arquivo: `<dadosDir>/preferencias.json`, formato versionado:
 *   { versao: 1, tema: { id, nome, primaria, fundo, modo } }
 *
 * O arquivo vive em `dados/` (userData do Electron), ao lado de
 * `projetos.json` — e não no `localStorage`, que é limpo quando o
 * armazenamento local do app é apagado. O `localStorage` continua como
 * fallback imediato na tela; o arquivo é a fonte que sobrevive a
 * reinícios e a atualizações do app.
 *
 * Arquivo ausente = sem preferências salvas. Formato antigo (sem
 * `versao`) é lido como versão 1. Gravação atômica (temporário +
 * renomear), como em `projetos.js`.
 */

const fs = require('node:fs');
const path = require('node:path');

const VERSAO_PREFERENCIAS = 1;

function caminhoArquivo(dadosDir) {
    const limpo = String(dadosDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta de dados não informada.');
    }
    return path.join(path.resolve(limpo), 'preferencias.json');
}

function escreverAtomico(caminho, texto) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, texto, { encoding: 'utf8' });
        fs.renameSync(temporario, caminho);
    } catch (erro) {
        try {
            fs.unlinkSync(temporario);
        } catch {
            // O temporário pode nem ter sido criado.
        }
        throw erro;
    }
}

/** Normaliza qualquer valor lido para o formato da versão atual. */
function normalizarPreferencias(valor) {
    const objeto = valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};
    const tema = objeto.tema && typeof objeto.tema === 'object' ? objeto.tema : null;
    return {
        versao: VERSAO_PREFERENCIAS,
        tema: tema && typeof tema.primaria === 'string' && typeof tema.fundo === 'string'
            ? {
                id: typeof tema.id === 'string' ? tema.id : 'personalizado',
                nome: typeof tema.nome === 'string' ? tema.nome : 'Personalizado',
                primaria: tema.primaria,
                fundo: tema.fundo,
                modo: tema.modo === 'escuro' ? 'escuro' : 'claro',
            }
            : null,
    };
}

/** Lê `preferencias.json`; arquivo ausente vira preferências vazias. */
function lerPreferencias(dadosDir) {
    const caminho = caminhoArquivo(dadosDir);
    let bruto;
    try {
        bruto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { versao: VERSAO_PREFERENCIAS, tema: null };
        }
        throw erro;
    }
    let valor;
    try {
        valor = JSON.parse(bruto);
    } catch {
        throw new Error('O arquivo preferencias.json está com JSON inválido.');
    }
    return normalizarPreferencias(valor);
}

/** Grava as preferências de forma atômica, sempre no formato versionado. */
function salvarPreferencias(dadosDir, valor) {
    const caminho = caminhoArquivo(dadosDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const normalizadas = normalizarPreferencias(valor);
    escreverAtomico(caminho, JSON.stringify(normalizadas, null, 2) + '\n');
    return normalizadas;
}

/** Grava só o tema, preservando o resto das preferências salvas. */
function salvarTema(dadosDir, tema) {
    let atuais;
    try {
        atuais = lerPreferencias(dadosDir);
    } catch {
        // Arquivo corrompido: recomeça do zero em vez de perder o tema novo.
        atuais = { versao: VERSAO_PREFERENCIAS, tema: null };
    }
    atuais.tema = tema;
    return salvarPreferencias(dadosDir, atuais);
}

module.exports = {
    VERSAO_PREFERENCIAS,
    lerPreferencias,
    salvarPreferencias,
    salvarTema,
};
