'use strict';

/**
 * Configuração do agente (1.8.0; contrato corrigido na 1.8.1; tela
 * enxuta na 1.8.3) — editar o `AGENTS.md` do projeto através do
 * Gerenciador, seção por seção, nunca o arquivo inteiro.
 *
 * O AGENTS se organiza em três áreas: Posicionamento (Perfil e
 * Permissões), Comandos (quais instruções seguir e como executar cada
 * uma — comandos e protocolos são uma coisa só, nome único Comandos)
 * e Funcionamento do contexto (como ele usa o contexto).
 *
 * Na tela do agente só aparecem três seções: Modo do agente, Perfil e
 * Comandos. Perfil e Comandos são editáveis manualmente. Permissões
 * NÃO aparece e não se edita à mão: só muda pelos modos do
 * Gerenciador (ver `configuracao-projeto.js`). O Funcionamento do
 * contexto também não aparece e nunca é alterado pelo Gerenciador.
 *
 * A configuração padrão é a de hoje: abrir a área do agente mostra o
 * comportamento e os comandos atuais sem alterar nada. Só muda o que o
 * usuário editar e aplicar — e nada é escrito sem a prévia (diff) e o
 * modal de aviso na tela. Renomear um comando troca o nome nas seções
 * editáveis (preservando maiúsculas/minúsculas de cada ocorrência),
 * comando customizado entra na lista da REGRA NÚMERO 1 e ganha um
 * parágrafo próprio nos Comandos, e o comportamento de nova sessão é
 * o parágrafo "Início de sessão (automático)".
 *
 * Tudo aqui é função pura sobre o texto, exceto `lerAgents`/`aplicarAgents`
 * (leitura e gravação atômica, respeitando CRLF/LF do arquivo).
 */

const fs = require('node:fs');
const path = require('node:path');

/* ---------- Texto e seções ---------- */

function detectarCrlf(texto) {
    return String(texto ?? '').includes('\r\n');
}

function paraLf(texto) {
    return String(texto ?? '').replace(/\r\n/g, '\n');
}

function restaurarQuebras(texto, crlf) {
    return crlf ? texto.replace(/\n/g, '\r\n') : texto;
}

/* ---------- Áreas do AGENTS ---------- */

const AREA_POSICIONAMENTO = 'Posicionamento';
const AREA_COMANDOS = 'Comandos';
const AREA_FUNCIONAMENTO = 'Funcionamento do contexto';
const AREAS = [AREA_POSICIONAMENTO, AREA_COMANDOS, AREA_FUNCIONAMENTO];

/**
 * Área de cada seção conhecida, para AGENTS antigos sem os títulos de
 * área (`# Posicionamento` etc.). Com os títulos, vale a área em que a
 * seção está. `Protocolos` e a seção gerenciada antiga são Comandos
 * (legado pré-1.8.3).
 */
function areaDoTitulo(titulo) {
    if (titulo === 'Perfil' || titulo.startsWith('Permissões')
        || titulo.startsWith('Autorização')) {
        return AREA_POSICIONAMENTO;
    }
    if (/^REGRA/i.test(titulo) || titulo === 'Protocolos'
        || titulo.startsWith('Git e versionamento')) {
        return AREA_COMANDOS;
    }
    if (titulo.startsWith('Leitura') || titulo === 'Sessão × dia'
        || titulo === 'Documentação' || titulo === 'Camadas do contexto') {
        return AREA_FUNCIONAMENTO;
    }
    return null;
}

/**
 * Divide o AGENTS.md em seções `## ...`, preservando cada fatia exata do
 * texto (juntar as fatias reproduz o arquivo). O que vem antes da
 * primeira seção é a seção de título '' (o comentário de versão). Os
 * títulos de área (`# Posicionamento`, `# Comandos`,
 * `# Funcionamento do contexto`) viram fatias próprias com
 * `cabecalho: true`. Cada seção carrega `area` e `editavel`: só
 * Perfil e Comandos são editáveis manualmente. Permissões (antiga
 * Autorização) só muda pelos modos do Gerenciador, a seção gerenciada
 * antiga é resíduo a remover, e o Funcionamento do contexto nunca é
 * editável.
 */
function dividirSecoes(texto) {
    const limpo = paraLf(texto);
    const secoes = [];
    const regex = /^(#{1,2}) (.+)$/gm;
    let anterior = null;
    let areaAtual = null;
    let casamento;
    const fechar = (fim) => {
        if (anterior === null) {
            if (fim > 0) {
                secoes.push({
                    titulo: '', texto: limpo.slice(0, fim),
                    area: null, cabecalho: false, editavel: false,
                });
            }
            return;
        }
        secoes.push({
            titulo: anterior.titulo,
            texto: limpo.slice(anterior.inicio, fim),
            area: anterior.area,
            cabecalho: anterior.cabecalho,
            editavel: !anterior.cabecalho
                && anterior.area !== AREA_FUNCIONAMENTO
                && !anterior.titulo.startsWith('Permissões')
                && !anterior.titulo.startsWith('Autorização')
                && !anterior.titulo.startsWith('Git e versionamento'),
        });
    };
    while ((casamento = regex.exec(limpo)) !== null) {
        const titulo = casamento[2].trim();
        const ehArea = casamento[1] === '#' && AREAS.includes(titulo);
        if (casamento[1] === '#' && !ehArea) {
            continue; // título de nível 1 fora das áreas: faz parte da seção atual
        }
        fechar(casamento.index);
        if (ehArea) {
            areaAtual = titulo;
            anterior = { titulo, inicio: casamento.index, area: titulo, cabecalho: true };
        } else {
            anterior = {
                titulo,
                inicio: casamento.index,
                area: areaAtual || areaDoTitulo(titulo),
                cabecalho: false,
            };
        }
    }
    if (anterior === null) {
        return limpo === '' ? [] : [{
            titulo: '', texto: limpo, area: null, cabecalho: false, editavel: false,
        }];
    }
    fechar(limpo.length);
    return secoes;
}

function juntarSecoes(secoes) {
    return secoes.map((secao) => secao.texto).join('');
}

function secaoPorTitulo(secoes, titulo) {
    return secoes.find((secao) => secao.titulo === titulo) || null;
}

/* ---------- Comandos explícitos ---------- */

/**
 * Comandos explícitos listados na REGRA NÚMERO 1, no formato
 * `NOME DO COMANDO - o que ele faz`, um por linha. É esse formato que o
 * Gerenciador usa ao adicionar um comando customizado, então comandos
 * criados pela tela aparecem aqui na próxima leitura.
 */
function extrairComandos(texto) {
    const secoes = dividirSecoes(texto);
    const regra = secoes.find((secao) => /^REGRA/i.test(secao.titulo));
    if (!regra) {
        return [];
    }
    const comandos = [];
    for (const linha of regra.texto.split('\n')) {
        const casamento = linha.match(/^([A-ZÀ-Ú][A-ZÀ-Ú0-9 /]*[A-ZÀ-Ú0-9]) - (.+)$/);
        if (casamento) {
            comandos.push({ nome: casamento[1].trim(), descricao: casamento[2].trim() });
        }
    }
    return comandos;
}

const MARCA_NOVA_SESSAO = '**Início de sessão (automático):**';

/** Parágrafo do comportamento de nova sessão, ou null se não houver. */
function extrairNovaSessao(texto) {
    const secao = dividirSecoes(texto)
        .find((parte) => parte.area !== AREA_FUNCIONAMENTO
            && parte.texto.includes(MARCA_NOVA_SESSAO));
    if (!secao) {
        return null;
    }
    const inicio = secao.texto.indexOf(MARCA_NOVA_SESSAO);
    const fim = secao.texto.indexOf('\n\n', inicio);
    return secao.texto.slice(inicio, fim === -1 ? secao.texto.length : fim);
}

/** O que a tela mostra ao abrir a área do agente: o estado atual, sem mudar nada. */
function descreverAgente(texto) {
    return {
        secoes: dividirSecoes(texto).map((secao) => ({
            titulo: secao.titulo,
            texto: secao.texto,
            area: secao.area,
            cabecalho: secao.cabecalho,
            editavel: secao.editavel,
        })),
        comandos: extrairComandos(texto),
        novaSessao: extrairNovaSessao(texto),
    };
}

/* ---------- Montar o novo AGENTS a partir das alterações ---------- */

function escaparRegex(texto) {
    return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function capitalizar(texto) {
    const limpo = texto.trim();
    return limpo === '' ? limpo : limpo[0].toUpperCase() + limpo.slice(1).toLowerCase();
}

/**
 * Renomeia um comando nas seções editáveis (Perfil e Comandos),
 * preservando o padrão de caixa de cada ocorrência: `ATUALIZE O
 * CONTEXTO`, `Atualize o contexto` e `"atualize o contexto"` viram o
 * nome novo na mesma caixa. O Funcionamento do contexto não é tocado,
 * mesmo se o nome aparecer lá.
 */
function renomearComando(texto, de, para) {
    const origem = String(de ?? '').trim();
    const destino = String(para ?? '').trim();
    if (origem === '' || destino === '') {
        throw new Error('Renomear comando precisa do nome atual e do nome novo.');
    }
    if (origem.toLowerCase() === destino.toLowerCase()) {
        return texto;
    }
    const regex = new RegExp(
        '(?<![\\p{L}])' + escaparRegex(origem) + '(?![\\p{L}])',
        'giu',
    );
    let trocas = 0;
    const secoes = dividirSecoes(texto);
    for (const secao of secoes) {
        if (!secao.editavel) {
            continue;
        }
        secao.texto = secao.texto.replace(regex, (ocorrencia) => {
            trocas += 1;
            if (ocorrencia === ocorrencia.toUpperCase()) {
                return destino.toUpperCase();
            }
            if (ocorrencia === ocorrencia.toLowerCase()) {
                return destino.toLowerCase();
            }
            return capitalizar(destino);
        });
    }
    if (trocas === 0) {
        throw new Error('Comando "' + origem + '" não encontrado no AGENTS.md.');
    }
    return juntarSecoes(secoes);
}

/** Insere um comando customizado na REGRA NÚMERO 1 e um parágrafo para ele nos Comandos. */
function adicionarComando(texto, comando) {
    const nome = String((comando && comando.nome) ?? '').trim();
    const descricao = String((comando && comando.descricao) ?? '').trim();
    if (nome === '' || descricao === '') {
        throw new Error('Comando customizado precisa de nome e descrição do que ele faz.');
    }
    const existentes = extrairComandos(texto);
    if (existentes.some((item) => item.nome.toLowerCase() === nome.toLowerCase())) {
        throw new Error('Já existe um comando chamado "' + nome + '".');
    }
    const secoes = dividirSecoes(texto);
    const regra = secoes.find((secao) => /^REGRA/i.test(secao.titulo));
    if (!regra) {
        throw new Error('Seção da REGRA NÚMERO 1 não encontrada no AGENTS.md.');
    }
    const linha = nome.toUpperCase() + ' - ' + descricao;
    const linhas = regra.texto.split('\n');
    let ultimoComando = -1;
    linhas.forEach((item, indice) => {
        if (/^[A-ZÀ-Ú][A-ZÀ-Ú0-9 /]*[A-ZÀ-Ú0-9] - .+$/.test(item)) {
            ultimoComando = indice;
        }
    });
    if (ultimoComando === -1) {
        throw new Error('Lista de comandos não encontrada na REGRA NÚMERO 1.');
    }
    linhas.splice(ultimoComando + 1, 0, '', linha);
    regra.texto = linhas.join('\n');

    // Comandos e protocolos são uma coisa só: o parágrafo de execução
    // entra no fim da seção de Comandos (a REGRA NÚMERO 1, que no
    // template novo já traz a execução de cada comando; em AGENTS
    // antigo, a seção Protocolos legada).
    const execucao = secaoPorTitulo(secoes, 'Protocolos') || regra;
    const paragrafo = '**"' + nome.toLowerCase() + '":** ' + descricao + '\n';
    execucao.texto = execucao.texto.replace(/\n*$/, '\n\n') + paragrafo + '\n';
    return juntarSecoes(secoes);
}

/**
 * Aplica as alterações pedidas sobre o texto atual e devolve o texto
 * novo, sem gravar nada. `alteracoes`:
 *   { secoes: { <titulo>: <texto novo da seção> },
 *     novaSessao: <parágrafo novo> | null,
 *     renomearComandos: [{ de, para }],
 *     novosComandos: [{ nome, descricao }] }
 * Seções são trocadas primeiro; nova sessão, renomeações e comandos
 * novos operam sobre o resultado (e falham com erro claro se o trecho
 * que procuram não existir mais depois da edição manual da seção).
 */
function montarAgents(textoAtual, alteracoes) {
    const pedido = alteracoes && typeof alteracoes === 'object' ? alteracoes : {};
    let texto = paraLf(textoAtual);

    if (pedido.secoes && typeof pedido.secoes === 'object') {
        const secoes = dividirSecoes(texto);
        for (const [titulo, textoNovo] of Object.entries(pedido.secoes)) {
            const secao = secaoPorTitulo(secoes, titulo);
            if (!secao) {
                throw new Error('Seção "' + titulo + '" não encontrada no AGENTS.md.');
            }
            if (!secao.editavel) {
                if (titulo.startsWith('Permissões') || titulo.startsWith('Autorização')) {
                    throw new Error('As Permissões não se editam à mão: '
                        + 'elas só mudam pelo modo do agente, no Gerenciador.');
                }
                throw new Error('A seção "' + titulo + '" é do Funcionamento do contexto, '
                    + 'a parte do AGENTS.md que o Gerenciador não altera.');
            }
            const limpo = paraLf(textoNovo);
            if (!limpo.startsWith('## ')) {
                throw new Error('A seção "' + titulo + '" precisa continuar começando com "## ".');
            }
            if (/^# (Posicionamento|Comandos|Funcionamento do contexto)\s*$/m.test(limpo)) {
                throw new Error('A seção "' + titulo + '" não pode conter título de área do AGENTS.md.');
            }
            secao.texto = limpo.endsWith('\n') || limpo === '' ? limpo : limpo + '\n';
        }
        texto = juntarSecoes(secoes);
    }

    if (typeof pedido.novaSessao === 'string' && pedido.novaSessao.trim() !== '') {
        const atual = extrairNovaSessao(texto);
        if (atual === null) {
            throw new Error('Parágrafo de início de sessão não encontrado no AGENTS.md.');
        }
        const secoes = dividirSecoes(texto);
        const secao = secoes.find((parte) => parte.area !== AREA_FUNCIONAMENTO && parte.texto.includes(atual));
        secao.texto = secao.texto.replace(atual, paraLf(pedido.novaSessao).trim());
        texto = juntarSecoes(secoes);
    }

    for (const renomear of Array.isArray(pedido.renomearComandos) ? pedido.renomearComandos : []) {
        texto = renomearComando(texto, renomear && renomear.de, renomear && renomear.para);
    }
    for (const comando of Array.isArray(pedido.novosComandos) ? pedido.novosComandos : []) {
        texto = adicionarComando(texto, comando);
    }
    return texto;
}

/* ---------- Prévia (diff legível para o modal de aviso) ---------- */

/** Diff por linhas (LCS), com contexto colapsado para a prévia caber no modal. */
function diffLinhas(antes, depois) {
    const a = antes.split('\n');
    const b = depois.split('\n');
    const tabela = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i -= 1) {
        for (let j = b.length - 1; j >= 0; j -= 1) {
            tabela[i][j] = a[i] === b[j]
                ? tabela[i + 1][j + 1] + 1
                : Math.max(tabela[i + 1][j], tabela[i][j + 1]);
        }
    }
    const bruto = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            bruto.push({ tipo: 'contexto', texto: a[i] });
            i += 1; j += 1;
        } else if (tabela[i + 1][j] >= tabela[i][j + 1]) {
            bruto.push({ tipo: 'remove', texto: a[i] });
            i += 1;
        } else {
            bruto.push({ tipo: 'adiciona', texto: b[j] });
            j += 1;
        }
    }
    while (i < a.length) { bruto.push({ tipo: 'remove', texto: a[i] }); i += 1; }
    while (j < b.length) { bruto.push({ tipo: 'adiciona', texto: b[j] }); j += 1; }

    const contexto = 2;
    const resultado = [];
    bruto.forEach((linha, indice) => {
        if (linha.tipo !== 'contexto') {
            resultado.push(linha);
            return;
        }
        const pertoDeMudanca = bruto.some((outra, outroIndice) => (
            outra.tipo !== 'contexto' && Math.abs(outroIndice - indice) <= contexto
        ));
        if (pertoDeMudanca) {
            resultado.push(linha);
        } else if (!resultado.length || resultado[resultado.length - 1].tipo !== 'omite') {
            resultado.push({ tipo: 'omite', texto: '…' });
        }
    });
    return resultado;
}

/**
 * Prévia das alterações: texto novo, se muda algo, o diff e um resumo
 * em linguagem simples para o modal de aviso. Nada é gravado aqui.
 */
function previaAlteracoes(textoAtual, alteracoes) {
    const antes = paraLf(textoAtual);
    const depois = montarAgents(antes, alteracoes);
    const pedido = alteracoes && typeof alteracoes === 'object' ? alteracoes : {};
    const resumo = [];
    if (pedido.secoes && typeof pedido.secoes === 'object') {
        for (const titulo of Object.keys(pedido.secoes)) {
            resumo.push('Editar a seção "' + (titulo || 'início do arquivo') + '".');
        }
    }
    if (typeof pedido.novaSessao === 'string' && pedido.novaSessao.trim() !== '') {
        resumo.push('Alterar o comportamento de nova sessão.');
    }
    for (const renomear of Array.isArray(pedido.renomearComandos) ? pedido.renomearComandos : []) {
        resumo.push('Renomear o comando "' + renomear.de + '" para "' + renomear.para + '".');
    }
    for (const comando of Array.isArray(pedido.novosComandos) ? pedido.novosComandos : []) {
        resumo.push('Adicionar o comando customizado "' + comando.nome + '".');
    }
    return {
        mudou: antes !== depois,
        novoTexto: depois,
        diff: antes === depois ? [] : diffLinhas(antes, depois),
        resumo,
    };
}

/* ---------- Arquivo do projeto ---------- */

function caminhoAgents(raizProjeto) {
    const raiz = path.resolve(String(raizProjeto ?? '').trim());
    if (!raiz || !fs.existsSync(raiz)) {
        throw new Error('Pasta do projeto não encontrada.');
    }
    return path.join(raiz, 'AGENTS.md');
}

function lerAgents(raizProjeto) {
    const caminho = caminhoAgents(raizProjeto);
    let texto = '';
    let existe = true;
    try {
        texto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (!erro || erro.code !== 'ENOENT') {
            throw erro;
        }
        existe = false;
    }
    return { caminho, existe, texto: paraLf(texto), ...descreverAgente(texto) };
}

/**
 * Grava as alterações no AGENTS.md do projeto, preservando CRLF/LF e
 * tudo o que não foi alterado. Sem mudança, não grava nada. Sem
 * AGENTS.md, recusa: o Gerenciador nunca cria esse arquivo — ele entra
 * inteiro, palavra por palavra, na instalação do contexto. A tela só
 * chama isto depois do modal de aviso com a prévia.
 */
function aplicarAgents(raizProjeto, alteracoes) {
    const caminho = caminhoAgents(raizProjeto);
    let atual;
    try {
        atual = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            throw new Error('Este projeto ainda não tem AGENTS.md. '
                + 'Instale o contexto para configurar o agente.');
        }
        throw erro;
    }
    const previa = previaAlteracoes(atual, alteracoes);
    if (!previa.mudou) {
        return { caminho, mudou: false, resumo: previa.resumo };
    }
    const final = restaurarQuebras(previa.novoTexto, detectarCrlf(atual));
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, final, { encoding: 'utf8' });
        fs.renameSync(temporario, caminho);
    } catch (erro) {
        try {
            fs.unlinkSync(temporario);
        } catch {
            // O temporário pode nem ter sido criado.
        }
        throw erro;
    }
    return { caminho, mudou: true, resumo: previa.resumo };
}

module.exports = {
    AREAS,
    AREA_POSICIONAMENTO,
    AREA_COMANDOS,
    AREA_FUNCIONAMENTO,
    areaDoTitulo,
    dividirSecoes,
    juntarSecoes,
    extrairComandos,
    extrairNovaSessao,
    descreverAgente,
    renomearComando,
    adicionarComando,
    montarAgents,
    diffLinhas,
    previaAlteracoes,
    lerAgents,
    aplicarAgents,
};
