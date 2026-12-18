'use strict';

/**
 * Biblioteca de padrões de projeto do Gerenciador de Contexto.
 *
 * Biblioteca: a pasta `template/contexto/biblioteca-padroes/`, dentro do
 * template completo (v-o) — ela é a verdade e mora no template porque
 * é de lá que a instalação puxa tudo. Um arquivo `.md` por padrão, no
 * mesmo formato do `padroes-projeto.md` (seções `##` + linhas). O nome
 * do padrão é o nome do arquivo sem `.md` (ex.:
 * `biblioteca-padroes/laravel.md` → `laravel`). As funções recebem a
 * pasta da biblioteca; sem pasta informada, vale a biblioteca do
 * template (`pastaPadroes()`).
 *
 * Padrão base: `Laravel sem Vite - Tailwind`, o padrão que a
 * instalação aplica quando nenhum outro é escolhido. O nome tem
 * espaços e hífen, mas a validação de nomes permite ambos, então a
 * convenção "nome do padrão = nome do arquivo" é mantida: o arquivo se
 * chama exatamente como o padrão. No template a biblioteca mora dentro
 * de `contexto/`, no lugar do `padroes-projeto.md`; na instalação, o
 * padrão escolhido é gravado como `contexto/padroes-projeto.md` no
 * aplicado, com a tag, sem levar a biblioteca.
 *
 * Tag de identificação: primeira linha do arquivo, `<!-- padrão: <nome> -->`.
 * É só um comentário — não vira seção (linhas antes do primeiro `##` não são
 * lidas como seção pelo leitor) nem quebra o agente.
 *
 * A escrita na biblioteca é atômica (temporário + renomear), como no
 * resto do núcleo. A escrita no `padroes-projeto.md` de um projeto
 * passa por `nucleo/gravador.js` (atômica + detecção de alteração
 * externa).
 */

const fs = require('node:fs');
const path = require('node:path');
const leitor = require('./leitor');
const gravador = require('./gravador');
const eol = require('./eol');

const LIMITE_TEXTO = 4096;
const LIMITE_ARQUIVO = 100000;
const REGEX_REFERENCIA_PADROES = /padroes-projeto\.md\s*§\s*\d+/gi;

/** Nome do padrão base (o padrão da instalação, na biblioteca do template). */
const PADRAO_BASE = 'Laravel sem Vite - Tailwind';

/**
 * Normaliza quebras de linha para LF (`\n`): um checkout no Windows pode
 * trazer os arquivos versionados com CRLF (`\r\n`), e qualquer
 * comparação ou escrita de conteúdo precisa ser determinística em
 * qualquer plataforma.
 */
function normalizarQuebrasDeLinha(texto) {
    return eol.normalizarParaLf(texto);
}

/**
 * Pasta da biblioteca de padrões. Sem argumento: a biblioteca do
 * template, `template/contexto/biblioteca-padroes/` na raiz do
 * repositório. Com argumento: a própria pasta informada (o main passa
 * a biblioteca conforme a pasta do projeto; os testes injetam uma
 * biblioteca temporária). Não há fallback para `dados/padroes`.
 */
function pastaPadroes(pastaBiblioteca) {
    const limpo = String(pastaBiblioteca ?? '').trim();
    if (limpo === '') {
        return path.join(__dirname, '..', 'template', 'contexto', 'biblioteca-padroes');
    }
    return path.resolve(limpo);
}

function garantirPastaPadroes(pastaBiblioteca) {
    const pasta = pastaPadroes(pastaBiblioteca);
    fs.mkdirSync(pasta, { recursive: true });
    return pasta;
}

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

/**
 * Valida um nome de padrão (nome seguro de arquivo, sem `/`, `\`, `..` nem
 * caracteres que quebrem caminho). Um `.md` final é removido: o nome do
 * padrão nunca inclui a extensão.
 */
function validarNomePadrao(nome) {
    let limpo = String(nome ?? '').trim();
    if (/\.md$/i.test(limpo)) {
        limpo = limpo.slice(0, -3).trim();
    }
    if (limpo === '') {
        throw new Error('Nome do padrão não pode ser vazio.');
    }
    if (limpo.length > 100) {
        throw new Error('Nome do padrão excede o limite de 100 caracteres.');
    }
    if (limpo.includes('..') || limpo.includes('/') || limpo.includes('\\')
        || /[\\/:*?"<>|\u0000-\u001F]/.test(limpo)
        || limpo.startsWith('.') || limpo.endsWith('.')
        || limpo !== path.basename(limpo)) {
        throw new Error('Nome do padrão inválido. Use letras, números, espaços, hífen e sublinhado, sem / ou .. .');
    }
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(limpo)) {
        throw new Error('Nome do padrão inválido: nome reservado do sistema.');
    }
    return limpo;
}

function caminhoPadrao(pastaBiblioteca, nome) {
    return path.join(pastaPadroes(pastaBiblioteca), validarNomePadrao(nome) + '.md');
}

function lerTextoPadrao(caminho) {
    let bruto;
    try {
        bruto = fs.readFileSync(caminho, 'utf8');
    } catch {
        throw new Error('Padrão não encontrado na biblioteca.');
    }
    return bruto.replace(/^\uFEFF/, '');
}

/** Garante a tag `<!-- padrão: <nome> -->` como primeira linha do texto. */
function comTag(texto, nome) {
    const linhas = normalizarQuebrasDeLinha(texto).split('\n');
    const tag = '<!-- padrão: ' + nome + ' -->';
    if (linhas.length > 0 && leitor.lerTagPadrao(linhas[0]) !== null) {
        linhas[0] = tag;
    } else {
        linhas.unshift(tag);
    }
    return linhas.join('\n');
}

/**
 * Lista os padrões da biblioteca; pasta ausente vira lista vazia.
 * @returns {Array<{nome: string, secoes: number, itens: number}>}
 */
function listarPadroes(pastaBiblioteca) {
    const pasta = pastaPadroes(pastaBiblioteca);
    let arquivos = [];
    try {
        arquivos = fs.readdirSync(pasta);
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return [];
        }
        throw erro;
    }
    const saida = [];
    for (const arquivo of arquivos) {
        if (!arquivo.toLowerCase().endsWith('.md')) {
            continue;
        }
        const caminho = path.join(pasta, arquivo);
        try {
            if (!fs.statSync(caminho).isFile()) {
                continue;
            }
        } catch {
            continue;
        }
        const nome = arquivo.slice(0, -3);
        const lido = leitor.lerPadroes(caminho);
        saida.push({
            nome,
            secoes: lido.secoes.length,
            itens: lido.secoes.reduce((total, secao) => total + secao.linhas.length, 0),
        });
    }
    saida.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
    return saida;
}

/**
 * Lê um padrão da biblioteca (texto integral + seções com linhas, na mesma
 * interpretação de `leitor.lerPadroes`).
 * @returns {{nome: string, texto: string, secoes: Array<{titulo: string, linhas: string[]}>, tag: string|null}}
 */
function lerPadrao(pastaBiblioteca, nome) {
    const nomeLimpo = validarNomePadrao(nome);
    const caminho = caminhoPadrao(pastaBiblioteca, nomeLimpo);
    const texto = lerTextoPadrao(caminho);
    const lido = leitor.lerPadroes(caminho);
    return { nome: nomeLimpo, texto, secoes: lido.secoes, tag: leitor.lerTagPadrao(texto) };
}

/**
 * Cria um padrão na biblioteca. Sem conteúdo dado, cria um esqueleto com a
 * tag na primeira linha. Recusa se o padrão já existir.
 * @returns {{nome: string}}
 */
function criarPadrao(pastaBiblioteca, nome, conteudo) {
    const nomeLimpo = validarNomePadrao(nome);
    const pasta = garantirPastaPadroes(pastaBiblioteca);
    const caminho = path.join(pasta, nomeLimpo + '.md');
    if (fs.existsSync(caminho)) {
        throw new Error('Já existe um padrão com o nome "' + nomeLimpo + '" na biblioteca.');
    }
    const corpo = conteudo === undefined || conteudo === null || String(conteudo).trim() === ''
        ? '# Padrões — ' + nomeLimpo + '\n\n## 0. Sobre\n\n- Padrão criado na biblioteca do Gerenciador de Contexto. Edite as seções e os itens na aba Padrões.\n'
        : String(conteudo);
    if (corpo.length > LIMITE_ARQUIVO) {
        throw new Error('O conteúdo excede o limite de ' + LIMITE_ARQUIVO + ' caracteres.');
    }
    escreverAtomico(caminho, comTag(corpo, nomeLimpo));
    return { nome: nomeLimpo };
}

/** Exclui um padrão da biblioteca. Retorna `true` se existia. */
function excluirPadrao(pastaBiblioteca, nome) {
    const caminho = caminhoPadrao(pastaBiblioteca, nome);
    try {
        fs.unlinkSync(caminho);
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            throw new Error('Padrão não encontrado na biblioteca.');
        }
        throw erro;
    }
    return true;
}

/**
 * Renomeia um padrão: renomeia o arquivo E atualiza a tag dentro dele para o
 * nome novo. Recusa se o destino já existir.
 * @returns {{de: string, para: string}}
 */
function renomearPadrao(pastaBiblioteca, nomeAntigo, nomeNovo) {
    const antigo = validarNomePadrao(nomeAntigo);
    const novo = validarNomePadrao(nomeNovo);
    if (antigo === novo) {
        throw new Error('O nome novo é igual ao atual.');
    }
    const origem = caminhoPadrao(pastaBiblioteca, antigo);
    const destino = caminhoPadrao(pastaBiblioteca, novo);
    if (!fs.existsSync(origem)) {
        throw new Error('Padrão "' + antigo + '" não encontrado na biblioteca.');
    }
    if (fs.existsSync(destino)) {
        throw new Error('Já existe um padrão com o nome "' + novo + '" na biblioteca.');
    }
    fs.renameSync(origem, destino);
    const texto = comTag(lerTextoPadrao(destino), novo);
    escreverAtomico(destino, texto);
    return { de: antigo, para: novo };
}

/**
 * Duplica um padrão como `<nome>-copia.md` (ou `-copia-2`, `-copia-3`, ...),
 * com a tag já no nome novo.
 * @returns {{de: string, para: string}}
 */
function copiarPadrao(pastaBiblioteca, nome) {
    const origemNome = validarNomePadrao(nome);
    const origem = caminhoPadrao(pastaBiblioteca, origemNome);
    if (!fs.existsSync(origem)) {
        throw new Error('Padrão "' + origemNome + '" não encontrado na biblioteca.');
    }
    garantirPastaPadroes(pastaBiblioteca);
    let numero = 1;
    let novoNome = origemNome + '-copia';
    while (fs.existsSync(caminhoPadrao(pastaBiblioteca, novoNome))) {
        numero += 1;
        novoNome = origemNome + '-copia-' + numero;
    }
    const texto = comTag(lerTextoPadrao(origem), novoNome);
    escreverAtomico(caminhoPadrao(pastaBiblioteca, novoNome), texto);
    return { de: origemNome, para: novoNome };
}

/** Divide as linhas de um padrão em seções, com as entradas (bullets com
 * suas continuações) de cada uma. A seção é a unidade: cada entrada é um
 * bullet mais suas linhas de continuação (ver `leitor.agruparEntradas`),
 * nunca uma linha solta. Cada item guarda `indice` (linha do bullet no
 * arquivo), `fim` (última linha da entrada), `marcador`, `texto` e
 * `linhas` (linhas cruas da entrada). */
function analisarSecoesPadrao(linhas) {
    const secoes = [];
    let atual = null;
    for (let i = 0; i < linhas.length; i++) {
        const titulo = linhas[i].match(/^##\s+(.+)$/u);
        if (titulo) {
            if (atual) {
                atual.fim = i;
                fecharEntradasSecao(atual, linhas);
            }
            atual = {
                titulo: titulo[1].trim(),
                tituloNormalizado: leitor.normalizar(titulo[1]),
                inicio: i,
                fim: linhas.length,
                itens: [],
            };
            secoes.push(atual);
            continue;
        }
    }
    if (atual) {
        fecharEntradasSecao(atual, linhas);
    }
    return secoes;
}

/** Agrupa as linhas do corpo de uma seção em entradas (ver `leitor.agruparEntradas`). */
function fecharEntradasSecao(secao, linhas) {
    const corpo = linhas.slice(secao.inicio + 1, secao.fim);
    for (const entrada of leitor.agruparEntradas(corpo)) {
        const primeira = entrada.linhas[0];
        const marcador = primeira.match(/^(\s*[-*]\s+)/u)?.[1] ?? '- ';
        secao.itens.push({
            indice: secao.inicio + 1 + entrada.indice,
            fim: secao.inicio + 1 + entrada.indice + entrada.linhas.length - 1,
            marcador,
            texto: entrada.texto,
            linhas: entrada.linhas,
        });
    }
}

/** Quebra o texto de uma entrada em linhas limpas (sem vazias). */
function linhasEntrada(texto) {
    return eol.dividirLinhas(texto)
        .map((linha) => linha.trim())
        .filter((linha) => linha !== '');
}

/** Monta as linhas de uma entrada no arquivo: `- <primeira>` + `  <continuação>`. */
function linhasDeEntrada(marcador, linhasTexto) {
    return linhasTexto.map((linha, i) => (i === 0 ? marcador + linha : '  ' + linha));
}

function carregarLinhasPadrao(pastaBiblioteca, nome) {
    const caminho = caminhoPadrao(pastaBiblioteca, nome);
    const texto = lerTextoPadrao(caminho);
    return { caminho, linhas: eol.dividirLinhas(texto) };
}

/**
 * Adiciona um item (linha) numa seção de um padrão; cria a seção se preciso.
 * @returns {{nome: string, secao: string, indice: number}}
 */
function adicionarItemPadrao(pastaBiblioteca, nome, secao, texto) {
    const nomeLimpo = validarNomePadrao(nome);
    const secaoLimpa = validarTexto(secao, 'Seção do padrão');
    const textoLimpo = validarTexto(texto, 'Item do padrão');
    const { caminho, linhas } = carregarLinhasPadrao(pastaBiblioteca, nomeLimpo);
    const secoes = analisarSecoesPadrao(linhas);
    const alvo = secoes.find((secaoAtual) => secaoAtual.tituloNormalizado === leitor.normalizar(secaoLimpa));
    let indiceItem;
    if (alvo) {
        // Insere no fim da seção, antes das linhas em branco finais dela.
        let fim = secoes[secoes.indexOf(alvo) + 1]
            ? secoes[secoes.indexOf(alvo) + 1].inicio
            : linhas.length;
        while (fim > alvo.inicio + 1 && linhas[fim - 1].trim() === '') {
            fim -= 1;
        }
        linhas.splice(fim, 0, '- ' + textoLimpo);
        indiceItem = alvo.itens.length;
    } else {
        // Cria a seção no fim do arquivo.
        while (linhas.length > 0 && linhas[linhas.length - 1].trim() === '') {
            linhas.pop();
        }
        if (linhas.length > 0) {
            linhas.push('');
        }
        linhas.push('## ' + secaoLimpa, '', '- ' + textoLimpo);
        indiceItem = 0;
    }
    escreverAtomico(caminho, linhas.join('\n') + '\n');
    return { nome: nomeLimpo, secao: secaoLimpa, indice: indiceItem };
}

/**
 * Edita o texto de um item (entrada) de uma seção, preservando o marcador.
 * O texto pode ter várias linhas: a entrada inteira é reescrita (primeira
 * linha com o marcador, continuações com 2 espaços) — as continuações
 * nunca se perdem nem ficam órfãs.
 * @returns {{nome: string, secao: string, indice: number}}
 */
function editarItemPadrao(pastaBiblioteca, nome, secao, indice, texto) {
    const nomeLimpo = validarNomePadrao(nome);
    const secaoLimpa = validarTexto(secao, 'Seção do padrão');
    const linhasNovas = linhasEntrada(validarTexto(texto, 'Item do padrão'));
    if (linhasNovas.length === 0) {
        throw new Error('Item do padrão não pode ser vazio.');
    }
    const indiceNumero = Number.parseInt(indice, 10);
    if (!Number.isFinite(indiceNumero) || indiceNumero < 0) {
        throw new Error('Índice do item inválido.');
    }
    const { caminho, linhas } = carregarLinhasPadrao(pastaBiblioteca, nomeLimpo);
    const secoes = analisarSecoesPadrao(linhas);
    const alvo = secoes.find((secaoAtual) => secaoAtual.tituloNormalizado === leitor.normalizar(secaoLimpa));
    if (!alvo || !alvo.itens[indiceNumero]) {
        throw new Error('Item não encontrado na seção "' + secaoLimpa + '".');
    }
    const item = alvo.itens[indiceNumero];
    linhas.splice(
        item.indice,
        item.linhas.length,
        ...linhasDeEntrada(item.marcador, linhasNovas),
    );
    escreverAtomico(caminho, linhas.join('\n') + '\n');
    return { nome: nomeLimpo, secao: secaoLimpa, indice: indiceNumero };
}

/** Exclui um item (entrada inteira, com suas continuações) de uma seção de um padrão. */
function excluirItemPadrao(pastaBiblioteca, nome, secao, indice) {
    const nomeLimpo = validarNomePadrao(nome);
    const secaoLimpa = validarTexto(secao, 'Seção do padrão');
    const indiceNumero = Number.parseInt(indice, 10);
    if (!Number.isFinite(indiceNumero) || indiceNumero < 0) {
        throw new Error('Índice do item inválido.');
    }
    const { caminho, linhas } = carregarLinhasPadrao(pastaBiblioteca, nomeLimpo);
    const secoes = analisarSecoesPadrao(linhas);
    const alvo = secoes.find((secaoAtual) => secaoAtual.tituloNormalizado === leitor.normalizar(secaoLimpa));
    if (!alvo || !alvo.itens[indiceNumero]) {
        throw new Error('Item não encontrado na seção "' + secaoLimpa + '".');
    }
    linhas.splice(alvo.itens[indiceNumero].indice, alvo.itens[indiceNumero].linhas.length);
    escreverAtomico(caminho, linhas.join('\n') + '\n');
    return { nome: nomeLimpo, secao: secaoLimpa, indice: indiceNumero };
}

/**
 * Reescreve uma seção inteira de um padrão: a seção é a unidade de edição
 * — título e entradas são gravados de uma vez, com as linhas agrupadas
 * dentro de cada entrada. `entradas` é um array de textos (cada um pode ter
 * várias linhas, separadas por `\n`); entradas vazias são ignoradas.
 * `tituloNovo`, quando dado e diferente, renomeia a linha `##` da seção.
 * @returns {{nome: string, secao: string, entradas: number}}
 */
function editarSecaoPadrao(pastaBiblioteca, nome, secao, alteracoes) {
    const nomeLimpo = validarNomePadrao(nome);
    const secaoLimpa = validarTexto(secao, 'Seção do padrão');
    const mudancas = alteracoes && typeof alteracoes === 'object' ? alteracoes : {};
    const tituloNovo = mudancas.tituloNovo === undefined || mudancas.tituloNovo === null
        ? undefined
        : validarTexto(mudancas.tituloNovo, 'Título da seção');
    if (!Array.isArray(mudancas.entradas)) {
        throw new Error('Informe as entradas da seção.');
    }
    const entradas = mudancas.entradas
        .map((entrada) => linhasEntrada(entrada))
        .filter((linhasEntrada) => linhasEntrada.length > 0);
    const { caminho, linhas } = carregarLinhasPadrao(pastaBiblioteca, nomeLimpo);
    const secoes = analisarSecoesPadrao(linhas);
    const indiceSecao = secoes.findIndex(
        (secaoAtual) => secaoAtual.tituloNormalizado === leitor.normalizar(secaoLimpa),
    );
    if (indiceSecao < 0) {
        throw new Error('Seção "' + secaoLimpa + '" não encontrada no padrão "' + nomeLimpo + '".');
    }
    const alvo = secoes[indiceSecao];
    const tituloFinal = tituloNovo ?? alvo.titulo;
    const novas = ['## ' + tituloFinal, ''];
    entradas.forEach((entrada, i) => {
        if (i > 0) {
            novas.push('');
        }
        novas.push(...linhasDeEntrada('- ', entrada));
    });
    if (alvo.fim < linhas.length) {
        novas.push('');
    }
    linhas.splice(alvo.inicio, alvo.fim - alvo.inicio, ...novas);
    escreverAtomico(caminho, linhas.join('\n') + '\n');
    return { nome: nomeLimpo, secao: tituloFinal, entradas: entradas.length };
}

/**
 * Referências a `padroes-projeto.md §N` no `decisoes.md` de um projeto: a troca
 * do padrão pode deixar esses ponteiros apontando para a seção errada.
 * @returns {string[]} as referências encontradas, na ordem em que aparecem
 */
function referenciasPadroesProjeto(contextoDir) {
    const caminho = path.join(String(contextoDir ?? ''), 'decisoes.md');
    let texto;
    try {
        texto = fs.readFileSync(caminho, 'utf8');
    } catch {
        return [];
    }
    const encontradas = [];
    for (const ocorrencia of texto.matchAll(REGEX_REFERENCIA_PADROES)) {
        if (!encontradas.includes(ocorrencia[0])) {
            encontradas.push(ocorrencia[0]);
        }
    }
    return encontradas;
}

/**
 * Aplica um padrão da biblioteca a um projeto: copia o arquivo para
 * `<projeto>/contexto/padroes-projeto.md` com a tag do padrão na primeira
 * linha. Só com `confirmacaoHumana: true` (a tela confirma em modal
 * antes de chamar). Registra uma entrada no `log.md` do
 * projeto e avisa se o `decisoes.md` referencia `padroes-projeto.md §N`.
 * @returns {{padrao: string, destino: string, avisoDecisoes: boolean, referencias: string[]}}
 */
function aplicarPadrao(pastaBiblioteca, nome, projetoPasta, opcoes) {
    const opcoesObjeto = opcoes && typeof opcoes === 'object' ? opcoes : {};
    if (opcoesObjeto.confirmacaoHumana !== true) {
        throw new Error('Aplicar um padrão ao projeto exige confirmação humana explícita.');
    }
    const nomeLimpo = validarNomePadrao(nome);
    const resolvido = leitor.resolverPasta(String(projetoPasta ?? '').trim());
    if (!resolvido) {
        throw new Error('Pasta do projeto não encontrada.');
    }
    const origem = caminhoPadrao(pastaBiblioteca, nomeLimpo);
    if (!fs.existsSync(origem)) {
        throw new Error('Padrão "' + nomeLimpo + '" não encontrado na biblioteca.');
    }
    const conteudo = comTag(lerTextoPadrao(origem), nomeLimpo);
    const destino = path.join(resolvido.contexto, 'padroes-projeto.md');
    gravador.gravarArquivoContexto(
        destino,
        conteudo,
        opcoesObjeto.revisaoEsperada ?? opcoesObjeto.revisao ?? null,
    );
    const aviso = gravador.registrarRastroUsuarioGerenciador(
        resolvido.contexto,
        'Padrão ' + nomeLimpo + ' aplicado pelo usuário no Gerenciador.',
    );
    const referencias = referenciasPadroesProjeto(resolvido.contexto);
    return {
        padrao: nomeLimpo,
        destino,
        avisoDecisoes: referencias.length > 0,
        referencias,
        aviso,
    };
}

module.exports = {
    PADRAO_BASE,
    pastaPadroes,
    comTag,
    normalizarQuebrasDeLinha,
    validarNomePadrao,
    listarPadroes,
    lerPadrao,
    criarPadrao,
    excluirPadrao,
    renomearPadrao,
    copiarPadrao,
    adicionarItemPadrao,
    editarItemPadrao,
    excluirItemPadrao,
    editarSecaoPadrao,
    referenciasPadroesProjeto,
    aplicarPadrao,
};
