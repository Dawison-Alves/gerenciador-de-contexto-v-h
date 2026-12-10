'use strict';

/**
 * Projetos salvos do Gerenciador de Contexto.
 *
 * Arquivo: `<dadosDir>/projetos.json`, formato:
 *   { versao: 1, projetos: [{ nome, caminho, ultimoAcesso }], ultimo: <caminho|null> }
 * Arquivo ausente = lista vazia. Formato antigo (sem `versao`, ou um array
 * solto) é lido como versão 1 — a atualização 1.6.0 → 1.6.1 não perde os
 * projetos salvos. Gravação atômica (temporário + renomear).
 */

const fs = require('node:fs');
const path = require('node:path');

function caminhoArquivo(dadosDir) {
    const limpo = String(dadosDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta de dados não informada.');
    }
    return path.join(path.resolve(limpo), 'projetos.json');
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

const VERSAO_PROJETOS = 1;

function normalizarLista(lista) {
    if (Array.isArray(lista)) {
        return { versao: VERSAO_PROJETOS, projetos: lista, ultimo: null };
    }
    const objeto = lista && typeof lista === 'object' ? lista : {};
    const projetos = Array.isArray(objeto.projetos) ? objeto.projetos : [];
    return {
        versao: VERSAO_PROJETOS,
        projetos: projetos
            .filter((projeto) => projeto && typeof projeto.caminho === 'string')
            .map((projeto) => ({
                nome: String(projeto.nome ?? path.basename(projeto.caminho)),
                caminho: projeto.caminho,
                ultimoAcesso: projeto.ultimoAcesso ?? null,
            })),
        ultimo: typeof objeto.ultimo === 'string' ? objeto.ultimo : null,
    };
}

/** Lê `projetos.json`; arquivo ausente vira lista vazia. */
function carregarProjetos(dadosDir) {
    const caminho = caminhoArquivo(dadosDir);
    let bruto;
    try {
        bruto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { versao: VERSAO_PROJETOS, projetos: [], ultimo: null };
        }
        throw erro;
    }
    let lista;
    try {
        lista = JSON.parse(bruto);
    } catch {
        throw new Error('O arquivo projetos.json está com JSON inválido.');
    }
    return normalizarLista(lista);
}

/** Grava a lista de projetos de forma atômica. Aceita `{projetos, ultimo}` ou um array. */
function salvarProjetos(dadosDir, lista) {
    const caminho = caminhoArquivo(dadosDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const normalizada = normalizarLista(lista);
    escreverAtomico(caminho, JSON.stringify(normalizada, null, 2) + '\n');
    return normalizada;
}

/** Adiciona um projeto (ou atualiza o nome, se o caminho já existir) e marca como último. */
function adicionarProjeto(dadosDir, nome, caminho) {
    const nomeLimpo = String(nome ?? '').trim();
    const caminhoLimpo = String(caminho ?? '').trim();
    if (nomeLimpo === '') {
        throw new Error('Nome do projeto não pode ser vazio.');
    }
    if (caminhoLimpo === '') {
        throw new Error('Caminho do projeto não pode ser vazio.');
    }
    const lista = carregarProjetos(dadosDir);
    const agora = new Date().toISOString();
    const existente = lista.projetos.find((projeto) => projeto.caminho === caminhoLimpo);
    if (existente) {
        existente.nome = nomeLimpo;
        existente.ultimoAcesso = agora;
    } else {
        lista.projetos.push({ nome: nomeLimpo, caminho: caminhoLimpo, ultimoAcesso: agora });
    }
    lista.projetos.sort((a, b) => String(b.ultimoAcesso ?? '').localeCompare(String(a.ultimoAcesso ?? '')));
    lista.ultimo = caminhoLimpo;
    salvarProjetos(dadosDir, lista);
    return { nome: nomeLimpo, caminho: caminhoLimpo, ultimoAcesso: agora };
}

/** Remove um projeto pelo caminho. Retorna `true` se existia. */
function removerProjeto(dadosDir, caminho) {
    const caminhoLimpo = String(caminho ?? '').trim();
    const lista = carregarProjetos(dadosDir);
    const antes = lista.projetos.length;
    lista.projetos = lista.projetos.filter((projeto) => projeto.caminho !== caminhoLimpo);
    if (lista.projetos.length === antes) {
        return false;
    }
    if (lista.ultimo === caminhoLimpo) {
        lista.ultimo = lista.projetos.length > 0 ? lista.projetos[0].caminho : null;
    }
    salvarProjetos(dadosDir, lista);
    return true;
}

/** Atualiza `ultimoAcesso` e marca o projeto como último acessado. */
function tocarProjeto(dadosDir, caminho) {
    const caminhoLimpo = String(caminho ?? '').trim();
    const lista = carregarProjetos(dadosDir);
    const projeto = lista.projetos.find((item) => item.caminho === caminhoLimpo);
    if (!projeto) {
        throw new Error('Projeto não encontrado na lista de projetos salvos.');
    }
    projeto.ultimoAcesso = new Date().toISOString();
    lista.projetos.sort((a, b) => String(b.ultimoAcesso ?? '').localeCompare(String(a.ultimoAcesso ?? '')));
    lista.ultimo = caminhoLimpo;
    salvarProjetos(dadosDir, lista);
    return projeto;
}

module.exports = {
    VERSAO_PROJETOS,
    carregarProjetos,
    salvarProjetos,
    adicionarProjeto,
    removerProjeto,
    tocarProjeto,
};
