'use strict';

/**
 * Coerência da configuração com o contexto inteiro (1.8.2).
 *
 * Princípio (Dawison, 2026-12-11): cada modificação relevante adapta
 * não só o AGENTS, mas o contexto como um todo. O Gerenciador cria,
 * apaga e edita os arquivos de acordo com cada configuração:
 *
 * - Modo Automático (nenhuma operação manual): NÃO existe
 *   `contexto/fila-git.md`, NÃO existe linha da fila no
 *   `contexto/mapa.md` (nem nos Docs, nem na tabela de donos) e o
 *   AGENTS não traz regra de fila — vale o commit direto. Um modelo
 *   só, sem resíduo do outro.
 * - Qualquer operação manual (Manual, ou Personalizado com algo
 *   manual): o Gerenciador cria a `fila-git.md` com o cabeçalho de
 *   formato, adiciona a linha dela no mapa (Docs + dono) e a regra
 *   correspondente na área de Comandos do AGENTS (seção gerenciada).
 * - Voltar para Automático apaga a fila e a linha do mapa e remove a
 *   regra de fila do AGENTS. SEGURANÇA: com tarefa esperando na fila,
 *   a troca é BLOQUEADA com aviso claro — nunca apaga por cima de
 *   trabalho pendente.
 *
 * Tudo passa pela prévia (`planejarCoerencia`) antes de aplicar: a
 * tela mostra no modal de aviso a lista completa do que será criado,
 * apagado e editado. Abrir o projeto nunca escreve nada — a coerência
 * só se aplica ao salvar/aplicar configuração, com o modal.
 *
 * Contrato do AGENTS (1.8.1) continua: sem AGENTS.md, nada é criado
 * para ele; a seção gerenciada só entra depois da instalação. O
 * Funcionamento do contexto nunca é tocado.
 */

const fs = require('node:fs');
const path = require('node:path');
const preconfiguracoes = require('./preconfiguracoes');
const configuracaoProjeto = require('./configuracao-projeto');
const filaGit = require('./fila-git');

const LINHA_DONO_FILA = '| tarefas de git preparadas pelo agente (fila) | `fila-git.md` |';
const LINHA_DONO_PENDENCIAS = '| registro, ID, prioridade e status das pendências | `pendencias.md` (registro único) |';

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

function lerSeExistir(caminho) {
    try {
        return fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return null;
        }
        throw erro;
    }
}

/* ---------- mapa.md: linha da fila (Docs + dono) ---------- */

/**
 * Mapa com a linha da fila: `fila-git.md` na lista de Docs e a linha
 * de dono na tabela. Idempotente; preserva CRLF/LF. Sem os pontos de
 * encaixe conhecidos, devolve o texto como está (não inventa estrutura
 * num mapa que o usuário reescreveu).
 */
function mapaComFila(textoMapa) {
    const crlf = String(textoMapa).includes('\r\n');
    let texto = String(textoMapa).replace(/\r\n/g, '\n');
    if (!texto.includes('`fila-git.md`')) {
        // Lista de Docs do template: "... `pendencias.md`, `telas/`, ..."
        if (texto.includes('`pendencias.md`, ')) {
            texto = texto.replace('`pendencias.md`, ', '`pendencias.md`, `fila-git.md`, ');
        }
    }
    if (!texto.includes(LINHA_DONO_FILA) && texto.includes(LINHA_DONO_PENDENCIAS)) {
        texto = texto.replace(
            LINHA_DONO_PENDENCIAS,
            LINHA_DONO_PENDENCIAS + '\n' + LINHA_DONO_FILA,
        );
    }
    return crlf ? texto.replace(/\n/g, '\r\n') : texto;
}

/** Mapa sem nenhum resíduo da fila (Docs e tabela de donos). */
function mapaSemFila(textoMapa) {
    const crlf = String(textoMapa).includes('\r\n');
    let texto = String(textoMapa).replace(/\r\n/g, '\n');
    texto = texto
        .split('\n')
        .filter((linha) => linha.trim() !== LINHA_DONO_FILA)
        .join('\n');
    texto = texto.replace(/`fila-git\.md`,\s*/g, '');
    texto = texto.replace(/,\s*`fila-git\.md`/g, '');
    return crlf ? texto.replace(/\n/g, '\r\n') : texto;
}

/* ---------- Plano e aplicação ---------- */

/**
 * O que a configuração pede do contexto, sem escrever nada:
 * `{ precisaFila, bloqueado, motivoBloqueio, mudancas: [texto...],
 *    arquivos: { agents, mapa, fila } }` — `mudancas` é a lista em
 * linguagem simples para o modal de aviso; `bloqueado` é true quando
 * voltar para Automático apagaria tarefa esperando na fila.
 * `textoAgentsBase` (opcional) é o AGENTS já com as edições do agente
 * aplicadas em memória, para a prévia do modal ser uma só.
 */
function planejarCoerencia(raizProjeto, configuracao, preconfiguracao, textoAgentsBase) {
    const raiz = path.resolve(String(raizProjeto ?? '').trim());
    const config = configuracaoProjeto.normalizarConfiguracao(configuracao, preconfiguracao);
    const precisaFila = preconfiguracoes.temOperacaoManual(config.granularidade);
    const contextoDir = path.join(raiz, 'contexto');
    const caminhoAgents = path.join(raiz, 'AGENTS.md');
    const caminhoMapa = path.join(contextoDir, 'mapa.md');
    const caminhoFila = filaGit.caminhoFila(contextoDir);
    const temContexto = fs.existsSync(contextoDir);
    const textoAgents = textoAgentsBase !== undefined && textoAgentsBase !== null
        ? String(textoAgentsBase)
        : lerSeExistir(caminhoAgents);
    const textoMapa = lerSeExistir(caminhoMapa);
    const fila = filaGit.lerFila(contextoDir);

    const mudancas = [];
    let bloqueado = false;
    let motivoBloqueio = '';

    if (!precisaFila && fila.existe && fila.tarefas.length > 0) {
        bloqueado = true;
        motivoBloqueio = 'A fila do git tem ' + fila.tarefas.length
            + (fila.tarefas.length === 1 ? ' tarefa esperando' : ' tarefas esperando')
            + ' (' + fila.tarefas.map((tarefa) => tarefa.id).join(', ') + '). '
            + 'No modo Automático o arquivo da fila é apagado, então a troca foi '
            + 'bloqueada para não perder trabalho pendente: execute ou exclua as '
            + 'tarefas na aba Git e tente de novo.';
    }

    const arquivos = { agents: null, mapa: null, fila: null };

    if (precisaFila) {
        if (!fila.existe) {
            if (temContexto) {
                mudancas.push('Criar `contexto/fila-git.md` com o cabeçalho de formato.');
                arquivos.fila = 'criar';
            } else {
                mudancas.push('A fila `contexto/fila-git.md` só é criada depois que o contexto for instalado.');
            }
        }
        if (textoMapa !== null && mapaComFila(textoMapa) !== textoMapa) {
            mudancas.push('Editar `contexto/mapa.md`: adicionar a fila nos Docs e na tabela de donos.');
            arquivos.mapa = 'editar';
        }
    } else {
        if (fila.existe && !bloqueado) {
            mudancas.push('Apagar `contexto/fila-git.md` (sem tarefas esperando).');
            arquivos.fila = 'apagar';
        }
        if (textoMapa !== null && mapaSemFila(textoMapa) !== textoMapa) {
            mudancas.push('Editar `contexto/mapa.md`: remover a fila dos Docs e da tabela de donos.');
            arquivos.mapa = 'editar';
        }
    }

    if (textoAgents !== null && textoAgents.trim() !== '') {
        const novoAgents = configuracaoProjeto.montarAgentsGerenciado(
            textoAgents, config, preconfiguracao,
        );
        if (novoAgents !== null && novoAgents !== textoAgents) {
            mudancas.push(precisaFila
                ? 'Editar `AGENTS.md`: seção de git e versionamento com a regra da fila (área de Comandos).'
                : 'Editar `AGENTS.md`: seção de git e versionamento sem regra de fila — vale o commit direto (área de Comandos).');
            arquivos.agents = 'editar';
        }
    } else if (textoAgents === null) {
        mudancas.push('Sem `AGENTS.md` ainda: a seção de git e versionamento só entra depois que o contexto for instalado.');
    }

    return {
        precisaFila,
        bloqueado,
        motivoBloqueio,
        mudancas,
        arquivos,
        tarefasEsperando: fila.tarefas.length,
    };
}

/**
 * Aplica a coerência: cria/apaga a fila, edita o mapa e reescreve a
 * seção gerenciada do AGENTS. Com tarefa esperando e modo Automático,
 * lança erro claro ANTES de escrever qualquer coisa. Devolve o plano
 * executado (a lista do que mudou de fato).
 */
function aplicarCoerencia(raizProjeto, configuracao, preconfiguracao) {
    const raiz = path.resolve(String(raizProjeto ?? '').trim());
    const plano = planejarCoerencia(raiz, configuracao, preconfiguracao);
    if (plano.bloqueado) {
        throw new Error(plano.motivoBloqueio);
    }
    const contextoDir = path.join(raiz, 'contexto');
    const caminhoMapa = path.join(contextoDir, 'mapa.md');

    if (plano.arquivos.fila === 'criar') {
        fs.mkdirSync(contextoDir, { recursive: true });
        escreverAtomico(filaGit.caminhoFila(contextoDir), filaGit.CABECALHO + '\n');
    } else if (plano.arquivos.fila === 'apagar') {
        fs.unlinkSync(filaGit.caminhoFila(contextoDir));
    }

    if (plano.arquivos.mapa === 'editar') {
        const textoMapa = lerSeExistir(caminhoMapa);
        if (textoMapa !== null) {
            const novoMapa = plano.precisaFila ? mapaComFila(textoMapa) : mapaSemFila(textoMapa);
            if (novoMapa !== textoMapa) {
                escreverAtomico(caminhoMapa, novoMapa);
            }
        }
    }

    const agents = configuracaoProjeto.reescreverAgents(raiz, configuracao, preconfiguracao);
    return { ...plano, agents };
}

module.exports = {
    LINHA_DONO_FILA,
    mapaComFila,
    mapaSemFila,
    planejarCoerencia,
    aplicarCoerencia,
};
