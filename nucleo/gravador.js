'use strict';

/**
 * Gravador do Gerenciador de Contexto.
 *
 * Escreve SOMENTE `pendencias.md` e somente:
 *   - a célula Status de uma linha da seção `## Ativas`;
 *   - a linha `- Ativas: N` do resumo.
 *
 * O leitor (`nucleo/leitor.js`) continua puro e somente leitura.
 * A gravação é atômica (temporário + renomear) e recusa sobrescrever um
 * arquivo alterado fora do app.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const leitor = require('./leitor');
const eol = require('./eol');

const STATUS_VALIDOS = new Set(['pendente', 'parcial', 'analise', 'concluido', 'descartado']);
const STATUS_ATIVOS = new Set(['pendente', 'parcial', 'analise']);
const STATUS_FINAIS = new Set(['concluido', 'descartado']);
const LIMITE_TEXTO = 4096;
const LIMITE_LOG = 15;
const ROTACAO_LOG = 5;

function validarTexto(texto, nome) {
    const limpo = String(texto ?? '').trim();
    if (limpo === '') {
        throw new Error(nome + ' não pode ser vazio.');
    }
    if (limpo.length > LIMITE_TEXTO) {
        throw new Error(nome + ' excede o limite de ' + LIMITE_TEXTO + ' caracteres.');
    }
    return limpo;
}

function escaparPipe(valor) {
    return String(valor ?? '').replace(/\|/g, '\\|').replace(/\r+\n|\r|\n/g, ' ');
}

/** Data/hora em America/Fortaleza, formato `AAAA-MM-DD HH:MM`. */
function agoraFortaleza() {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Fortaleza',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date());
    const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
    return `${valor('year')}-${valor('month')}-${valor('day')} ${valor('hour')}:${valor('minute')}`;
}

/** Data de hoje em America/Fortaleza, formato `AAAA-MM-DD`. */
function hojeFortaleza() {
    return agoraFortaleza().slice(0, 10);
}

/**
 * Aceita a raiz do projeto (com subpasta `contexto/`) ou a própria pasta do contexto.
 * @returns {string} caminho absoluto da pasta do contexto
 */
function pastaContexto(contextoDir) {
    const resolvido = leitor.resolverPasta(contextoDir);
    if (resolvido) {
        return resolvido.contexto;
    }
    const limpo = String(contextoDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta do contexto não informada.');
    }
    return path.resolve(limpo);
}

/** Lê um arquivo de contexto guardando BOM, EOL e revisão para conferir depois. */
function lerTexto(caminho, nomeAmigavel) {
    let bruto;
    try {
        bruto = fs.readFileSync(caminho);
    } catch {
        throw new Error('Arquivo ' + nomeAmigavel + ' não encontrado.');
    }
    const info = fs.statSync(caminho);
    const revisaoAtual = {
        hash: hash(bruto),
        tamanho: bruto.length,
        modificadoEm: info.mtimeMs,
    };
    const temBom = bruto.length >= 3
        && bruto[0] === 0xEF && bruto[1] === 0xBB && bruto[2] === 0xBF;
    const texto = bruto.toString('utf8').replace(/^\uFEFF/, '');
    // Leitura: `\r\r\n` é um fim de linha só, nunca linha em branco.
    // Gravação: sempre CRLF (ver `juntar`/`escreverAtomico`).
    return {
        bruto, texto, eol: '\r\n', temBom, info, revisaoAtual,
        linhas: eol.dividirLinhas(texto),
    };
}

/** Confere a revisão esperada (hash) contra a leitura atual, quando fornecida. */
function conferirRevisao(revisaoEsperada, revisaoAtual, nomeAmigavel) {
    if (revisaoEsperada && typeof revisaoEsperada.hash === 'string'
        && revisaoEsperada.hash !== revisaoAtual.hash) {
        throw new Error('O ' + nomeAmigavel + ' mudou fora do Gerenciador. Recarregue antes de alterar.');
    }
}

/** Confere de novo e grava atomicamente, preservando BOM, EOL e modo. */
function gravarTexto(caminho, dados, novoTexto) {
    if (hash(fs.readFileSync(caminho)) !== dados.revisaoAtual.hash) {
        throw new Error('O arquivo mudou durante a alteração. Tente novamente.');
    }
    escreverAtomico(caminho, (dados.temBom ? '\uFEFF' : '') + novoTexto, dados.info.mode);
    return revisao(caminho);
}

/** Junta as linhas sempre em CRLF, sem acrescentar quebra final extra. */
function juntar(dados) {
    return dados.linhas.join('\r\n');
}

/** Índice da coluna cujo cabeçalho normalizado começa com um dos prefixos. */
function indiceColuna(cabecalho, prefixos) {
    return cabecalho.findIndex((nome) => prefixos.some((prefixo) => nome.startsWith(prefixo)));
}

/**
 * Analisa a tabela da primeira seção `##` cujo título normalizado começa com o prefixo.
 * @returns {{cabecalho: string[], tabela: Array<{indice: number, celulas: string[], segmentos: Array<{inicio: number, fim: number, texto: string}>}>}}
 */
function analisarTabelaSecao(linhas, prefixoSecao, nomeSecao) {
    let dentro = false;
    let cabecalho = null;
    const tabela = [];

    for (let i = 0; i < linhas.length; i++) {
        const linha = linhas[i];
        const titulo = linha.match(/^##\s+(.+)$/u);
        if (titulo) {
            if (dentro) {
                break;
            }
            if (leitor.normalizar(titulo[1]).startsWith(prefixoSecao)) {
                dentro = true;
            }
            continue;
        }
        if (!dentro) {
            continue;
        }
        if (cabecalho === null) {
            if (!linha.trimStart().startsWith('|')) {
                continue;
            }
            cabecalho = leitor.dividirLinha(linha).map(leitor.normalizar);
            continue;
        }
        if (!linha.trimStart().startsWith('|')) {
            break;
        }
        const segmentos = segmentosDaLinha(linha);
        if (segmentos === null) {
            break;
        }
        const celulas = leitor.dividirLinha(linha);
        if (/^:?-+:?$/.test(celulas[0] ?? '')) {
            continue; // linha separadora |---|---|
        }
        tabela.push({ indice: i, celulas, segmentos });
    }

    if (!dentro) {
        throw new Error('Seção "' + nomeSecao + '" não encontrada.');
    }
    if (cabecalho === null) {
        throw new Error('Tabela da seção "' + nomeSecao + '" não encontrada.');
    }
    return { cabecalho, tabela };
}

/** Monta uma linha de tabela a partir do cabeçalho e dos valores por prefixo de coluna. */
function montarLinhaTabela(cabecalho, valores) {
    const celulas = cabecalho.map((nome) => {
        for (const [prefixos, valor] of Object.entries(valores)) {
            if (prefixos.split(',').some((prefixo) => nome.startsWith(prefixo))) {
                return escaparPipe(valor);
            }
        }
        return '';
    });
    return '| ' + celulas.join(' | ') + ' |';
}

/** Troca só o conteúdo de uma célula, preservando o resto da linha. */
function trocarCelula(linhas, linhaTabela, indiceColunaAlvo, novoValor) {
    const segmento = linhaTabela.segmentos[indiceColunaAlvo];
    if (!segmento) {
        throw new Error('Não encontrei a célula da linha.');
    }
    const original = linhas[linhaTabela.indice];
    linhas[linhaTabela.indice] = original.slice(0, segmento.inicio)
        + String(novoValor)
        + original.slice(segmento.fim);
}

/** Recalcula quantas pendências ativas há na tabela e atualiza `- Ativas: N`. */
function atualizarResumoAtivas(linhas, tabela, idIndice, statusIndice) {
    let ativas = 0;
    for (const { celulas } of tabela) {
        const idLinha = String(celulas[idIndice] ?? '').toUpperCase();
        if (!/^P-\d+$/.test(idLinha)) {
            continue;
        }
        if (STATUS_ATIVOS.has(leitor.normalizar(celulas[statusIndice] ?? ''))) {
            ativas++;
        }
    }
    const resumo = /^(\s*-\s*Ativas:\s*)(\d+)/mi;
    let aviso = null;
    let atualizou = false;
    for (let i = 0; i < linhas.length; i++) {
        if (!resumo.test(linhas[i])) {
            continue;
        }
        linhas[i] = linhas[i].replace(resumo, '$1' + ativas);
        atualizou = true;
        break;
    }
    if (!atualizou) {
        aviso = 'A linha "- Ativas:" não foi encontrada; o resumo não foi atualizado.';
    }
    return { ativas, aviso };
}

/** Insere uma linha na tabela da seção (substituindo a linha vazia do template, se houver). */
function inserirLinhaTabela(dados, secao, linhaNova) {
    const { cabecalho, tabela } = analisarTabelaSecao(dados.linhas, secao.prefixo, secao.nome);
    const vazia = tabela.find(({ celulas }) => celulas.every((celula) => String(celula).trim() === ''));
    if (vazia) {
        dados.linhas[vazia.indice] = linhaNova;
        return { cabecalho, tabela };
    }
    if (tabela.length === 0) {
        throw new Error('Tabela da seção "' + secao.nome + '" não tem linhas.');
    }
    const ultima = tabela[tabela.length - 1];
    dados.linhas.splice(ultima.indice + 1, 0, linhaNova);
    return { cabecalho, tabela };
}

/** Próximo ID de pendência a partir de `ultimo_id` (P-### + 1). */
function proximoIdPendencia(texto) {
    const resumo = texto.match(/ultimo_id:\s*P-(\d+)/i);
    const numero = resumo ? Number.parseInt(resumo[1], 10) : 0;
    return 'P-' + String(numero + 1).padStart(3, '0');
}

/** Extrai as opções de revisão/confirmação do último argumento (objeto ou nada). */
function extrairOpcoes(opcoes) {
    const objeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    return {
        revisaoEsperada: objeto.revisaoEsperada ?? objeto.revisao ?? null,
        confirmacaoHumana: objeto.confirmacaoHumana === true,
    };
}

function normalizarStatus(valor) {
    const status = leitor.normalizar(valor);
    return STATUS_VALIDOS.has(status) ? status : null;
}

function hash(conteudo) {
    return crypto.createHash('sha256').update(conteudo).digest('hex');
}

/** Identidade do arquivo para detectar alteração externa entre ler e gravar. */
function revisao(caminho) {
    const conteudo = fs.readFileSync(caminho);
    const info = fs.statSync(caminho);
    return {
        hash: hash(conteudo),
        tamanho: conteudo.length,
        modificadoEm: info.mtimeMs,
    };
}

/**
 * Divide uma linha de tabela em células, guardando a posição do conteúdo de
 * cada uma. Assim é possível trocar só a célula Status sem desmontar a linha
 * (e sem estragar `\|` nas outras células).
 */
function segmentosDaLinha(linha) {
    const texto = String(linha);
    const comecaComPipe = /^\s*\|/.test(texto);
    const terminaComPipe = /\|\s*$/.test(texto);
    if (!comecaComPipe) {
        return null;
    }

    const brutos = [];
    let inicio = 0;
    let escapado = false;
    for (let i = 0; i < texto.length; i++) {
        const caractere = texto[i];
        if (escapado) {
            escapado = false;
            continue;
        }
        if (caractere === '\\') {
            escapado = true;
            continue;
        }
        if (caractere === '|') {
            brutos.push({ inicio, fim: i });
            inicio = i + 1;
        }
    }
    brutos.push({ inicio, fim: texto.length });

    if (comecaComPipe) {
        brutos.shift(); // trecho antes do primeiro pipe
    }
    if (terminaComPipe) {
        brutos.pop(); // trecho depois do último pipe
    }

    return brutos.map(({ inicio: primeiro, fim: ultimo }) => {
        let a = primeiro;
        let b = ultimo;
        while (a < b && /\s/.test(texto[a])) {
            a++;
        }
        while (b > a && /\s/.test(texto[b - 1])) {
            b--;
        }
        return { inicio: a, fim: b, texto: texto.slice(a, b) };
    });
}

function escreverAtomico(caminho, texto, modo) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, eol.normalizarSeMarkdown(caminho, texto), { encoding: 'utf8' });
        try {
            fs.chmodSync(temporario, modo);
        } catch {
            // No Windows o modo não é relevante; a falha aqui não impede gravar.
        }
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

/**
 * Grava o conteúdo inteiro de um arquivo `.md` de contexto, de forma
 * atômica e com detecção de alteração externa (mesmo padrão de `alterarStatus`):
 * se o arquivo existe, confere a revisão esperada e preserva o BOM; se não
 * existe, cria o arquivo. As quebras de linha saem sempre em CRLF, igual
 * ao resto do contexto aplicado, mesmo se o arquivo estava em LF. Usado
 * para aplicar um padrão da biblioteca ao `padroes-projeto.md` de um projeto.
 * @returns {{revisao: object}}
 */
function gravarArquivoContexto(caminho, novoTexto, revisaoEsperada) {
    const destino = path.resolve(String(caminho ?? ''));
    if (!destino.toLowerCase().endsWith('.md')) {
        throw new Error('O gravador só escreve arquivos .md de contexto.');
    }
    const textoLimpo = String(novoTexto ?? '');
    if (textoLimpo.trim() === '') {
        throw new Error('O conteúdo do arquivo não pode ser vazio.');
    }
    if (textoLimpo.length > 100000) {
        throw new Error('O conteúdo excede o limite de 100000 caracteres.');
    }
    const linhas = eol.dividirLinhas(textoLimpo);
    if (!fs.existsSync(destino)) {
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        escreverAtomico(destino, linhas.join('\r\n'), 0o644);
        return { revisao: revisao(destino) };
    }
    const dados = lerTexto(destino, path.basename(destino));
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, path.basename(destino));
    const revisaoNova = gravarTexto(destino, dados, linhas.join('\r\n'));
    return { revisao: revisaoNova };
}

/**
 * Altera o status de uma pendência da seção Ativas.
 * @param {string} caminho caminho absoluto de pendencias.md
 * @param {string} id ID no formato P-###
 * @param {string} novoStatus pendente | parcial | analise | concluido | descartado
 * @param {{hash?: string}|null} revisaoEsperada revisão devolvida pela última leitura
 */
/**
 * Troca o status de uma pendência (botões rápidos da tela).
 *
 * Troca de status ativo (pendente/parcial/analise) dentro de Ativas: só a
 * célula muda. Concluir/descartar: a linha sai da seção Ativas e vai para
 * a seção Concluídas/Descartadas — o leitor classifica por seção, então
 * deixar a linha em Ativas com a célula "concluido" fazia o item continuar
 * na lista de ativas (e nunca aparecer no histórico). Reabrir (status ativo
 * numa linha de Concluídas/Descartadas) faz o caminho inverso, com o mesmo
 * ID. Sem a seção de destino no arquivo, troca só a célula (arquivo mínimo).
 */
function alterarStatus(caminho, id, novoStatus, revisaoEsperada) {
    const destino = path.resolve(String(caminho ?? ''));
    if (path.basename(destino).toLowerCase() !== 'pendencias.md') {
        throw new Error('O gravador só altera o arquivo pendencias.md.');
    }

    const idLimpo = String(id ?? '').trim().toUpperCase();
    if (!/^P-\d+$/.test(idLimpo)) {
        throw new Error('ID inválido. Use o formato P-###.');
    }

    const statusNovo = normalizarStatus(novoStatus);
    if (statusNovo === null) {
        throw new Error('Status inválido. Use pendente, parcial, analise, concluido ou descartado.');
    }

    const arquivo = lerTexto(destino, 'pendencias.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'pendencias.md');
    const linhas = arquivo.linhas;

    // Procura a pendência nas três seções; o status é fixado pela seção em
    // Concluídas/Descartadas, então a linha precisa mudar de seção junto.
    const secoes = [
        { prefixo: 'ativas', nome: 'Ativas', final: null },
        { prefixo: 'concluidas', nome: 'Concluídas', final: 'concluido' },
        { prefixo: 'descartadas', nome: 'Descartadas', final: 'descartado' },
    ];
    let origem = null;
    let alvo = null;
    let cabecalhoOrigem = null;
    for (const secao of secoes) {
        let analisada;
        try {
            analisada = analisarTabelaSecao(linhas, secao.prefixo, secao.nome);
        } catch {
            continue; // seção ausente: não há o que procurar nela
        }
        const idIndice = indiceColuna(analisada.cabecalho, ['id']);
        const encontrada = analisada.tabela.find(
            ({ celulas }) => String(celulas[idIndice] ?? '').toUpperCase() === idLimpo,
        );
        if (encontrada) {
            origem = secao;
            alvo = encontrada;
            cabecalhoOrigem = analisada.cabecalho;
            break;
        }
    }
    if (!alvo) {
        throw new Error('Pendência não encontrada nas seções Ativas, Concluídas ou Descartadas.');
    }

    const valores = {};
    for (const [indice, nome] of [
        [indiceColuna(cabecalhoOrigem, ['id']), 'id'],
        [indiceColuna(cabecalhoOrigem, ['pri']), 'pri'],
        [indiceColuna(cabecalhoOrigem, ['titulo']), 'titulo'],
        [indiceColuna(cabecalhoOrigem, ['origem']), 'origem'],
        [indiceColuna(cabecalhoOrigem, ['motivo']), 'motivo'],
        [indiceColuna(cabecalhoOrigem, ['dono']), 'dono'],
    ]) {
        if (indice >= 0) {
            valores[nome] = alvo.celulas[indice] ?? '';
        }
    }

    // Status atual: fixado pela seção de origem; em Ativas, lê a célula.
    const statusAnterior = origem.final ?? leitor.normalizar(
        alvo.celulas[indiceColuna(cabecalhoOrigem, ['status'])] ?? '',
    );
    if (statusAnterior === statusNovo) {
        return {
            alterado: false,
            id: idLimpo,
            statusAnterior,
            statusNovo,
            ativas: null,
            aviso: null,
            movidoPara: null,
            revisao: arquivo.revisaoAtual,
        };
    }

    const destinoFinal = STATUS_FINAIS.has(statusNovo)
        ? (statusNovo === 'concluido'
            ? { prefixo: 'concluidas', nome: 'Concluídas' }
            : { prefixo: 'descartadas', nome: 'Descartadas' })
        : null;
    let movidoPara = null;
    let moveu = false;
    if (destinoFinal && origem.prefixo !== destinoFinal.prefixo) {
        // Concluir/descartar: sai de Ativas e vai para a seção final.
        let cabecalhoDestino = null;
        try {
            cabecalhoDestino = analisarTabelaSecao(linhas, destinoFinal.prefixo, destinoFinal.nome).cabecalho;
        } catch {
            cabecalhoDestino = null; // sem seção de destino: troca só a célula
        }
        if (cabecalhoDestino) {
            const linhaDestino = montarLinhaTabela(cabecalhoDestino, {
                'id': idLimpo,
                'pri': valores.pri ?? '',
                'titulo': valores.titulo ?? '',
                'origem': valores.origem ?? '',
                'motivo': valores.motivo ?? '',
                'evidencia': '',
                'validado': hojeFortaleza(),
                'data': hojeFortaleza(),
            });
            linhas.splice(alvo.indice, 1);
            inserirLinhaTabela(arquivo, destinoFinal, linhaDestino);
            movidoPara = destinoFinal.nome;
            moveu = true;
        }
    } else if (!destinoFinal && origem.final) {
        // Reabrir: sai da seção final e volta para Ativas, com o mesmo ID.
        const linhaDestino = montarLinhaTabela(
            analisarTabelaSecao(linhas, 'ativas', 'Ativas').cabecalho,
            {
                'id': idLimpo,
                'pri': valores.pri ?? '',
                'status': statusNovo,
                'origem': valores.origem ?? '',
                'titulo': valores.titulo ?? '',
                'dono': valores.dono ?? '',
                'motivo': valores.motivo ?? '',
                'atualizado': hojeFortaleza(),
            },
        );
        linhas.splice(alvo.indice, 1);
        inserirLinhaTabela(arquivo, { prefixo: 'ativas', nome: 'Ativas' }, linhaDestino);
        movidoPara = 'Ativas';
        moveu = true;
    }
    if (!moveu) {
        // Troca de status ativo dentro de Ativas, ou arquivo sem a seção de
        // destino: só a célula muda.
        trocarCelula(linhas, alvo, indiceColuna(cabecalhoOrigem, ['status']), statusNovo);
    }

    const tabelaFinal = analisarTabelaSecao(linhas, 'ativas', 'Ativas');
    const resumo = atualizarResumoAtivas(
        linhas,
        tabelaFinal.tabela,
        indiceColuna(tabelaFinal.cabecalho, ['id']),
        indiceColuna(tabelaFinal.cabecalho, ['status']),
    );
    const revisaoNova = gravarTexto(destino, arquivo, juntar(arquivo));
    const avisoLog = STATUS_FINAIS.has(statusNovo)
        ? registrarRastroUsuarioGerenciador(
            path.dirname(destino),
            'Pendência ' + idLimpo + ' '
                + (statusNovo === 'concluido' ? 'concluída' : 'descartada')
                + ' pelo usuário no Gerenciador.',
        )
        : null;
    return {
        alterado: true,
        id: idLimpo,
        statusAnterior,
        statusNovo,
        ativas: resumo.ativas,
        aviso: juntarAvisos(resumo.aviso, avisoLog),
        movidoPara,
        revisao: revisaoNova,
    };
}

/**
 * Rastro de ação do usuário no Gerenciador: uma linha no `log.md`
 * (mecanismo de `adicionarEntradaLog`), dizendo que foi o usuário, no
 * Gerenciador, quem fez — é a aprovação/conclusão dele, não
 * inconsistência. Chamar DEPOIS da ação principal: se o log falhar, a
 * ação fica de pé e o retorno é o aviso para a tela (nunca desfaz).
 * @returns {string|null} aviso de falha do log, ou null se registrou
 */
function registrarRastroUsuarioGerenciador(contextoDir, texto) {
    try {
        adicionarEntradaLog(contextoDir, texto);
        return null;
    } catch (erro) {
        return 'A ação foi feita, mas o registro no log falhou: ' + erro.message;
    }
}

/** Junta avisos (resumo, log) num texto só; null quando não há nenhum. */
function juntarAvisos(...avisos) {
    const lista = avisos.filter((aviso) => aviso);
    return lista.length ? lista.join(' ') : null;
}

/**
 * Insere uma entrada no topo do log (`- **<agora America/Fortaleza>** — <texto>`).
 * Ao chegar a 15 entradas, move as 5 mais antigas para `arquivo/log-AAAA-MM.md`.
 * @returns {{total: number, rotacionado: boolean}}
 */
function adicionarEntradaLog(contextoDir, texto, opcoes) {
    const textoLimpo = validarTexto(texto, 'Texto do log');
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'log.md');
    const dados = lerTexto(caminho, 'log.md');
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, 'log.md');

    const novaLinha = '- **' + agoraFortaleza() + '** — ' + escaparPipe(textoLimpo);
    const primeiroIndice = dados.linhas.findIndex(
        (linha) => /^\s*-\s*\*\*\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(linha),
    );
    if (primeiroIndice >= 0) {
        dados.linhas.splice(primeiroIndice, 0, novaLinha);
    } else {
        dados.linhas.push(novaLinha);
    }

    const indicesEntradas = dados.linhas
        .map((linha, indice) => ({ linha, indice }))
        .filter(({ linha }) => /^\s*-\s*\*\*\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(linha))
        .map(({ indice }) => indice);
    let rotacionado = false;
    if (indicesEntradas.length >= LIMITE_LOG) {
        const mover = indicesEntradas.slice(-ROTACAO_LOG);
        const porMes = new Map();
        for (const indice of mover) {
            const mes = dados.linhas[indice].match(/\*\*(\d{4}-\d{2})-\d{2}/)?.[1] ?? hojeFortaleza().slice(0, 7);
            (porMes.get(mes) ?? porMes.set(mes, []).get(mes)).push(dados.linhas[indice]);
        }
        for (const [mes, linhasArquivo] of porMes) {
            const pastaArquivo = path.join(path.dirname(caminho), 'arquivo');
            const caminhoArquivo = path.join(pastaArquivo, 'log-' + mes + '.md');
            fs.mkdirSync(pastaArquivo, { recursive: true });
            let conteudoArquivo = '';
            if (fs.existsSync(caminhoArquivo)) {
                conteudoArquivo = fs.readFileSync(caminhoArquivo, 'utf8');
                if (!conteudoArquivo.endsWith('\n')) {
                    conteudoArquivo += '\n';
                }
            } else {
                conteudoArquivo = '# Log arquivado — ' + mes + '\n\n';
            }
            escreverAtomico(
                caminhoArquivo,
                conteudoArquivo + linhasArquivo.join('\n') + '\n',
                0o644,
            );
        }
        for (const indice of [...mover].sort((a, b) => b - a)) {
            dados.linhas.splice(indice, 1);
        }
        rotacionado = true;
    }

    const revisaoNova = gravarTexto(caminho, dados, juntar(dados));
    const total = dados.linhas.filter((linha) => /^\s*-\s*\*\*\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(linha)).length;
    return { total, rotacionado, revisao: revisaoNova };
}

/**
 * Cria uma pendência na seção Ativas, com o próximo ID após `ultimo_id`.
 * @returns {string} o ID criado (P-###)
 */
function criarPendencia(contextoDir, dadosPendencia, opcoes) {
    const dados = dadosPendencia && typeof dadosPendencia === 'object' ? dadosPendencia : {};
    const titulo = validarTexto(dados.titulo, 'Título da pendência');
    const motivo = dados.motivo === undefined ? '' : validarTexto(dados.motivo, 'Motivo da pendência');
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'pendencias.md');
    const arquivo = lerTexto(caminho, 'pendencias.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'pendencias.md');

    const id = proximoIdPendencia(arquivo.texto);
    const pri = Number.parseInt(dados.pri, 10);
    const { cabecalho } = analisarTabelaSecao(arquivo.linhas, 'ativas', 'Ativas');
    const linhaNova = montarLinhaTabela(cabecalho, {
        'id': id,
        'pri': Number.isFinite(pri) && pri >= 0 ? String(pri) : '1',
        'status': 'pendente',
        'origem': dados.origem === undefined ? '' : String(dados.origem).trim(),
        'titulo': titulo,
        'dono': dados.dono === undefined ? '' : String(dados.dono).trim(),
        'motivo': motivo,
        'atualizado,validado,data': hojeFortaleza(),
    });
    inserirLinhaTabela(arquivo, { prefixo: 'ativas', nome: 'Ativas' }, linhaNova);

    let atualizouId = false;
    for (let i = 0; i < arquivo.linhas.length; i++) {
        if (/ultimo_id:\s*P-\d+/i.test(arquivo.linhas[i])) {
            arquivo.linhas[i] = arquivo.linhas[i].replace(/ultimo_id:\s*P-\d+/i, 'ultimo_id: ' + id);
            atualizouId = true;
            break;
        }
    }
    if (!atualizouId) {
        throw new Error('A linha "ultimo_id" não foi encontrada em pendencias.md.');
    }

    const tabela = analisarTabelaSecao(arquivo.linhas, 'ativas', 'Ativas');
    const resumo = atualizarResumoAtivas(
        arquivo.linhas,
        tabela.tabela,
        indiceColuna(tabela.cabecalho, ['id']),
        indiceColuna(tabela.cabecalho, ['status']),
    );
    gravarTexto(caminho, arquivo, juntar(arquivo));
    return { id, ativas: resumo.ativas, aviso: resumo.aviso };
}

/**
 * Edita as células dadas de uma pendência da seção Ativas.
 * Status `concluido`/`descartado` só com `confirmacaoHumana: true` explícito;
 * nesse caso a linha é MOVIDA para a seção correspondente (Concluídas/Descartadas).
 * @returns {{id: string, alterado: boolean, statusNovo: string|null, movidoPara: string|null, ativas: number, aviso: string|null, revisao: object}}
 */
function editarPendencia(contextoDir, id, alteracoes, opcoes) {
    const idLimpo = String(id ?? '').trim().toUpperCase();
    if (!/^P-\d+$/.test(idLimpo)) {
        throw new Error('ID inválido. Use o formato P-###.');
    }
    const mudancas = alteracoes && typeof alteracoes === 'object' ? alteracoes : {};
    const opcoesCompletas = {
        ...(opcoes && typeof opcoes === 'object' ? opcoes : {}),
        confirmacaoHumana: mudancas.confirmacaoHumana === true
            || (opcoes && typeof opcoes === 'object' && opcoes.confirmacaoHumana === true),
    };
    const { revisaoEsperada, confirmacaoHumana } = extrairOpcoes(opcoesCompletas);

    let statusNovo = null;
    if (mudancas.status !== undefined) {
        statusNovo = normalizarStatus(mudancas.status);
        if (statusNovo === null) {
            throw new Error('Status inválido. Use pendente, parcial, analise, concluido ou descartado.');
        }
        if (STATUS_FINAIS.has(statusNovo) && !confirmacaoHumana) {
            throw new Error('Marcar como ' + statusNovo + ' exige confirmação humana explícita.');
        }
    }
    const titulo = mudancas.titulo === undefined ? undefined : validarTexto(mudancas.titulo, 'Título da pendência');
    const motivo = mudancas.motivo === undefined ? undefined : validarTexto(mudancas.motivo, 'Motivo da pendência');
    let pri = null;
    if (mudancas.pri !== undefined) {
        pri = Number.parseInt(mudancas.pri, 10);
        if (!Number.isFinite(pri) || pri < 0) {
            throw new Error('Prioridade inválida. Use um número inteiro maior ou igual a zero.');
        }
    }

    const caminho = path.join(pastaContexto(contextoDir), 'pendencias.md');
    const arquivo = lerTexto(caminho, 'pendencias.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'pendencias.md');

    const ativas = analisarTabelaSecao(arquivo.linhas, 'ativas', 'Ativas');
    const idIndice = indiceColuna(ativas.cabecalho, ['id']);
    const statusIndice = indiceColuna(ativas.cabecalho, ['status']);
    const tituloIndice = indiceColuna(ativas.cabecalho, ['titulo']);
    const motivoIndice = indiceColuna(ativas.cabecalho, ['motivo']);
    const priIndice = indiceColuna(ativas.cabecalho, ['pri']);
    const alvo = ativas.tabela.find(
        ({ celulas }) => String(celulas[idIndice] ?? '').toUpperCase() === idLimpo,
    );
    if (!alvo) {
        throw new Error('Pendência não encontrada na seção Ativas. Itens de Concluídas/Descartadas têm status fixado pela seção.');
    }

    const valores = {};
    for (const [indice, nome] of [[idIndice, 'id'], [statusIndice, 'status'], [tituloIndice, 'titulo'],
        [motivoIndice, 'motivo'], [priIndice, 'pri']]) {
        if (indice >= 0) {
            valores[nome] = alvo.celulas[indice] ?? '';
        }
    }
    valores.origem = alvo.celulas[indiceColuna(ativas.cabecalho, ['origem'])] ?? '';
    valores.dono = alvo.celulas[indiceColuna(ativas.cabecalho, ['dono'])] ?? '';
    if (titulo !== undefined) {
        valores.titulo = titulo;
    }
    if (motivo !== undefined) {
        valores.motivo = motivo;
    }
    if (pri !== null) {
        valores.pri = String(pri);
    }
    if (statusNovo !== null) {
        valores.status = statusNovo;
    }

    let movidoPara = null;
    if (statusNovo !== null && STATUS_FINAIS.has(statusNovo)) {
        const destino = statusNovo === 'concluido'
            ? { prefixo: 'concluidas', nome: 'Concluídas' }
            : { prefixo: 'descartadas', nome: 'Descartadas' };
        const secaoDestino = analisarTabelaSecao(arquivo.linhas, destino.prefixo, destino.nome);
        const linhaDestino = montarLinhaTabela(secaoDestino.cabecalho, {
            'id': idLimpo,
            'pri': valores.pri,
            'titulo': valores.titulo,
            'origem': valores.origem,
            'motivo': valores.motivo,
            'evidencia': '',
            'validado': hojeFortaleza(),
            'data': hojeFortaleza(),
        });
        // Remove da seção Ativas antes de inserir no destino (índices mudam).
        arquivo.linhas.splice(alvo.indice, 1);
        inserirLinhaTabela(arquivo, destino, linhaDestino);
        movidoPara = destino.nome;
    } else {
        // Troca as células da direita para a esquerda: cada troca muda o
        // tamanho da linha, e os índices das células à esquerda continuam válidos.
        const trocas = [];
        if (titulo !== undefined && tituloIndice >= 0) {
            trocas.push({ indice: tituloIndice, valor: escaparPipe(titulo) });
        }
        if (motivo !== undefined && motivoIndice >= 0) {
            trocas.push({ indice: motivoIndice, valor: escaparPipe(motivo) });
        }
        if (pri !== null && priIndice >= 0) {
            trocas.push({ indice: priIndice, valor: String(pri) });
        }
        if (statusNovo !== null && statusIndice >= 0) {
            trocas.push({ indice: statusIndice, valor: statusNovo });
        }
        trocas
            .filter((troca) => troca.indice >= 0)
            .sort((a, b) => b.indice - a.indice)
            .forEach((troca) => trocarCelula(arquivo.linhas, alvo, troca.indice, troca.valor));
    }

    const tabelaFinal = analisarTabelaSecao(arquivo.linhas, 'ativas', 'Ativas');
    const resumo = atualizarResumoAtivas(
        arquivo.linhas,
        tabelaFinal.tabela,
        indiceColuna(tabelaFinal.cabecalho, ['id']),
        indiceColuna(tabelaFinal.cabecalho, ['status']),
    );
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    const avisoLog = statusNovo !== null && STATUS_FINAIS.has(statusNovo)
        ? registrarRastroUsuarioGerenciador(
            contextoDir,
            'Pendência ' + idLimpo + ' '
                + (statusNovo === 'concluido' ? 'concluída' : 'descartada')
                + ' pelo usuário no Gerenciador.',
        )
        : null;
    return {
        id: idLimpo,
        alterado: true,
        statusNovo,
        movidoPara,
        ativas: resumo.ativas,
        aviso: juntarAvisos(resumo.aviso, avisoLog),
        revisao: revisaoNova,
    };
}

/**
 * Anexa `- <texto>` ao bloco `## Anotações manuais` de `estado-atual.md`,
 * antes da linha de traços que fecha o bloco.
 */
function adicionarAnotacao(contextoDir, texto, opcoes) {
    const textoLimpo = validarTexto(texto, 'Anotação');
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'estado-atual.md');
    const arquivo = lerTexto(caminho, 'estado-atual.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'estado-atual.md');

    let dentro = false;
    let inseridoEm = -1;
    for (let i = 0; i < arquivo.linhas.length; i++) {
        const linha = arquivo.linhas[i];
        if (!dentro) {
            if (/^##\s+Anota[cç]/iu.test(linha)) {
                dentro = true;
            }
            continue;
        }
        if (/^-{3,}\s*$/.test(linha) || /^##\s/.test(linha)) {
            inseridoEm = i;
            break;
        }
    }
    if (!dentro) {
        throw new Error('Bloco "## Anotações manuais" não encontrado em estado-atual.md.');
    }
    if (inseridoEm < 0) {
        inseridoEm = arquivo.linhas.length;
    }
    arquivo.linhas.splice(inseridoEm, 0, '- ' + escaparPipe(textoLimpo));
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { adicionado: true, revisao: revisaoNova };
}

/**
 * Captura as anotações manuais sem ID: prefixa `P-###` na linha (sem alterar
 * texto/ordem) e cria a pendência correspondente em `pendencias.md`.
 * Anotação que sumiu: a pendência de origem `anotacao` vai para `analise` e
 * entra uma linha no log.
 * @returns {{criadas: string[], paraAnalise: string[]}}
 */
function capturarAnotacoes(contextoDir, opcoes) {
    const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const contexto = pastaContexto(contextoDir);
    const caminhoEstado = path.join(contexto, 'estado-atual.md');
    const caminhoPendencias = path.join(contexto, 'pendencias.md');
    const estado = lerTexto(caminhoEstado, 'estado-atual.md');
    conferirRevisao(opcoesObjeto.revisaoEstado ?? null, estado.revisaoAtual, 'estado-atual.md');
    const pendencias = lerTexto(caminhoPendencias, 'pendencias.md');
    conferirRevisao(opcoesObjeto.revisaoPendencias ?? null, pendencias.revisaoAtual, 'pendencias.md');

    const estadoLido = leitor.lerEstado(caminhoEstado);
    const pendenciasLidas = leitor.lerPendencias(caminhoPendencias);
    const idsNoEstado = new Set(
        estadoLido.anotacoes.filter((anotacao) => anotacao.id).map((anotacao) => anotacao.id),
    );
    const semId = estadoLido.anotacoes.filter((anotacao) => !anotacao.id && anotacao.texto.trim() !== '');

    const criadas = [];
    let proximoNumero = Number.parseInt((pendenciasLidas.ultimoId ?? 'P-000').slice(2), 10) || 0;
    if (semId.length > 0) {
        // Prefixa o ID nas linhas do bloco, na ordem em que aparecem.
        let dentro = false;
        let pendente = [...semId];
        for (let i = 0; i < estado.linhas.length && pendente.length > 0; i++) {
            const linha = estado.linhas[i];
            if (!dentro) {
                if (/^##\s+Anota[cç]/iu.test(linha)) {
                    dentro = true;
                }
                continue;
            }
            if (/^-{3,}\s*$/.test(linha) || /^##\s/.test(linha)) {
                break;
            }
            const bullet = linha.match(/^(\s*[-*]\s+)(.+)$/u);
            if (!bullet || /^P-\d+\b/u.test(bullet[2])) {
                continue;
            }
            const alvo = pendente.find((anotacao) => anotacao.linhas[0] === bullet[2].trim());
            if (!alvo) {
                continue;
            }
            proximoNumero += 1;
            const id = 'P-' + String(proximoNumero).padStart(3, '0');
            estado.linhas[i] = bullet[1] + id + ' ' + bullet[2];
            criadas.push(id);
            pendente = pendente.filter((anotacao) => anotacao !== alvo);
        }
        if (pendente.length > 0) {
            throw new Error('Não encontrei no estado-atual.md todas as anotações sem ID.');
        }
    }

    // Pendências de origem `anotacao` cuja anotação sumiu vão para `analise`.
    const paraAnalise = [];
    const ativas = analisarTabelaSecao(pendencias.linhas, 'ativas', 'Ativas');
    const idIndice = indiceColuna(ativas.cabecalho, ['id']);
    const statusIndice = indiceColuna(ativas.cabecalho, ['status']);
    const origemIndice = indiceColuna(ativas.cabecalho, ['origem']);
    for (const linhaTabela of ativas.tabela) {
        const idLinha = String(linhaTabela.celulas[idIndice] ?? '').toUpperCase();
        if (!/^P-\d+$/.test(idLinha)) {
            continue;
        }
        if (leitor.normalizar(linhaTabela.celulas[origemIndice] ?? '') !== 'anotacao') {
            continue;
        }
        if (idsNoEstado.has(idLinha)) {
            continue;
        }
        if (leitor.normalizar(linhaTabela.celulas[statusIndice] ?? '') === 'analise') {
            continue;
        }
        trocarCelula(pendencias.linhas, linhaTabela, statusIndice, 'analise');
        paraAnalise.push(idLinha);
    }

    if (criadas.length > 0) {
        const tabela = analisarTabelaSecao(pendencias.linhas, 'ativas', 'Ativas');
        for (let indice = 0; indice < criadas.length; indice++) {
            const anotacao = semId[indice];
            const linhaNova = montarLinhaTabela(tabela.cabecalho, {
                'id': criadas[indice],
                'pri': '1',
                'status': 'pendente',
                'origem': 'estado-atual.md § Anotações manuais',
                'titulo': anotacao.texto,
                'dono': '',
                'motivo': anotacao.texto,
                'atualizado,validado,data': hojeFortaleza(),
            });
            inserirLinhaTabela(pendencias, { prefixo: 'ativas', nome: 'Ativas' }, linhaNova);
        }
        let atualizouId = false;
        for (let i = 0; i < pendencias.linhas.length; i++) {
            if (/ultimo_id:\s*P-\d+/i.test(pendencias.linhas[i])) {
                pendencias.linhas[i] = pendencias.linhas[i].replace(
                    /ultimo_id:\s*P-\d+/i,
                    'ultimo_id: ' + criadas[criadas.length - 1],
                );
                atualizouId = true;
                break;
            }
        }
        if (!atualizouId) {
            throw new Error('A linha "ultimo_id" não foi encontrada em pendencias.md.');
        }
    }

    const houveMudancaPendencias = criadas.length > 0 || paraAnalise.length > 0;
    if (criadas.length > 0) {
        gravarTexto(caminhoEstado, estado, juntar(estado));
    }
    if (houveMudancaPendencias) {
        const tabelaFinal = analisarTabelaSecao(pendencias.linhas, 'ativas', 'Ativas');
        atualizarResumoAtivas(
            pendencias.linhas,
            tabelaFinal.tabela,
            indiceColuna(tabelaFinal.cabecalho, ['id']),
            indiceColuna(tabelaFinal.cabecalho, ['status']),
        );
        gravarTexto(caminhoPendencias, pendencias, juntar(pendencias));
    }
    const aviso = paraAnalise.length > 0
        ? registrarRastroUsuarioGerenciador(
            contexto,
            'Anotação(ões) ' + paraAnalise.join(', ')
                + ' sumiu(ram) de estado-atual.md; pendência(s) movida(s) para analise'
                + ' pelo usuário no Gerenciador.',
        )
        : null;
    return { criadas, paraAnalise, aviso };
}

/** Localiza o fim de uma seção `##` (índice da próxima `##` ou do fim do arquivo). */
function fimDaSecao(linhas, tituloNormalizado) {
    let dentro = false;
    for (let i = 0; i < linhas.length; i++) {
        const titulo = linhas[i].match(/^##\s+(.+)$/u);
        if (titulo) {
            if (dentro) {
                return i;
            }
            if (leitor.normalizar(titulo[1]) === tituloNormalizado
                || leitor.normalizar(titulo[1]).startsWith(tituloNormalizado)) {
                dentro = true;
            }
        }
    }
    return dentro ? linhas.length : -1;
}

/**
 * Anexa `- D<prox>: <texto>` na seção dada de `decisoes.md`.
 * Com `proposta: true`, vai para `## Propostas não aprovadas` como
 * `- P-<id> (proposta, NÃO aprovada, não implementar): <texto>`.
 * @returns {{id: string, secao: string, revisao: object}}
 */
function adicionarDecisao(contextoDir, texto, secao, opcoes) {
    const textoLimpo = validarTexto(texto, 'Texto da decisão');
    const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const { revisaoEsperada } = extrairOpcoes(opcoesObjeto);
    const caminho = path.join(pastaContexto(contextoDir), 'decisoes.md');
    const arquivo = lerTexto(caminho, 'decisoes.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'decisoes.md');

    let secaoAlvo;
    let linhaNova;
    let id;
    if (opcoesObjeto.proposta === true) {
        secaoAlvo = 'Propostas não aprovadas';
        const existentes = leitor.lerDecisoes(caminho).filter((decisao) => decisao.proposta);
        const propostaId = opcoesObjeto.propostaId
            ? String(opcoesObjeto.propostaId).trim().toUpperCase().replace(/^P-/, '')
            : 'PROP' + (existentes.length + 1);
        if (!/^[A-Z0-9-]+$/.test(propostaId)) {
            throw new Error('ID da proposta inválido. Use letras, números e hífen.');
        }
        id = 'P-' + propostaId;
        linhaNova = '- ' + id + ' (proposta, NÃO aprovada, não implementar): ' + escaparPipe(textoLimpo);
    } else {
        const secaoLimpa = validarTexto(secao, 'Seção da decisão');
        secaoAlvo = secaoLimpa;
        let maior = 0;
        for (const numero of arquivo.texto.matchAll(/^- D(\d+):/gm)) {
            maior = Math.max(maior, Number.parseInt(numero[1], 10));
        }
        id = 'D' + (maior + 1);
        linhaNova = '- ' + id + ': ' + escaparPipe(textoLimpo);
    }

    const fim = fimDaSecao(arquivo.linhas, leitor.normalizar(secaoAlvo));
    if (fim < 0) {
        throw new Error('Seção "' + secaoAlvo + '" não encontrada em decisoes.md.');
    }
    let inserirEm = fim;
    while (inserirEm > 0 && arquivo.linhas[inserirEm - 1].trim() === '') {
        inserirEm--;
    }
    arquivo.linhas.splice(inserirEm, 0, linhaNova);
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { id, secao: secaoAlvo, revisao: revisaoNova };
}

/**
 * Localiza uma decisão em `decisoes.md` pelo ID (`D<n>` ou `P-<id>`).
 * Devolve `{ inicio, fim, secao, proposta, propostaId }` (índices de linha
 * da entrada inteira: bullet + continuações) ou `null` quando não acha.
 */
function localizarDecisao(linhas, id) {
    const alvo = String(id ?? '').trim().toUpperCase();
    let secao = null;
    for (let i = 0; i < linhas.length; i++) {
        const titulo = linhas[i].match(/^##\s+(.+)$/u);
        if (titulo) {
            secao = titulo[1].trim();
            continue;
        }
        const bullet = linhas[i].match(/^(\s*[-*]\s+)(.+)$/u);
        if (!bullet || bullet[2].trim() === '') {
            continue;
        }
        const texto = bullet[2].trim();
        const proposta = texto.match(/^P-([A-Za-z0-9]+)\s*\(proposta[^)]*\)\s*:?\s*([\s\S]*)$/iu);
        const decisao = texto.match(/^D(\d+):\s*([\s\S]*)$/u);
        let achado = null;
        if (proposta && ('P-' + proposta[1].toUpperCase()) === alvo) {
            achado = { proposta: true, propostaId: 'P-' + proposta[1].toUpperCase() };
        } else if (decisao && ('D' + decisao[1]) === alvo) {
            achado = { proposta: false, propostaId: null };
        }
        if (!achado) {
            continue;
        }
        // Fim da entrada: continuações até linha em branco, novo bullet ou `##`.
        let fim = i + 1;
        while (fim < linhas.length && linhas[fim].trim() !== ''
            && !/^\s*[-*]\s+\S/u.test(linhas[fim]) && !/^##\s+/u.test(linhas[fim])) {
            fim++;
        }
        return { inicio: i, fim, secao, ...achado };
    }
    return null;
}

/**
 * Edita o texto de uma decisão (`D<n>` ou proposta `P-<id>`) em
 * `decisoes.md`, preservando o ID e o marcador de proposta. O texto pode
 * ter várias linhas: a primeira vira o bullet, as demais, continuações
 * indentadas (mesmo formato que `editarSecao` grava).
 * @returns {{id: string, secao: string, revisao: object}}
 */
function editarDecisao(contextoDir, id, texto, opcoes) {
    const idLimpo = String(id ?? '').trim().toUpperCase();
    if (idLimpo === '') {
        throw new Error('Informe o ID da decisão.');
    }
    const textoLimpo = validarTexto(texto, 'Texto da decisão');
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'decisoes.md');
    const arquivo = lerTexto(caminho, 'decisoes.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'decisoes.md');

    const localizada = localizarDecisao(arquivo.linhas, idLimpo);
    if (!localizada) {
        throw new Error('Decisão "' + idLimpo + '" não encontrada em decisoes.md.');
    }
    const linhasTexto = linhasEntradaSecao(textoLimpo);
    if (!linhasTexto.length) {
        throw new Error('Informe o texto da decisão.');
    }
    const primeira = localizada.proposta
        ? '- ' + localizada.propostaId + ' (proposta, NÃO aprovada, não implementar): ' + escaparPipe(linhasTexto[0])
        : '- ' + idLimpo + ': ' + escaparPipe(linhasTexto[0]);
    const novas = [primeira];
    linhasTexto.slice(1).forEach((continuacao) => novas.push('  ' + escaparPipe(continuacao)));
    arquivo.linhas.splice(localizada.inicio, localizada.fim - localizada.inicio, ...novas);
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { id: idLimpo, secao: localizada.secao, revisao: revisaoNova };
}

/**
 * Exclui uma decisão (`D<n>` ou proposta `P-<id>`) de `decisoes.md`,
 * removendo a entrada inteira (bullet + continuações). Não apaga seções.
 * @returns {{id: string, revisao: object}}
 */
function excluirDecisao(contextoDir, id, opcoes) {
    const idLimpo = String(id ?? '').trim().toUpperCase();
    if (idLimpo === '') {
        throw new Error('Informe o ID da decisão.');
    }
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'decisoes.md');
    const arquivo = lerTexto(caminho, 'decisoes.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'decisoes.md');

    const localizada = localizarDecisao(arquivo.linhas, idLimpo);
    if (!localizada) {
        throw new Error('Decisão "' + idLimpo + '" não encontrada em decisoes.md.');
    }
    arquivo.linhas.splice(localizada.inicio, localizada.fim - localizada.inicio);
    // Sem a entrada, uma linha em branco órfã entre o título e a próxima
    // entrada some junto, para não deixar duas em branco seguidas.
    if (arquivo.linhas[localizada.inicio] !== undefined
        && arquivo.linhas[localizada.inicio].trim() === ''
        && (localizada.inicio === 0 || arquivo.linhas[localizada.inicio - 1].trim() === ''
            || /^##\s+/u.test(arquivo.linhas[localizada.inicio - 1]))) {
        arquivo.linhas.splice(localizada.inicio, 1);
    }
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { id: idLimpo, revisao: revisaoNova };
}

/** Anexa um bullet na seção dada de `armadilhas.md`. */
function adicionarArmadilha(contextoDir, texto, secao, opcoes) {
    const textoLimpo = validarTexto(texto, 'Texto da armadilha');
    const secaoLimpa = validarTexto(secao, 'Seção da armadilha');
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'armadilhas.md');
    const arquivo = lerTexto(caminho, 'armadilhas.md');
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'armadilhas.md');

    const fim = fimDaSecao(arquivo.linhas, leitor.normalizar(secaoLimpa));
    if (fim < 0) {
        throw new Error('Seção "' + secaoLimpa + '" não encontrada em armadilhas.md.');
    }
    let inserirEm = fim;
    while (inserirEm > 0 && arquivo.linhas[inserirEm - 1].trim() === '') {
        inserirEm--;
    }
    arquivo.linhas.splice(inserirEm, 0, '- ' + escaparPipe(textoLimpo));
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { secao: secaoLimpa, revisao: revisaoNova };
}

/**
 * Troca só o campo `status:` no frontmatter yaml da tela.
 * @returns {{arquivo: string, status: string, revisao: object}}
 */
function editarStatusTela(contextoDir, arquivoTela, status, opcoes) {
    const statusLimpo = validarTexto(status, 'Status da tela');
    const nomeArquivo = String(arquivoTela ?? '').trim();
    if (nomeArquivo !== path.basename(nomeArquivo) || !nomeArquivo.endsWith('.md')) {
        throw new Error('Nome de tela inválido. Use apenas o nome do arquivo .md dentro de telas/.');
    }
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'telas', nomeArquivo);
    const arquivo = lerTexto(caminho, 'telas/' + nomeArquivo);
    conferirRevisao(revisaoEsperada, arquivo.revisaoAtual, 'telas/' + nomeArquivo);

    const fimFrontmatter = arquivo.linhas.findIndex(
        (linha, indice) => indice > 0 && /^---\s*$/.test(linha),
    );
    if (!/^---\s*$/.test(arquivo.linhas[0] ?? '') || fimFrontmatter < 0) {
        throw new Error('Frontmatter yaml não encontrado no topo de ' + nomeArquivo + '.');
    }
    let alterado = false;
    for (let i = 1; i < fimFrontmatter; i++) {
        const campoStatus = arquivo.linhas[i].match(/^status:\s*(.*)$/);
        if (campoStatus) {
            arquivo.linhas[i] = 'status: ' + escaparPipe(statusLimpo);
            alterado = true;
            break;
        }
    }
    if (!alterado) {
        throw new Error('Campo "status:" não encontrado no frontmatter de ' + nomeArquivo + '.');
    }
    const revisaoNova = gravarTexto(caminho, arquivo, juntar(arquivo));
    return { arquivo: nomeArquivo, status: statusLimpo, revisao: revisaoNova };
}

/** Localiza uma seção `##` (início e fim) pelo título normalizado. */
function localizarSecao(linhas, tituloNormalizado) {
    let dentro = false;
    let inicio = -1;
    for (let i = 0; i < linhas.length; i++) {
        const titulo = linhas[i].match(/^##\s+(.+)$/u);
        if (titulo) {
            if (dentro) {
                return { inicio, fim: i };
            }
            if (leitor.normalizar(titulo[1]) === tituloNormalizado
                || leitor.normalizar(titulo[1]).startsWith(tituloNormalizado)) {
                dentro = true;
                inicio = i;
            }
        }
    }
    return dentro ? { inicio, fim: linhas.length } : null;
}

/** Quebra o texto de uma entrada em linhas limpas (sem vazias). */
function linhasEntradaSecao(texto) {
    return eol.normalizarParaLf(texto)
        .split('\n')
        .map((linha) => linha.trim())
        .filter((linha) => linha !== '');
}

/**
 * Reescreve uma seção inteira de `decisoes.md` ou `armadilhas.md`: a seção
 * é a unidade de edição — título e entradas são gravados de uma vez, com as
 * linhas agrupadas dentro de cada entrada. `entradas` é um array de textos
 * (cada um pode ter várias linhas, separadas por `\n`); entradas vazias são
 * ignoradas. `tituloNovo`, quando dado e diferente, renomeia a linha `##`
 * da seção. Gravação atômica com detecção de alteração externa.
 * @returns {{arquivo: string, secao: string, entradas: number, revisao: object}}
 */
function editarSecao(contextoDir, arquivo, secao, alteracoes, opcoes) {
    const nomeArquivo = String(arquivo ?? '').trim();
    if (nomeArquivo.toLowerCase() !== 'decisoes.md' && nomeArquivo.toLowerCase() !== 'armadilhas.md') {
        throw new Error('O gravador só edita seções de decisoes.md e armadilhas.md.');
    }
    const secaoLimpa = validarTexto(secao, 'Seção');
    const mudancas = alteracoes && typeof alteracoes === 'object' ? alteracoes : {};
    const tituloNovo = mudancas.tituloNovo === undefined || mudancas.tituloNovo === null
        ? undefined
        : validarTexto(mudancas.tituloNovo, 'Título da seção');
    if (!Array.isArray(mudancas.entradas)) {
        throw new Error('Informe as entradas da seção.');
    }
    const entradas = mudancas.entradas
        .map((entrada) => linhasEntradaSecao(entrada))
        .filter((linhasEntrada) => linhasEntrada.length > 0);
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), nomeArquivo);
    const dados = lerTexto(caminho, nomeArquivo);
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, nomeArquivo);

    const localizada = localizarSecao(dados.linhas, leitor.normalizar(secaoLimpa));
    if (!localizada) {
        throw new Error('Seção "' + secaoLimpa + '" não encontrada em ' + nomeArquivo + '.');
    }
    const tituloAtual = dados.linhas[localizada.inicio].replace(/^##\s+/, '').trim();
    const tituloFinal = tituloNovo ?? tituloAtual;
    const novas = ['## ' + tituloFinal, ''];
    entradas.forEach((entrada, i) => {
        if (i > 0) {
            novas.push('');
        }
        novas.push('- ' + entrada[0]);
        entrada.slice(1).forEach((continuacao) => novas.push('  ' + continuacao));
    });
    if (localizada.fim < dados.linhas.length) {
        novas.push('');
    }
    dados.linhas.splice(localizada.inicio, localizada.fim - localizada.inicio, ...novas);
    const revisaoNova = gravarTexto(caminho, dados, juntar(dados));
    return { arquivo: nomeArquivo, secao: tituloFinal, entradas: entradas.length, revisao: revisaoNova };
}

// ---------------------------------------------------------------- dia de trabalho

const CAMPOS_SESSAO = ['ultima_atualizacao', 'dia_de_trabalho', 'jornada_iniciada_em', 'status_dia'];

/** Localiza o bloco ```yaml do topo de estado-atual.md (início e fim). */
function localizarBlocoYaml(linhas) {
    let inicio = -1;
    for (let i = 0; i < linhas.length; i++) {
        if (/^```yaml\s*$/.test(linhas[i])) {
            inicio = i;
            break;
        }
    }
    if (inicio < 0) {
        return null;
    }
    for (let i = inicio + 1; i < linhas.length; i++) {
        if (/^```\s*$/.test(linhas[i])) {
            return { inicio, fim: i };
        }
    }
    return null;
}

/** Lê os valores `chave: valor` do bloco yaml (comentários `#` ignorados). */
function lerYamlDoBloco(linhas, bloco) {
    const valores = {};
    for (let i = bloco.inicio + 1; i < bloco.fim; i++) {
        const linha = linhas[i].replace(/#.*$/, '').trim();
        if (linha === '' || !linha.includes(':')) {
            continue;
        }
        const separador = linha.indexOf(':');
        const chave = linha.slice(0, separador).trim();
        const valor = linha.slice(separador + 1).trim();
        valores[chave] = valor === '' || valor.toLowerCase() === 'null' ? null : valor;
    }
    return valores;
}

/**
 * Troca só o valor de uma chave dentro do bloco yaml, preservando o resto
 * da linha (espaços e comentário `#`). Devolve `false` quando a chave não
 * existe no bloco.
 */
function trocarValorYaml(linhas, bloco, chave, valorNovo) {
    const texto = valorNovo === null || valorNovo === undefined ? 'null' : String(valorNovo);
    const regex = new RegExp('^(\\s*' + chave + ':\\s*)([^#]*?)(\\s*)(#.*)?$');
    for (let i = bloco.inicio + 1; i < bloco.fim; i++) {
        const partes = linhas[i].match(regex);
        if (partes) {
            linhas[i] = partes[1] + texto + (partes[3] || '') + (partes[4] || '');
            return true;
        }
    }
    return false;
}

/** Normaliza `AAAA-MM-DD HH:MM` para `AAAA-MM-DD HH:MM:SS` (só para comparar). */
function normalizarDataHora(valor) {
    const texto = String(valor ?? '').trim();
    return texto.length === 16 ? texto + ':00' : texto;
}

function validarCampoSessao(chave, valor, yamlAtual) {
    if (valor === null || valor === undefined) {
        return null;
    }
    const texto = String(valor).trim();
    if (texto === '' || texto.toLowerCase() === 'null') {
        return null;
    }
    if (chave === 'dia_de_trabalho') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || Number.isNaN(Date.parse(texto + 'T00:00:00'))) {
            throw new Error('Dia de trabalho inválido. Use o formato AAAA-MM-DD.');
        }
        if (texto > hojeFortaleza()) {
            throw new Error('Dia de trabalho não pode ser uma data futura.');
        }
        return texto;
    }
    if (chave === 'status_dia') {
        const status = leitor.normalizar(texto);
        if (status !== 'aberto' && status !== 'fechado') {
            throw new Error('Status do dia inválido. Use aberto ou fechado.');
        }
        return status;
    }
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(texto)
        || Number.isNaN(Date.parse(texto.replace(' ', 'T')))) {
        throw new Error('Data e hora inválidas para "' + chave + '". Use o formato AAAA-MM-DD HH:MM.');
    }
    if (chave === 'ultima_atualizacao' && yamlAtual && yamlAtual.ultima_atualizacao) {
        if (normalizarDataHora(texto) < normalizarDataHora(yamlAtual.ultima_atualizacao)) {
            throw new Error('ultima_atualizacao não pode ser anterior à atual ('
                + yamlAtual.ultima_atualizacao + ').');
        }
    }
    return texto;
}

/**
 * Abre o dia de trabalho ("começando mais um dia", protocolo do `AGENTS.md`
 * do contexto): `dia_de_trabalho` = hoje, `jornada_iniciada_em` = agora,
 * `status_dia` = aberto. `ultima_atualizacao` NÃO é tocada.
 * - dia `null` → abre; hoje + aberto → não faz nada; hoje + fechado →
 *   reabre só com `confirmacaoHumana`; antes de hoje + fechado → abre;
 *   antes de hoje + aberto → só com `confirmacaoHumana` (o dia anterior
 *   ficou aberto); dia no futuro → erro.
 * @returns {{aberto: boolean, motivo: string|null, dia: string, revisao: object}}
 */
function abrirDia(contextoDir, opcoes) {
    const { revisaoEsperada, confirmacaoHumana } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'estado-atual.md');
    const dados = lerTexto(caminho, 'estado-atual.md');
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, 'estado-atual.md');
    const bloco = localizarBlocoYaml(dados.linhas);
    if (!bloco) {
        throw new Error('Bloco ```yaml não encontrado em estado-atual.md.');
    }
    const yaml = lerYamlDoBloco(dados.linhas, bloco);
    const hoje = hojeFortaleza();
    const agora = agoraFortaleza();
    const dia = yaml.dia_de_trabalho ?? null;
    const status = yaml.status_dia ? leitor.normalizar(yaml.status_dia) : null;
    if (dia !== null && dia > hoje) {
        throw new Error('dia_de_trabalho está no futuro (' + dia + '). Corrija a data antes de abrir o dia.');
    }
    if (dia === hoje && status === 'aberto') {
        return { aberto: false, motivo: 'O dia de hoje já está aberto.', dia, revisao: dados.revisaoAtual };
    }
    if (dia === hoje && status === 'fechado' && !confirmacaoHumana) {
        throw new Error('O dia de hoje já foi fechado. Confirme para reabrir o dia.');
    }
    if (dia !== null && dia < hoje && status === 'aberto' && !confirmacaoHumana) {
        throw new Error('O dia ' + dia + ' ficou aberto. Confirme para abrir um novo dia.');
    }
    trocarValorYaml(dados.linhas, bloco, 'dia_de_trabalho', hoje);
    trocarValorYaml(dados.linhas, bloco, 'jornada_iniciada_em', agora);
    trocarValorYaml(dados.linhas, bloco, 'status_dia', 'aberto');
    const revisaoNova = gravarTexto(caminho, dados, juntar(dados));
    return { aberto: true, motivo: null, dia: hoje, revisao: revisaoNova };
}

/**
 * Encerra o dia de trabalho ("Encerrar o dia", único que fecha): exige dia
 * aberto e `confirmacaoHumana: true`; grava `status_dia: fechado` +
 * `ultima_atualizacao` = agora e registra uma entrada no `log.md`.
 * @returns {{fechado: boolean, motivo: string|null, dia: string, revisao: object, aviso: string|null}}
 */
function encerrarDia(contextoDir, opcoes) {
    const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const { revisaoEsperada, confirmacaoHumana } = extrairOpcoes(opcoesObjeto);
    if (!confirmacaoHumana) {
        throw new Error('Encerrar o dia exige confirmação humana explícita.');
    }
    const contexto = pastaContexto(contextoDir);
    const caminho = path.join(contexto, 'estado-atual.md');
    const dados = lerTexto(caminho, 'estado-atual.md');
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, 'estado-atual.md');
    const bloco = localizarBlocoYaml(dados.linhas);
    if (!bloco) {
        throw new Error('Bloco ```yaml não encontrado em estado-atual.md.');
    }
    const yaml = lerYamlDoBloco(dados.linhas, bloco);
    const dia = yaml.dia_de_trabalho ?? null;
    if (dia === null) {
        throw new Error('O dia não foi aberto (dia_de_trabalho vazio). Abra o dia antes de encerrar.');
    }
    const status = yaml.status_dia ? leitor.normalizar(yaml.status_dia) : null;
    if (status === 'fechado') {
        return { fechado: false, motivo: 'O dia já está fechado.', dia, revisao: dados.revisaoAtual, aviso: null };
    }
    const agora = agoraFortaleza();
    trocarValorYaml(dados.linhas, bloco, 'status_dia', 'fechado');
    trocarValorYaml(dados.linhas, bloco, 'ultima_atualizacao', agora);
    const revisaoNova = gravarTexto(caminho, dados, juntar(dados));
    try {
        const log = adicionarEntradaLog(
            contexto,
            'Dia ' + dia + ' encerrado pelo usuário no Gerenciador.',
            { revisaoEsperada: opcoesObjeto.revisaoLog ?? null },
        );
        return { fechado: true, motivo: null, dia, revisao: revisaoNova, aviso: null, logTotal: log.total };
    } catch (erro) {
        return {
            fechado: true,
            motivo: null,
            dia,
            revisao: revisaoNova,
            aviso: 'Dia fechado, mas a entrada no log falhou: ' + erro.message,
        };
    }
}

/**
 * Edita os campos do bloco yaml da sessão/dia em `estado-atual.md`
 * (`ultima_atualizacao`, `dia_de_trabalho`, `jornada_iniciada_em`,
 * `status_dia`). Só os campos dados mudam; o resto do arquivo (incluindo
 * comentários do bloco e as seções abaixo) é preservado. Valida formatos e
 * a monotonicidade de `ultima_atualizacao`.
 * @returns {{alterado: boolean, yaml: object, revisao: object}}
 */
function editarSessao(contextoDir, campos, opcoes) {
    const mudancas = campos && typeof campos === 'object' ? campos : {};
    const chaves = Object.keys(mudancas);
    if (chaves.length === 0) {
        throw new Error('Informe ao menos um campo da sessão.');
    }
    for (const chave of chaves) {
        if (!CAMPOS_SESSAO.includes(chave)) {
            throw new Error('Campo desconhecido: ' + chave + '.');
        }
    }
    const { revisaoEsperada } = extrairOpcoes(opcoes);
    const caminho = path.join(pastaContexto(contextoDir), 'estado-atual.md');
    const dados = lerTexto(caminho, 'estado-atual.md');
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, 'estado-atual.md');
    const bloco = localizarBlocoYaml(dados.linhas);
    if (!bloco) {
        throw new Error('Bloco ```yaml não encontrado em estado-atual.md.');
    }
    const yaml = lerYamlDoBloco(dados.linhas, bloco);
    const valores = {};
    for (const chave of chaves) {
        valores[chave] = validarCampoSessao(chave, mudancas[chave], yaml);
    }
    for (const [chave, valor] of Object.entries(valores)) {
        if (!trocarValorYaml(dados.linhas, bloco, chave, valor)) {
            dados.linhas.splice(bloco.fim, 0, chave + ': ' + (valor ?? 'null'));
            bloco.fim += 1;
        }
    }
    const revisaoNova = gravarTexto(caminho, dados, juntar(dados));
    return { alterado: true, yaml: valores, revisao: revisaoNova };
}

module.exports = {
    normalizarStatus,
    revisao,
    gravarArquivoContexto,
    alterarStatus,
    adicionarEntradaLog,
    registrarRastroUsuarioGerenciador,
    criarPendencia,
    editarPendencia,
    adicionarAnotacao,
    capturarAnotacoes,
    adicionarDecisao,
    editarDecisao,
    excluirDecisao,
    adicionarArmadilha,
    editarStatusTela,
    editarSecao,
    abrirDia,
    encerrarDia,
    editarSessao,
};
