'use strict';

/**
 * Coerência da configuração com o contexto inteiro (1.8.2; trechos de
 * git sem seção separada na 1.8.3).
 *
 * Princípio (Dawison, 2026-12-11): cada modificação relevante adapta
 * não só o AGENTS, mas o contexto como um todo. O Gerenciador cria,
 * apaga e edita os arquivos de acordo com cada configuração:
 *
 * - Modo Automático: NÃO existe `contexto/fila-git.md`, NÃO existe
 *   linha da fila no `contexto/mapa.md` (nem nos Docs, nem na tabela
 *   de donos) e as Permissões/checkpoint do AGENTS dizem que o agente
 *   commita e dá push direto. Um modelo só, sem resíduo do outro.
 * - Modo Manual: o Gerenciador cria a `fila-git.md` (cabeçalho só com
 *   os tipos que o projeto permite), adiciona a linha dela no mapa
 *   (Docs + dono) e reescreve Permissões e checkpoint para o agente
 *   preparar tarefas na fila em vez de executar git.
 * - Sem seção separada: a configuração reescreve os dois lugares que
 *   já falam de git no AGENTS; a seção gerenciada antiga é removida.
 * - Voltar para Automático apaga a fila e a linha do mapa e restaura
 *   os textos automáticos. SEGURANÇA: com tarefa esperando na fila, a
 *   troca é BLOQUEADA com aviso claro — nunca apaga por cima de
 *   trabalho pendente.
 * - Estágio/tipo mudou com a fila existindo: o cabeçalho da fila é
 *   atualizado para os tipos permitidos, tarefas preservadas.
 *
 * Tudo passa pela prévia (`planejarCoerencia`) antes de aplicar: a
 * tela mostra no modal de aviso a lista completa do que será criado,
 * apagado e editado. Abrir o projeto nunca escreve nada — a coerência
 * só se aplica ao salvar/aplicar configuração, com o modal.
 *
 * Contrato do AGENTS (1.8.1) continua: sem AGENTS.md, nada é criado
 * para ele; os trechos de git só entram depois da instalação. O
 * Funcionamento do contexto nunca é tocado.
 */

const fs = require('node:fs');
const path = require('node:path');
const preconfiguracoes = require('./preconfiguracoes');
const configuracaoProjeto = require('./configuracao-projeto');
const filaGit = require('./fila-git');
const eol = require('./eol');

// Linhas do mapa do template v-o (mapa obediente): a fila aparece nos
// Docs como frase condicional ao modo manual e na tabela de donos
// logo depois da linha do log. A redação antiga (fila na lista de
// Docs e dono "preparadas pelo agente (fila)") continua reconhecida
// na remoção, para projeto vivo antigo não ficar com resíduo.
const LINHA_DONO_FILA = '| tarefas de git a executar (só no modo manual) | `fila-git.md` |';
const LINHA_DONO_FILA_ANTIGA = '| tarefas de git preparadas pelo agente (fila) | `fila-git.md` |';
const LINHA_DONO_LOG = '| quando mudou e por quê | `log.md` |';
const LINHA_DONO_PENDENCIAS = '| registro, ID, prioridade e status das pendências | `pendencias.md` (registro único) |';
const FRASE_FILA_DOCS = 'No modo manual,\n  também `fila-git.md`; no automático, ela não existe e não se procura.';
const REGEX_FRASE_FILA_DOCS = / No modo manual,\s*também `fila-git\.md`; no automático, ela não existe e não se procura\./;

function escreverAtomico(caminho, texto) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, eol.normalizarSeMarkdown(caminho, texto), { encoding: 'utf8' });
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
 * Mapa com a fila (modo manual), na redação do template v-o: a frase
 * condicional nos Docs e a linha de dono depois da linha do log.
 * Idempotente; sai sempre em CRLF. Sem os pontos de encaixe conhecidos,
 * devolve o texto como está (não inventa estrutura num mapa que o
 * usuário reescreveu). Mapa antigo, com a fila já na lista de Docs,
 * não ganha a frase nem duplica a linha de dono.
 */
function mapaComFila(textoMapa) {
    let texto = eol.normalizarParaLf(textoMapa);
    if (!REGEX_FRASE_FILA_DOCS.test(texto) && !texto.includes('`fila-git.md`, ')) {
        if (texto.includes('(histórico morto, não ler).')) {
            texto = texto.replace(
                '(histórico morto, não ler).',
                '(histórico morto, não ler). ' + FRASE_FILA_DOCS,
            );
        } else if (texto.includes('`pendencias.md`, ')) {
            // Lista de Docs antiga: "... `pendencias.md`, `telas/`, ..."
            texto = texto.replace('`pendencias.md`, ', '`pendencias.md`, `fila-git.md`, ');
        }
    }
    if (!texto.includes(LINHA_DONO_FILA) && !texto.includes(LINHA_DONO_FILA_ANTIGA)) {
        const ancora = texto.includes(LINHA_DONO_LOG)
            ? LINHA_DONO_LOG
            : (texto.includes(LINHA_DONO_PENDENCIAS) ? LINHA_DONO_PENDENCIAS : null);
        if (ancora) {
            texto = texto.replace(ancora, ancora + '\n' + LINHA_DONO_FILA);
        }
    }
    return eol.normalizarParaCrlf(texto);
}

/**
 * Mapa sem nenhum resíduo da fila (Docs e tabela de donos), na
 * redação nova e na antiga. Sobre o mapa do template, remove a frase
 * condicional e a linha de dono; `mapaComFila` sobre o resultado
 * restaura o mapa do template sem duplicar nada.
 */
function mapaSemFila(textoMapa) {
    let texto = eol.normalizarParaLf(textoMapa);
    texto = texto
        .split('\n')
        .filter((linha) => linha.trim() !== LINHA_DONO_FILA
            && linha.trim() !== LINHA_DONO_FILA_ANTIGA)
        .join('\n');
    texto = texto.replace(REGEX_FRASE_FILA_DOCS, '');
    texto = texto.replace(/`fila-git\.md`,\s*/g, '');
    texto = texto.replace(/,\s*`fila-git\.md`/g, '');
    return eol.normalizarParaCrlf(texto);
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
    const precisaFila = config.modoAgente === 'manual';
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
    const tipo = preconfiguracao || preconfiguracoes.lerPreconfiguracao(config.tipo);
    const tiposFila = filaGit.tiposPermitidos(
        config.estagio, tipo ? tipo.publicar : 'tag',
    );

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
        if (fila.existe) {
            const bruto = filaGit.lerTextoFila(contextoDir);
            if (filaGit.atualizarCabecalho(bruto.texto, tiposFila) !== bruto.texto) {
                mudancas.push('Editar `contexto/fila-git.md`: cabeçalho só com os tipos '
                    + 'que o projeto permite (' + tiposFila.join(', ') + '), tarefas preservadas.');
                arquivos.fila = 'editar-cabecalho';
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
            const tinhaSecaoAntiga = textoAgents.includes(configuracaoProjeto.MARCADOR_INICIO);
            mudancas.push('Editar `AGENTS.md`: Permissões e checklist de checkpoint '
                + (precisaFila
                    ? 'no modo Manual — o agente prepara tarefas na fila e não executa git'
                    : 'no modo Automático — o agente commita e dá push direto')
                + (tinhaSecaoAntiga ? '; a seção gerenciada antiga é removida' : '')
                + ', sem seção separada.');
            arquivos.agents = 'editar';
        }
    } else if (textoAgents === null) {
        mudancas.push('Sem `AGENTS.md` ainda: as Permissões e o checkpoint conforme o modo só entram depois que o contexto for instalado.');
    }

    return {
        precisaFila,
        bloqueado,
        motivoBloqueio,
        mudancas,
        arquivos,
        tarefasEsperando: fila.tarefas.length,
        tiposFila,
    };
}

/**
 * Aplica a coerência: cria/edita/apaga a fila, edita o mapa e reescreve
 * Permissões e checkpoint do AGENTS conforme o modo. Com tarefa esperando e modo Automático,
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
        escreverAtomico(
            filaGit.caminhoFila(contextoDir),
            filaGit.paraCrlf(filaGit.cabecalhoFila(plano.tiposFila) + '\n'),
        );
    } else if (plano.arquivos.fila === 'editar-cabecalho') {
        const bruto = filaGit.lerTextoFila(contextoDir);
        const novo = filaGit.atualizarCabecalho(bruto.texto, plano.tiposFila);
        escreverAtomico(
            filaGit.caminhoFila(contextoDir),
            filaGit.paraCrlf(novo),
        );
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
