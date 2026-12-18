'use strict';

/**
 * Instalação do contexto v-o (obediente) e do guia de projeto vazio.
 *
 * Template completo: `template/` na raiz do repositório, com
 * todos os arquivos e variações — `AGENTS-manual.md`,
 * `AGENTS-automatico.md`, `contexto/` inteiro (mapa, estado,
 * pendências, decisões, armadilhas, log, telas, ferramentas, arquivo,
 * `fila-git.md` e `biblioteca-padroes/` dentro de `contexto/`, no
 * lugar do `padroes-projeto.md`). O Gerenciador puxa tudo do template;
 * a única diferença entre template e aplicado é que o template tem
 * os dois AGENTS e a pasta `biblioteca-padroes/`, que nunca são
 * despejados no destino: grava-se `AGENTS-<modo>.md` como
 * `AGENTS.md`, conforme o modo do agente.
 * Guia: `guia-projeto-vazio/Instalacaoambiente.md` na raiz do repositório.
 *
 * Nunca sobrescreve o que já é do projeto: recusa se o destino já
 * tiver `contexto/pendencias.md`; `AGENTS.md`, `padroes-projeto.md` e
 * `fila-git.md` pré-existentes ficam como estão. No modo automático
 * a fila não é instalada e o mapa recém-copiado sai sem resíduo dela;
 * automático sobre fila pré-existente com tarefas esperando recusa no
 * pré-voo, sem tocar em nada (tarefa pendente é trabalho não
 * commitado, não se descarta).
 */

const fs = require('node:fs');
const path = require('node:path');
const padroes = require('./padroes');
const filaGit = require('./fila-git');
const coerencia = require('./coerencia-contexto');
const eol = require('./eol');

const RAIZ_REPO = path.join(__dirname, '..');
const PASTA_MODELO = path.join(RAIZ_REPO, 'template');
const GUIA_ORIGEM = path.join(RAIZ_REPO, 'guia-projeto-vazio', 'Instalacaoambiente.md');
const MODOS_AGENTE = ['automatico', 'manual'];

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

/** `true` quando a pasta do template existe (a do repo ou a injetada). */
function modeloExiste(pastaModelo) {
    const limpo = String(pastaModelo ?? '').trim();
    return ehPasta(limpo === '' ? PASTA_MODELO : path.resolve(limpo));
}

/**
 * Copia um arquivo do template: `.md` sai sempre em CRLF idempotente
 * (nunca `\r\r\n` nem LF solto no aplicado); o resto copia byte a byte.
 */
function copiarArquivo(de, para) {
    if (eol.ehMarkdown(para)) {
        fs.writeFileSync(para, eol.normalizarParaCrlf(fs.readFileSync(de, 'utf8')), 'utf8');
    } else {
        fs.copyFileSync(de, para);
    }
}

/** Copia recursivamente (arquivo ou pasta) normalizando os `.md`. */
function copiarRecursivo(de, para) {
    if (fs.statSync(de).isDirectory()) {
        fs.mkdirSync(para, { recursive: true });
        for (const item of fs.readdirSync(de)) {
            copiarRecursivo(path.join(de, item), path.join(para, item));
        }
    } else {
        copiarArquivo(de, para);
    }
}

/** Copia uma árvore sem sobrescrever os caminhos relativos em `preservar`. */
function copiarArvore(origem, destino, preservar, relativoBase) {
    fs.mkdirSync(destino, { recursive: true });
    for (const item of fs.readdirSync(origem, { withFileTypes: true })) {
        const relativo = relativoBase ? relativoBase + '/' + item.name : item.name;
        const de = path.join(origem, item.name);
        const para = path.join(destino, item.name);
        if (item.isDirectory()) {
            if (!preservar.has(relativo + '/')) {
                copiarArvore(de, para, preservar, relativo);
            }
        } else if (!preservar.has(relativo)) {
            copiarArquivo(de, para);
        }
    }
}

/**
 * Instala o contexto v-o puxando tudo do template, com filtro:
 * `AGENTS-<modo>.md` vira `<destino>/AGENTS.md` (só se não
 * pré-existia), as variantes e a `biblioteca-padroes/` nunca vão para
 * o destino, `contexto/` é copiado sem sobrescrever
 * `padroes-projeto.md` nem `fila-git.md` pré-existentes, no
 * automático a fila não é instalada e o mapa recém-copiado sai sem
 * resíduo dela (no manual, com a fila). O padrão escolhido (padrão:
 * `padroes.PADRAO_BASE`) é instalado de
 * `template/contexto/biblioteca-padroes/` com a tag, gravado como
 * `contexto/padroes-projeto.md` no aplicado, sem levar a biblioteca.
 *
 * Pré-voo, antes de escrever qualquer coisa: template completo,
 * guarda de `pendencias.md` existente e, no automático, fila
 * pré-existente com tarefas esperando recusa sem tocar em nada.
 *
 * `opcoes`: `{ modoAgente: 'automatico'|'manual' (padrão
 * 'automatico'), padrao: nome do padrão (padrão PADRAO_BASE),
 * pastaModelo: template alternativo (testes) }`.
 * @returns {{contexto: string, padrao: string|null, modoAgente: string}}
 *   `padrao` é o padrão instalado, ou `null` quando um
 *   `padroes-projeto.md` pré-existente foi preservado.
 */
function instalarContexto(destinoRaiz, opcoes) {
    const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const destino = validarDestino(destinoRaiz);
    const modoAgente = MODOS_AGENTE.includes(opcoesObjeto.modoAgente)
        ? opcoesObjeto.modoAgente
        : 'automatico';
    const pastaModelo = String(opcoesObjeto.pastaModelo ?? '').trim() === ''
        ? PASTA_MODELO
        : path.resolve(String(opcoesObjeto.pastaModelo).trim());
    const padraoEscolhido = padroes.validarNomePadrao(
        opcoesObjeto.padrao === undefined || opcoesObjeto.padrao === null
            ? padroes.PADRAO_BASE
            : opcoesObjeto.padrao,
    );

    /* ---------- Pré-voo: nada é escrito antes destas guardas ---------- */
    if (!ehPasta(pastaModelo)) {
        throw new Error('Modelo de contexto não encontrado (pasta template/).');
    }
    const modeloContexto = path.join(pastaModelo, 'contexto');
    if (!ehPasta(modeloContexto)) {
        throw new Error('Modelo de contexto sem a pasta contexto/.');
    }
    const agentsOrigem = path.join(pastaModelo, 'AGENTS-' + modoAgente + '.md');
    if (!fs.existsSync(agentsOrigem)) {
        throw new Error('Modelo de contexto sem o AGENTS-' + modoAgente + '.md.');
    }
    const biblioteca = path.join(pastaModelo, 'contexto', 'biblioteca-padroes');
    const padraoOrigem = path.join(biblioteca, padraoEscolhido + '.md');
    if (!fs.existsSync(padraoOrigem)) {
        throw new Error('Padrão "' + padraoEscolhido + '" não encontrado na biblioteca do template.');
    }
    const contextoDestino = path.join(destino, 'contexto');
    if (fs.existsSync(path.join(contextoDestino, 'pendencias.md'))) {
        throw new Error('Já existe um contexto em ' + contextoDestino + '. Nada foi sobrescrito.');
    }
    const filaDestino = path.join(contextoDestino, 'fila-git.md');
    const filaPreExistente = fs.existsSync(filaDestino);
    if (modoAgente === 'automatico' && filaPreExistente) {
        const tarefas = filaGit.lerFila(contextoDestino).tarefas;
        if (tarefas.length > 0) {
            throw new Error('A fila do git existente tem ' + tarefas.length
                + (tarefas.length === 1 ? ' tarefa esperando' : ' tarefas esperando')
                + ' (' + tarefas.map((tarefa) => tarefa.id).join(', ') + '). '
                + 'No modo Automático a fila não existe, então a instalação foi '
                + 'recusada sem tocar em nada, para não perder trabalho pendente: '
                + 'execute ou exclua as tarefas e tente de novo, ou instale no modo Manual.');
        }
    }
    const agentsPreExistente = fs.existsSync(path.join(destino, 'AGENTS.md'));
    const padroesPreExistente = fs.existsSync(path.join(contextoDestino, 'padroes-projeto.md'));

    /* ---------- Cópia filtrada do template ---------- */
    const preservar = new Set(['biblioteca-padroes/']);
    if (padroesPreExistente) {
        preservar.add('padroes-projeto.md');
    }
    if (filaPreExistente || modoAgente === 'automatico') {
        // Pré-existente fica como está; no automático, a fila do
        // template simplesmente não é instalada.
        preservar.add('fila-git.md');
    }
    copiarArvore(modeloContexto, contextoDestino, preservar, '');
    // Raiz do template: só o AGENTS do modo vira AGENTS.md; variantes
    // e biblioteca-padroes nunca são despejadas no destino. Outro
    // arquivo futuro da raiz vai para a raiz do destino, sem
    // sobrescrever o que já existir.
    for (const item of fs.readdirSync(pastaModelo)) {
        if (item === 'contexto'
            || item === 'AGENTS-manual.md' || item === 'AGENTS-automatico.md') {
            continue;
        }
        const origem = path.join(pastaModelo, item);
        const alvo = path.join(destino, item);
        if (!fs.existsSync(alvo)) {
            copiarRecursivo(origem, alvo);
        }
    }
    if (!agentsPreExistente) {
        copiarArquivo(agentsOrigem, path.join(destino, 'AGENTS.md'));
    }

    // Mapa recém-copiado coerente com o modo, sem resíduo nem duplicação.
    const caminhoMapa = path.join(contextoDestino, 'mapa.md');
    if (fs.existsSync(caminhoMapa)) {
        const textoMapa = fs.readFileSync(caminhoMapa, 'utf8');
        const mapaCoerente = modoAgente === 'manual'
            ? coerencia.mapaComFila(textoMapa)
            : coerencia.mapaSemFila(textoMapa);
        if (mapaCoerente !== textoMapa) {
            fs.writeFileSync(caminhoMapa, eol.normalizarParaCrlf(mapaCoerente), { encoding: 'utf8' });
        }
    }

    // Fila recém-copiada do template sai em CRLF, igual ao resto do
    // contexto aplicado, mesmo se o template um dia vier em LF.
    // Fila pré-existente fica como está.
    if (modoAgente === 'manual' && !filaPreExistente && fs.existsSync(filaDestino)) {
        const textoFila = fs.readFileSync(filaDestino, 'utf8');
        const filaCrlf = filaGit.paraCrlf(textoFila);
        if (filaCrlf !== textoFila) {
            fs.writeFileSync(filaDestino, filaCrlf, { encoding: 'utf8' });
        }
    }

    // Padrão escolhido da biblioteca do template, com a tag, em CRLF
    // igual ao resto do contexto aplicado, substituindo só a cópia
    // recém-instalada do template.
    let padrao = null;
    if (!padroesPreExistente) {
        const texto = padroes.comTag(fs.readFileSync(padraoOrigem, 'utf8'), padraoEscolhido);
        fs.writeFileSync(
            path.join(contextoDestino, 'padroes-projeto.md'),
            filaGit.paraCrlf(texto),
            { encoding: 'utf8' },
        );
        padrao = padraoEscolhido;
    }
    return { contexto: contextoDestino, padrao, modoAgente };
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
    copiarArquivo(GUIA_ORIGEM, guiaDestino);
    return guiaDestino;
}

module.exports = {
    PASTA_MODELO,
    instalarContexto,
    instalarGuia,
    modeloExiste,
};
