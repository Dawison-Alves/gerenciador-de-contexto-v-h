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
    return String(valor ?? '').replace(/\|/g, '\\|').replace(/\r\n|\n|\r/g, ' ');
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
    const eol = texto.includes('\r\n') ? '\r\n'
        : texto.includes('\n') ? '\n'
            : texto.includes('\r') ? '\r' : '\n';
    return { bruto, texto, eol, temBom, info, revisaoAtual, linhas: texto.split(/\r\n|\n|\r/) };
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

/** Junta as linhas com o EOL do arquivo, sem acrescentar quebra final extra. */
function juntar(dados) {
    return dados.linhas.join(dados.eol);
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

/** Localiza a primeira tabela da seção `## Ativas` e as posições das colunas. */
function analisarAtivas(linhas) {
    let dentro = false;
    let cabecalho = null;
    let idIndice = -1;
    let statusIndice = -1;
    const tabela = [];

    for (let i = 0; i < linhas.length; i++) {
        const linha = linhas[i];
        const titulo = linha.match(/^##\s+(.+)$/u);
        if (titulo) {
            if (dentro) {
                break;
            }
            if (leitor.normalizar(titulo[1]).startsWith('ativas')) {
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
            const celulas = leitor.dividirLinha(linha);
            cabecalho = celulas.map(leitor.normalizar);
            idIndice = cabecalho.findIndex((nome) => nome.startsWith('id'));
            statusIndice = cabecalho.findIndex((nome) => nome.startsWith('status'));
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
        throw new Error('Seção "## Ativas" não encontrada em pendencias.md.');
    }
    if (cabecalho === null) {
        throw new Error('Tabela da seção "## Ativas" não encontrada em pendencias.md.');
    }
    if (idIndice < 0) {
        throw new Error('A tabela de ativas não tem coluna ID.');
    }
    if (statusIndice < 0) {
        throw new Error('A tabela de ativas não tem coluna Status.');
    }

    return { idIndice, statusIndice, tabela };
}

function escreverAtomico(caminho, texto, modo) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, texto, { encoding: 'utf8' });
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
 * se o arquivo existe, confere a revisão esperada e preserva BOM e EOL; se não
 * existe, cria o arquivo. Usado para aplicar um padrão da biblioteca ao
 * `padroes-projeto.md` de um projeto.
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
    if (!fs.existsSync(destino)) {
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        escreverAtomico(destino, textoLimpo, 0o644);
        return { revisao: revisao(destino) };
    }
    const dados = lerTexto(destino, path.basename(destino));
    conferirRevisao(revisaoEsperada, dados.revisaoAtual, path.basename(destino));
    const linhas = textoLimpo.split(/\r\n|\n|\r/);
    const revisaoNova = gravarTexto(destino, dados, linhas.join(dados.eol));
    return { revisao: revisaoNova };
}

/**
 * Altera o status de uma pendência da seção Ativas.
 * @param {string} caminho caminho absoluto de pendencias.md
 * @param {string} id ID no formato P-###
 * @param {string} novoStatus pendente | parcial | analise | concluido | descartado
 * @param {{hash?: string}|null} revisaoEsperada revisão devolvida pela última leitura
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

    const bruto = fs.readFileSync(destino);
    const info = fs.statSync(destino);
    const revisaoAtual = {
        hash: hash(bruto),
        tamanho: bruto.length,
        modificadoEm: info.mtimeMs,
    };

    if (revisaoEsperada && typeof revisaoEsperada.hash === 'string'
        && revisaoEsperada.hash !== revisaoAtual.hash) {
        throw new Error('O pendencias.md mudou fora do Gerenciador. Recarregue antes de alterar.');
    }

    const temBom = bruto.length >= 3
        && bruto[0] === 0xEF && bruto[1] === 0xBB && bruto[2] === 0xBF;
    const texto = bruto.toString('utf8').replace(/^\uFEFF/, '');
    const eol = texto.includes('\r\n') ? '\r\n'
        : texto.includes('\n') ? '\n'
            : texto.includes('\r') ? '\r' : '\n';
    const linhas = texto.split(/\r\n|\n|\r/);
    const { idIndice, statusIndice, tabela } = analisarAtivas(linhas);

    const alvo = tabela.find(
        ({ celulas }) => String(celulas[idIndice] ?? '').toUpperCase() === idLimpo,
    );
    if (!alvo) {
        throw new Error('Pendência não encontrada na seção Ativas. Itens de Concluídas/Descartadas têm status fixado pela seção.');
    }

    const statusAnterior = leitor.normalizar(alvo.celulas[statusIndice] ?? '');
    if (statusAnterior === statusNovo) {
        return {
            alterado: false,
            id: idLimpo,
            statusAnterior,
            statusNovo,
            ativas: null,
            aviso: null,
            revisao: revisaoAtual,
        };
    }

    let ativas = 0;
    for (const { celulas } of tabela) {
        const idLinha = String(celulas[idIndice] ?? '').toUpperCase();
        if (!/^P-\d+$/.test(idLinha)) {
            continue; // linha vazia do template
        }
        const statusLinha = idLinha === idLimpo
            ? statusNovo
            : leitor.normalizar(celulas[statusIndice] ?? '');
        if (STATUS_ATIVOS.has(statusLinha)) {
            ativas++;
        }
    }

    const segmento = alvo.segmentos[statusIndice];
    if (!segmento) {
        throw new Error('Não encontrei a célula Status da pendência.');
    }
    const linhaOriginal = linhas[alvo.indice];
    linhas[alvo.indice] = linhaOriginal.slice(0, segmento.inicio)
        + statusNovo
        + linhaOriginal.slice(segmento.fim);

    let aviso = null;
    const resumo = /^(\s*-\s*Ativas:\s*)(\d+)/mi;
    let atualizouResumo = false;
    for (let i = 0; i < linhas.length; i++) {
        if (!resumo.test(linhas[i])) {
            continue;
        }
        linhas[i] = linhas[i].replace(resumo, '$1' + ativas);
        atualizouResumo = true;
        break;
    }
    if (!atualizouResumo) {
        aviso = 'A linha "- Ativas:" não foi encontrada; o resumo não foi atualizado.';
    }

    const novoTexto = (temBom ? '\uFEFF' : '') + linhas.join(eol);

    // Confere de novo imediatamente antes de renomear o temporário.
    if (hash(fs.readFileSync(destino)) !== revisaoAtual.hash) {
        throw new Error('O pendencias.md mudou durante a alteração. Tente novamente.');
    }
    escreverAtomico(destino, novoTexto, info.mode);

    return {
        alterado: true,
        id: idLimpo,
        statusAnterior,
        statusNovo,
        ativas,
        aviso,
        revisao: revisao(destino),
    };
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
    return {
        id: idLimpo,
        alterado: true,
        statusNovo,
        movidoPara,
        ativas: resumo.ativas,
        aviso: resumo.aviso,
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
            const alvo = pendente.find((anotacao) => anotacao.texto === bullet[2].trim());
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
    if (paraAnalise.length > 0) {
        adicionarEntradaLog(
            contexto,
            'Anotação(ões) ' + paraAnalise.join(', ')
                + ' sumiu(ram) de estado-atual.md; pendência(s) movida(s) para analise.',
        );
    }
    return { criadas, paraAnalise };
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

module.exports = {
    normalizarStatus,
    revisao,
    gravarArquivoContexto,
    alterarStatus,
    adicionarEntradaLog,
    criarPendencia,
    editarPendencia,
    adicionarAnotacao,
    capturarAnotacoes,
    adicionarDecisao,
    adicionarArmadilha,
    editarStatusTela,
};
