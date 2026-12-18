'use strict';

/**
 * Quebras de linha dos arquivos `.md` do contexto/template aplicado:
 * sempre CRLF, de forma idempotente.
 *
 * `\r\r\n` é UM fim de linha com o `\r` duplicado — não é linha em
 * branco. Normalizar colapsa qualquer sequência de `\r` antes de um
 * `\n` num único fim de linha, preservando linhas em branco reais
 * (`\n\n` continua `\n\n`). `\r` solto (sem `\n`) é fim de linha
 * antigo e vira um fim de linha só.
 *
 * JSON e arquivos não-`.md` não passam por aqui: ficam como estão.
 */

const path = require('node:path');

/** Texto com todos os fins de linha em LF (`\n`), sem linha em branco inventada. */
function normalizarParaLf(texto) {
    return String(texto ?? '').replace(/\r+\n/g, '\n').replace(/\r/g, '\n');
}

/** Texto com todos os fins de linha em CRLF (`\r\n`). Idempotente. */
function normalizarParaCrlf(texto) {
    return normalizarParaLf(texto).replace(/\n/g, '\r\n');
}

/** Linhas do texto, sem transformar `\r\r\n` em linha em branco. */
function dividirLinhas(texto) {
    return normalizarParaLf(texto).split('\n');
}

function ehMarkdown(caminho) {
    return path.extname(String(caminho ?? '')).toLowerCase() === '.md';
}

/** CRLF idempotente só para `.md`; qualquer outro arquivo sai intacto. */
function normalizarSeMarkdown(caminho, texto) {
    return ehMarkdown(caminho) ? normalizarParaCrlf(texto) : String(texto ?? '');
}

module.exports = {
    normalizarParaLf,
    normalizarParaCrlf,
    dividirLinhas,
    ehMarkdown,
    normalizarSeMarkdown,
};
