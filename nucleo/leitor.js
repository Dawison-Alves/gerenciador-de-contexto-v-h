'use strict';

/**
 * Leitor do sistema de contexto — porte fiel de `leitor.php` para Node.
 * SOMENTE LEITURA: nenhuma função aqui grava arquivo.
 * Lê apenas `pendencias.md` e `estado-atual.md`.
 */

const fs = require('node:fs');
const path = require('node:path');
const eol = require('./eol');

const ACENTOS = {
    'á': 'a', 'à': 'a', 'â': 'a', 'ã': 'a',
    'é': 'e', 'ê': 'e', 'í': 'i',
    'ó': 'o', 'ô': 'o', 'õ': 'o',
    'ú': 'u', 'ç': 'c',
    'Á': 'a', 'À': 'a', 'Â': 'a', 'Ã': 'a',
    'É': 'e', 'Ê': 'e', 'Í': 'i',
    'Ó': 'o', 'Ô': 'o', 'Õ': 'o',
    'Ú': 'u', 'Ç': 'c',
};

function normalizar(texto) {
    let saida = '';
    for (const caractere of String(texto ?? '').trim()) {
        saida += ACENTOS[caractere] ?? caractere;
    }
    return saida.toLowerCase();
}

function lerArquivo(caminho) {
    return fs.readFileSync(caminho, 'utf8').replace(/^\uFEFF/, '');
}

function ehArquivo(caminho) {
    try {
        return fs.statSync(caminho).isFile();
    } catch {
        return false;
    }
}

function ehPasta(caminho) {
    try {
        return fs.statSync(caminho).isDirectory();
    } catch {
        return false;
    }
}

/**
 * Aceita a raiz do projeto (com subpasta `contexto/`) ou a própria pasta do contexto.
 * @returns {{raiz: string, contexto: string} | null}
 */
function resolverPasta(pasta) {
    const limpa = String(pasta ?? '').trim();
    if (limpa === '') {
        return null;
    }

    let real;
    try {
        real = fs.realpathSync(limpa);
    } catch {
        return null;
    }
    if (!ehPasta(real)) {
        return null;
    }

    const candidatos = [path.join(real, 'contexto'), real];
    for (const candidato of candidatos) {
        if (ehArquivo(path.join(candidato, 'pendencias.md'))) {
            return { raiz: real, contexto: candidato };
        }
    }
    return null;
}

/** Divide uma linha de tabela Markdown respeitando `\|` dentro da célula. */
function dividirLinha(linha) {
    const limpa = String(linha).trim().replace(/^\||\|$/g, '');
    return limpa
        .split(/(?<!\\)\|/)
        .map((parte) => parte.trim().replace(/\\\|/g, '|'));
}

/**
 * Lê todas as tabelas Markdown, agrupadas pelo título `##` mais próximo.
 * Cada linha vira um objeto com o cabeçalho normalizado como chave.
 * @returns {Record<string, Array<Record<string, string>>>}
 */
function lerTabelas(md) {
    const secoes = {};
    let secao = '';
    let cabecalho = null;

    for (const linha of eol.dividirLinhas(md)) {
        const titulo = linha.match(/^##\s+(.+)$/u);
        if (titulo) {
            secao = normalizar(titulo[1]);
            cabecalho = null;
            continue;
        }
        if (!linha.trimStart().startsWith('|')) {
            cabecalho = null;
            continue;
        }
        const celulas = dividirLinha(linha);
        if (cabecalho === null) {
            cabecalho = celulas.map(normalizar);
            continue;
        }
        if (/^:?-+:?$/.test(celulas[0] ?? '')) {
            continue; // linha separadora |---|---|
        }
        const linhaAssoc = {};
        cabecalho.forEach((nome, indice) => {
            linhaAssoc[nome] = celulas[indice] ?? '';
        });
        (secoes[secao] ??= []).push(linhaAssoc);
    }
    return secoes;
}

function secaoComPrefixo(tabelas, prefixo) {
    for (const [nome, linhas] of Object.entries(tabelas)) {
        if (nome.startsWith(prefixo)) {
            return linhas;
        }
    }
    return [];
}

function campo(linha, prefixos) {
    for (const [chave, valor] of Object.entries(linha)) {
        for (const prefixo of prefixos) {
            if (chave.startsWith(prefixo)) {
                return String(valor);
            }
        }
    }
    return '';
}

/** Converte uma linha da tabela no formato único usado pela tela. Ignora linhas sem ID P-###. */
function montarPendencias(linhas, statusFixo) {
    const saida = [];
    for (const linha of linhas) {
        const id = campo(linha, ['id']).toUpperCase();
        if (!/^P-\d+$/.test(id)) {
            continue; // ignora a linha vazia do template
        }
        saida.push({
            id,
            pri: Number.parseInt(campo(linha, ['pri']), 10) || 0,
            status: statusFixo ?? normalizar(campo(linha, ['status'])),
            origem: normalizar(campo(linha, ['origem'])),
            titulo: campo(linha, ['titulo']),
            dono: campo(linha, ['dono']),
            motivo: campo(linha, ['motivo']),
            evidencia: campo(linha, ['evidencia']),
            atualizado: campo(linha, ['atualizado', 'validado', 'data']),
        });
    }
    return saida;
}

function lerPendencias(caminho) {
    const md = lerArquivo(caminho);
    const tabelas = lerTabelas(md);

    const ativas = montarPendencias(secaoComPrefixo(tabelas, 'ativas'), null);
    const concluidas = montarPendencias(secaoComPrefixo(tabelas, 'concluidas'), 'concluido');
    const descartadas = montarPendencias(secaoComPrefixo(tabelas, 'descartadas'), 'descartado');

    const resumoAtivas = md.match(/^\s*-\s*Ativas:\s*(\d+)/mi);
    const declaradas = resumoAtivas ? Number.parseInt(resumoAtivas[1], 10) : null;
    const resumoUltimoId = md.match(/ultimo_id:\s*(P-\d+)/i);
    const ultimoId = resumoUltimoId ? resumoUltimoId[1].toUpperCase() : null;

    const contagem = { pendente: 0, parcial: 0, analise: 0 };
    for (const pendencia of ativas) {
        if (Object.hasOwn(contagem, pendencia.status)) {
            contagem[pendencia.status]++;
        }
    }

    return {
        ativas,
        concluidas,
        descartadas,
        contagem,
        ativasCalculadas: contagem.pendente + contagem.parcial + contagem.analise,
        ativasDeclaradas: declaradas,
        ultimoId,
    };
}

function lerEstado(caminho) {
    if (!ehArquivo(caminho)) {
        return { existe: false, yaml: {}, anotacoes: [] };
    }
    const md = eol.normalizarParaLf(lerArquivo(caminho));
    const linhas = eol.dividirLinhas(md);

    // Bloco ```yaml do topo
    const yaml = {};
    const blocoYaml = md.match(/```yaml(?:\r\n|\n|\r)([\s\S]*?)```/);
    if (blocoYaml) {
        for (let linha of eol.dividirLinhas(blocoYaml[1])) {
            linha = linha.replace(/#.*$/, '').trim();
            if (linha === '' || !linha.includes(':')) {
                continue;
            }
            const separador = linha.indexOf(':');
            const chave = linha.slice(0, separador).trim();
            const valor = linha.slice(separador + 1).trim();
            yaml[chave] = valor === '' || valor.toLowerCase() === 'null' ? null : valor;
        }
    }

    // Bloco "Anotações manuais": vai até a próxima linha de traços ou próximo `##`.
    // Uma anotação é um bullet com suas continuações: linhas quebradas no
    // arquivo ficam juntas numa anotação só, nunca viram anotações soltas.
    const linhasBloco = [];
    let dentro = false;
    for (let linha of linhas) {
        if (!dentro) {
            if (/^##\s+Anota[cç]/iu.test(linha)) {
                dentro = true;
            }
            continue;
        }
        if (/^-{3,}\s*$/.test(linha) || /^##\s/.test(linha)) {
            break;
        }
        if (linha.trim().startsWith('>')) {
            continue;
        }
        linhasBloco.push(linha);
    }
    const anotacoes = agruparEntradas(linhasBloco).map((entrada) => {
        const conteudo = entrada.linhas.map((linha, i) => (i === 0
            ? linha.replace(/^\s*[-*]\s+/, '')
            : linha).trim());
        let id = null;
        const comId = conteudo[0].match(/^(P-\d+)\b[\s:.\-—]*(.*)$/u);
        if (comId) {
            id = comId[1].toUpperCase();
            conteudo[0] = comId[2];
        }
        return { id, texto: conteudo.join('\n'), linhas: conteudo };
    });

    return { existe: true, yaml, anotacoes };
}

/** Lista subpastas de um caminho (vazio = raízes do sistema). Só leitura de diretório. */
function listarPastas(caminho) {
    const windows = process.platform === 'win32';
    const limpo = String(caminho ?? '').trim();

    if (limpo === '') {
        const raizes = [];
        if (windows) {
            for (let codigo = 65; codigo <= 90; codigo++) {
                const letra = String.fromCharCode(codigo);
                const raiz = letra + ':\\';
                if (ehPasta(raiz)) {
                    raizes.push({ nome: letra + ':', caminho: raiz, temContexto: false });
                }
            }
        } else {
            raizes.push({ nome: '/', caminho: '/', temContexto: false });
        }
        return { caminho: '', pai: null, pastas: raizes, temContexto: false };
    }

    let real;
    try {
        real = fs.realpathSync(limpo);
    } catch {
        throw new Error('Pasta não encontrada.');
    }
    if (!ehPasta(real)) {
        throw new Error('Pasta não encontrada.');
    }

    let pai = path.dirname(real);
    if (pai === real) {
        pai = windows ? '' : null; // chegou na raiz
    }

    const pastas = [];
    let itens = [];
    try {
        itens = fs.readdirSync(real);
    } catch {
        itens = [];
    }
    for (const item of itens) {
        const completo = path.join(real, item);
        if (!ehPasta(completo)) {
            continue;
        }
        pastas.push({
            nome: item,
            caminho: completo,
            temContexto: resolverPasta(completo) !== null,
        });
    }
    pastas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));

    return {
        caminho: real,
        pai,
        pastas,
        temContexto: resolverPasta(real) !== null,
    };
}

/** Data/hora local no mesmo formato do PHP (`Y-m-d H:i:s`). */
function agora() {
    const data = new Date();
    const doisDigitos = (numero) => String(numero).padStart(2, '0');
    return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`
        + ` ${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}:${doisDigitos(data.getSeconds())}`;
}

/** Divide o texto em seções `## Título`, devolvendo título cru e linhas. */
function dividirSecoes(md) {
    const secoes = [];
    let atual = null;
    for (const linha of eol.dividirLinhas(md)) {
        const titulo = linha.match(/^##\s+(.+)$/u);
        if (titulo) {
            atual = { titulo: titulo[1].trim(), linhas: [] };
            secoes.push(atual);
            continue;
        }
        if (atual) {
            atual.linhas.push(linha);
        }
    }
    return secoes;
}

/** Extrai os bullets (`- ...`) das linhas de uma seção, sem o marcador.
 * Cada entrada é um bullet MAIS suas linhas de continuação (texto quebrado
 * em várias linhas no arquivo): uma entrada é um item só, nunca uma linha
 * solta. Uma linha em branco encerra a entrada. Devolve, por entrada,
 * `{ texto, linhas, indice }`: `texto` é a entrada inteira (primeira linha
 * sem o marcador + continuações, unidas por `\n`); `linhas` são as linhas
 * cruas da entrada (a primeira com o marcador); `indice` é o índice da
 * primeira linha no array de entrada. Uma linha solta antes de qualquer
 * bullet vira uma entrada própria. */
function agruparEntradas(linhas) {
    const entradas = [];
    let atual = null;
    for (let i = 0; i < linhas.length; i++) {
        const linha = linhas[i];
        if (linha.trim() === '') {
            atual = null;
            continue;
        }
        const bullet = linha.match(/^(\s*[-*]\s+)(.+)$/u);
        if (bullet && bullet[2].trim() !== '') {
            atual = { texto: bullet[2].trim(), linhas: [linha], indice: i };
            entradas.push(atual);
            continue;
        }
        if (!atual) {
            atual = { texto: linha.trim(), linhas: [linha], indice: i };
            entradas.push(atual);
            continue;
        }
        atual.linhas.push(linha);
        atual.texto += '\n' + linha.trim();
    }
    return entradas;
}

/** Extrai os bullets (`- ...`) das linhas de uma seção, sem o marcador.
 * Devolve as entradas agrupadas (ver `agruparEntradas`): cada bullet com
 * suas continuações é uma entrada só. */
function bulletsDaSecao(linhas) {
    return agruparEntradas(linhas);
}

/**
 * Lê `decisoes.md`.
 * @returns {Array<{id: string|null, texto: string, secao: string, altera: string|null, proposta: boolean, propostaId: string|null}>}
 */
function lerDecisoes(caminho) {
    const md = lerArquivo(caminho);
    const saida = [];
    for (const secao of dividirSecoes(md)) {
        for (const entrada of bulletsDaSecao(secao.linhas)) {
            const bullet = entrada.texto;
            const proposta = bullet.match(/^P-([A-Za-z0-9]+)\s*\(proposta[^)]*\)\s*:?\s*([\s\S]*)$/iu);
            if (proposta) {
                saida.push({
                    id: null,
                    texto: proposta[2].trim(),
                    secao: secao.titulo,
                    altera: null,
                    proposta: true,
                    propostaId: 'P-' + proposta[1].toUpperCase(),
                });
                continue;
            }
            const decisao = bullet.match(/^D(\d+):\s*([\s\S]*)$/u);
            const texto = decisao ? decisao[2].trim() : bullet;
            const altera = texto.match(/Altera:\s*([^.;\n]+)/iu);
            saida.push({
                id: decisao ? 'D' + decisao[1] : null,
                texto,
                secao: secao.titulo,
                altera: altera ? altera[1].trim() : null,
                proposta: false,
                propostaId: null,
            });
        }
    }
    return saida;
}

/**
 * Lê `armadilhas.md`: bullets não vazios, agrupados por seção.
 * @returns {Array<{texto: string, secao: string}>}
 */
function lerArmadilhas(caminho) {
    const md = lerArquivo(caminho);
    const saida = [];
    for (const secao of dividirSecoes(md)) {
        for (const entrada of bulletsDaSecao(secao.linhas)) {
            saida.push({ texto: entrada.texto, secao: secao.titulo });
        }
    }
    return saida;
}

const REGEX_ENTRADA_LOG = /^-\s*\*\*(\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?)\*\*\s*[—–-]\s*(.*)$/u;

/**
 * Lê `log.md`: uma entrada por linha `- **AAAA-MM-DD HH:MM** — ...`.
 * @returns {{entradas: Array<{data: string, texto: string, raw: string}>, total: number}}
 */
function lerLog(caminho) {
    const md = lerArquivo(caminho);
    const entradas = [];
    for (const linha of eol.dividirLinhas(md)) {
        const entrada = linha.match(REGEX_ENTRADA_LOG);
        if (entrada) {
            entradas.push({ data: entrada[1], texto: entrada[2].trim(), raw: linha });
        }
    }
    return { entradas, total: entradas.length };
}

/**
 * Lê `padroes-projeto.md`: texto integral e seções `##` com suas entradas.
 * Cada entrada é um bullet com suas continuações (ver `agruparEntradas`):
 * a seção é a unidade, e as linhas ficam agrupadas dentro dela — nunca uma
 * linha solta como item.
 * @returns {{texto: string, secoes: Array<{titulo: string, linhas: Array<{texto: string, linhas: string[], indice: number}>}>}}
 */
function lerPadroes(caminho) {
    const md = lerArquivo(caminho);
    const secoes = dividirSecoes(md).map((secao) => ({
        titulo: secao.titulo,
        linhas: agruparEntradas(secao.linhas),
    }));
    return { texto: md, secoes };
}

const REGEX_TAG_PADRAO = /^<!--\s*padr[aã]o:\s*(.+?)\s*-->$/iu;

/**
 * Lê a tag de identificação `<!-- padrão: <nome> -->` da primeira linha do
 * texto; `null` quando a primeira linha não é a tag. É só um comentário: as
 * linhas antes do primeiro `##` não viram seção em `lerPadroes`.
 */
function lerTagPadrao(texto) {
    const primeiraLinha = eol.dividirLinhas(texto)[0] ?? '';
    const tag = primeiraLinha.trim().match(REGEX_TAG_PADRAO);
    if (!tag) {
        return null;
    }
    const nome = tag[1].trim();
    return nome === '' ? null : nome;
}

/**
 * Lê a tag do `padroes-projeto.md` de um projeto; `null` quando o arquivo não
 * existe ou não tem a tag (ex.: projetos antigos em vb-p) — nunca inventa nome.
 */
function lerPadraoEmUso(caminho) {
    try {
        return lerTagPadrao(lerArquivo(caminho));
    } catch {
        return null;
    }
}

/** Lê o frontmatter `---` do topo de um `.md`, devolvendo só chaves de topo. */
function lerFrontmatter(mdBruto) {
    const md = eol.normalizarParaLf(mdBruto);
    const yaml = {};
    const bloco = md.match(/^---(?:\r\n|\n|\r)([\s\S]*?)(?:\r\n|\n|\r)---/);
    if (!bloco) {
        return { yaml, corpo: md };
    }
    for (const linha of eol.dividirLinhas(bloco[1])) {
        if (/^\s/.test(linha) || !linha.includes(':')) {
            continue; // lista aninhada ou linha sem chave
        }
        const separador = linha.indexOf(':');
        const chave = linha.slice(0, separador).trim();
        const valor = linha.slice(separador + 1).split('#')[0].trim();
        yaml[chave] = valor === '' ? null : valor;
    }
    const corpo = md.slice(bloco[0].length).trim();
    return { yaml, corpo };
}

/**
 * Lê `telas/*.md` (exceto `_modelo-tela.md`).
 * @returns {Array<{nome: string, arquivo: string, yaml: {tela: string|null, rota: string|null, status: string|null, doc_revisada_em: string|null}, corpo: string}>}
 */
function lerTelas(pastaContexto) {
    const pastaTelas = path.join(String(pastaContexto ?? ''), 'telas');
    if (!ehPasta(pastaTelas)) {
        return [];
    }
    const arquivos = fs.readdirSync(pastaTelas)
        .filter((nome) => nome.endsWith('.md') && nome !== '_modelo-tela.md')
        .sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
    const saida = [];
    for (const arquivo of arquivos) {
        const md = lerArquivo(path.join(pastaTelas, arquivo));
        const { yaml, corpo } = lerFrontmatter(md);
        saida.push({
            nome: yaml.tela ?? arquivo.replace(/\.md$/i, ''),
            arquivo,
            yaml: {
                tela: yaml.tela ?? null,
                rota: yaml.rota ?? null,
                status: yaml.status ?? null,
                doc_revisada_em: yaml.doc_revisada_em ?? null,
            },
            corpo,
        });
    }
    return saida;
}

/**
 * Lê `mapa.md`: texto integral e a tabela `| Fato | Dono |`.
 * @returns {{texto: string, dono: Array<{fato: string, dono: string}>}}
 */
function lerMapa(caminho) {
    const md = lerArquivo(caminho);
    const tabelas = lerTabelas(md);
    const linhas = secaoComPrefixo(tabelas, 'dono');
    return {
        texto: md,
        dono: linhas.map((linha) => ({
            fato: campo(linha, ['fato']),
            dono: campo(linha, ['dono']),
        })),
    };
}

/** Hash SHA-256 de um arquivo, só para detectar alteração externa (leitura). */
function hashArquivo(caminho) {
    const crypto = require('node:crypto');
    const conteudo = fs.readFileSync(caminho);
    const info = fs.statSync(caminho);
    return {
        hash: crypto.createHash('sha256').update(conteudo).digest('hex'),
        tamanho: conteudo.length,
        modificadoEm: info.mtimeMs,
    };
}

function revisaoOuNulo(caminho) {
    try {
        return hashArquivo(caminho);
    } catch {
        return null;
    }
}

/** Lê um arquivo opcional do contexto; arquivo ausente vira o valor vazio dado. */
function lerOpcional(caminho, leitorFn, vazio) {
    try {
        return leitorFn(caminho);
    } catch {
        return vazio;
    }
}

/**
 * Lê o contexto inteiro de um projeto (raiz ou pasta `contexto/`).
 * @returns {{raiz: string, contexto: string, estado: object, pendencias: object, decisoes: Array, armadilhas: Array, log: object, padroes: object, telas: Array, mapa: object, revisoes: {pendencias: object|null, estado: object|null, log: object|null}}}
 */
function lerContextoCompleto(pasta) {
    const resolvido = resolverPasta(pasta);
    if (!resolvido) {
        throw new Error('Pasta de contexto não encontrada.');
    }
    const { raiz, contexto } = resolvido;
    const caminhoPendencias = path.join(contexto, 'pendencias.md');
    const caminhoEstado = path.join(contexto, 'estado-atual.md');
    const caminhoLog = path.join(contexto, 'log.md');
    const caminhoPadroes = path.join(contexto, 'padroes-projeto.md');
    return {
        raiz,
        contexto,
        estado: lerEstado(caminhoEstado),
        pendencias: lerPendencias(caminhoPendencias),
        decisoes: lerOpcional(path.join(contexto, 'decisoes.md'), lerDecisoes, []),
        armadilhas: lerOpcional(path.join(contexto, 'armadilhas.md'), lerArmadilhas, []),
        log: lerOpcional(caminhoLog, lerLog, { entradas: [], total: 0 }),
        padroes: lerOpcional(caminhoPadroes, lerPadroes, { texto: '', secoes: [] }),
        padraoEmUso: lerPadraoEmUso(caminhoPadroes),
        telas: lerTelas(contexto),
        mapa: lerOpcional(path.join(contexto, 'mapa.md'), lerMapa, { texto: '', dono: [] }),
        revisoes: {
            pendencias: revisaoOuNulo(caminhoPendencias),
            estado: revisaoOuNulo(caminhoEstado),
            log: revisaoOuNulo(caminhoLog),
            padroes: revisaoOuNulo(caminhoPadroes),
        },
    };
}

module.exports = {
    normalizar,
    lerArquivo,
    resolverPasta,
    dividirLinha,
    lerTabelas,
    lerPendencias,
    lerEstado,
    listarPastas,
    agora,
    agruparEntradas,
    lerDecisoes,
    lerArmadilhas,
    lerLog,
    lerPadroes,
    lerTagPadrao,
    lerPadraoEmUso,
    lerTelas,
    lerMapa,
    lerContextoCompleto,
};
