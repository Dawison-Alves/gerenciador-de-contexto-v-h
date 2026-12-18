'use strict';

/**
 * Área do git (1.7.0): estado do repositório, execução de comandos,
 * árvore de comandos, comandos montados a partir das tarefas da fila e
 * a sequência de versão por tipo de projeto.
 *
 * Tudo é git local, sem API do GitHub: commit, push, versão e tag são
 * comandos na pasta do projeto; a release, onde houver instalador,
 * nasce da tag pelo GitHub Actions.
 *
 * Segurança da execução: comandos montados rodam como argv (sem shell,
 * sem problema de aspas); comando digitado livre roda no shell do
 * usuário, porque é ele digitando no próprio terminal. Nada espera
 * entrada invisível: stdin fechado, GIT_PAGER=cat,
 * GIT_TERMINAL_PROMPT=0 e timeout com erro claro.
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const filaGit = require('./fila-git');
const versionamento = require('./versionamento');
const gravador = require('./gravador');

const TIMEOUT_PADRAO = 120000;

function ambienteGit() {
    return {
        ...process.env,
        GIT_PAGER: 'cat',
        PAGER: 'cat',
        GIT_TERMINAL_PROMPT: '0',
        GIT_CONFIG_NOSYSTEM: process.env.GIT_CONFIG_NOSYSTEM || '',
    };
}

/**
 * Executa um processo na pasta do projeto, transmitindo a saída por
 * `aoReceberSaida(texto)` quando informado. Resolve sempre (nunca
 * rejeita por código de saída): { codigo, saida, erro, estourouTempo }.
 */
function executarProcesso(raiz, comando, argumentos, opcoes) {
    const opts = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const timeout = Number.isFinite(opts.timeout) ? opts.timeout : TIMEOUT_PADRAO;
    return new Promise((resolve) => {
        let saida = '';
        let estourouTempo = false;
        let filho;
        try {
            filho = spawn(comando, argumentos, {
                cwd: path.resolve(String(raiz)),
                env: ambienteGit(),
                shell: opts.shell === true,
                windowsHide: true,
            });
        } catch (erro) {
            resolve({ codigo: -1, saida: '', erro: erro.message, estourouTempo: false });
            return;
        }
        const temporizador = setTimeout(() => {
            estourouTempo = true;
            try {
                filho.kill();
            } catch {
                // Já terminou.
            }
        }, timeout);
        const receber = (pedaco) => {
            const texto = pedaco.toString('utf8');
            saida += texto;
            if (typeof opts.aoReceberSaida === 'function') {
                opts.aoReceberSaida(texto);
            }
        };
        if (filho.stdout) filho.stdout.on('data', receber);
        if (filho.stderr) filho.stderr.on('data', receber);
        if (filho.stdin) filho.stdin.end();
        filho.on('error', (erro) => {
            clearTimeout(temporizador);
            resolve({ codigo: -1, saida, erro: erro.message, estourouTempo });
        });
        filho.on('close', (codigo) => {
            clearTimeout(temporizador);
            resolve({
                codigo: codigo === null ? -1 : codigo,
                saida,
                erro: estourouTempo
                    ? 'O comando passou de ' + Math.round(timeout / 1000)
                        + ' s e foi interrompido. Se ele pede senha ou confirmação, '
                        + 'use o terminal externo.'
                    : null,
                estourouTempo,
            });
        });
    });
}

/** Roda `git <argumentos>` e devolve o resultado (com cores, p/ terminal). */
function executarGit(raiz, argumentos, opcoes) {
    const args = ['-c', 'color.ui=always', ...argumentos];
    return executarProcesso(raiz, 'git', args, opcoes);
}

/** Roda git sem cores e devolve só o texto limpo (para interpretar). */
async function gitTexto(raiz, argumentos) {
    const resultado = await executarProcesso(raiz, 'git', argumentos, { timeout: 30000 });
    return {
        ok: resultado.codigo === 0,
        texto: resultado.saida.replace(/\r\n/g, '\n').trim(),
        erro: resultado.erro,
    };
}

/** Comando digitado livre no terminal fake (shell do usuário). */
function executarComandoTexto(raiz, texto, opcoes) {
    return executarProcesso(raiz, String(texto), [], { ...opcoes, shell: true });
}

/* ---------- Estado do repositório (painel de versionamento) ---------- */

function interpretarStatusPorcelana(texto) {
    const alterados = [];
    for (const linha of String(texto ?? '').split('\n')) {
        if (linha.length < 4) continue;
        const status = linha.slice(0, 2);
        let arquivo = linha.slice(3).trim();
        if (arquivo.includes(' -> ')) {
            arquivo = arquivo.split(' -> ')[1].trim();
        }
        alterados.push({ status: status.trim() || status, arquivo: arquivo.replace(/^"|"$/g, '') });
    }
    return alterados;
}

/**
 * Estado completo para a aba git: branch, mudanças não commitadas,
 * última tag, commits desde a tag, estado do push (à frente/atrás do
 * remoto, último commit enviado) e histórico de tags.
 */
async function estadoGit(raiz) {
    const dentro = await gitTexto(raiz, ['rev-parse', '--is-inside-work-tree']);
    if (!dentro.ok || dentro.texto !== 'true') {
        return { ehRepositorio: false };
    }
    const [branch, status, ultimaTag, tags] = await Promise.all([
        gitTexto(raiz, ['branch', '--show-current']),
        gitTexto(raiz, ['status', '--porcelain']),
        gitTexto(raiz, ['describe', '--tags', '--abbrev=0']),
        gitTexto(raiz, ['for-each-ref', 'refs/tags', '--sort=-v:refname',
            '--format=%(refname:short)%09%(creatordate:short)%09%(objectname:short)']),
    ]);
    const alterados = interpretarStatusPorcelana(status.texto);
    const tag = ultimaTag.ok && ultimaTag.texto ? ultimaTag.texto : null;

    let commitsDesdeTag = null;
    let mensagensDesdeTag = [];
    if (tag) {
        const contagem = await gitTexto(raiz, ['rev-list', '--count', tag + '..HEAD']);
        commitsDesdeTag = contagem.ok ? Number(contagem.texto) : null;
        const mensagens = await gitTexto(raiz, ['log', tag + '..HEAD', '--format=%s%n%b%x1e']);
        if (mensagens.ok && mensagens.texto) {
            mensagensDesdeTag = mensagens.texto.split('\x1e').map((item) => item.trim()).filter(Boolean);
        }
    }

    const upstream = await gitTexto(raiz, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
    let push = { temRemoto: false, ramoRemoto: null, aFrente: null, atras: null, ultimoEnviado: null };
    if (upstream.ok && upstream.texto) {
        const [contagem, ultimo] = await Promise.all([
            gitTexto(raiz, ['rev-list', '--left-right', '--count', '@{upstream}...HEAD']),
            gitTexto(raiz, ['log', '-1', '--format=%h%x09%ad%x09%s', '--date=short', '@{upstream}']),
        ]);
        let atras = null;
        let aFrente = null;
        if (contagem.ok) {
            const partes = contagem.texto.split(/\s+/).map(Number);
            atras = Number.isFinite(partes[0]) ? partes[0] : null;
            aFrente = Number.isFinite(partes[1]) ? partes[1] : null;
        }
        let ultimoEnviado = null;
        if (ultimo.ok && ultimo.texto) {
            const [hash, data, ...resto] = ultimo.texto.split('\t');
            ultimoEnviado = { hash, data, mensagem: resto.join('\t') };
        }
        push = { temRemoto: true, ramoRemoto: upstream.texto, aFrente, atras, ultimoEnviado };
    }

    const historico = tags.ok && tags.texto
        ? tags.texto.split('\n').filter(Boolean).map((linha) => {
            const [nome, data, hash] = linha.split('\t');
            return { tag: nome, data: data || '', hash: hash || '' };
        })
        : [];

    return {
        ehRepositorio: true,
        branch: branch.ok ? branch.texto : '',
        alterados,
        naoCommitados: alterados.length,
        ultimaTag: tag,
        commitsDesdeTag,
        mensagensDesdeTag,
        push,
        historico,
    };
}

/** Commits de uma versão (da tag anterior até ela) ou desde a última tag. */
async function commitsDaVersao(raiz, tag, tagAnterior) {
    const faixa = tagAnterior ? tagAnterior + '..' + tag : tag;
    const resultado = await gitTexto(raiz, [
        'log', faixa, '--format=%h%x09%ad%x09%s', '--date=short',
    ]);
    if (!resultado.ok || !resultado.texto) {
        return [];
    }
    return resultado.texto.split('\n').filter(Boolean).map((linha) => {
        const [hash, data, ...resto] = linha.split('\t');
        return { hash, data, mensagem: resto.join('\t') };
    });
}

/** Diff de um commit, ou das mudanças atuais (opcionalmente por arquivo). */
async function diffGit(raiz, opcoes) {
    const opts = opcoes && typeof opcoes === 'object' ? opcoes : {};
    let argumentos;
    if (opts.commit) {
        argumentos = ['show', '--stat', '--patch', String(opts.commit)];
    } else if (Array.isArray(opts.arquivos) && opts.arquivos.length) {
        argumentos = ['diff', 'HEAD', '--', ...opts.arquivos];
    } else {
        argumentos = ['diff', 'HEAD'];
    }
    const resultado = await executarGit(raiz, argumentos, { timeout: 30000 });
    return { ok: resultado.codigo === 0, texto: resultado.saida, erro: resultado.erro };
}

/* ---------- Montagem de comandos ---------- */

/** Cita um argumento para exibição no terminal (o argv continua exato). */
function citar(argumento) {
    const texto = String(argumento);
    if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(texto)) {
        return texto;
    }
    return '"' + texto.replace(/(["$`\\])/g, '\\$1') + '"';
}

function textoDoPasso(passo) {
    if (passo.texto) return passo.texto;
    return passo.argv.map(citar).join(' ');
}

function textoDosPassos(passos) {
    return passos.map(textoDoPasso).join(' && ');
}

const PADROES_DESTRUTIVOS = [
    /push\s+.*--force/,
    /push\s+.*-f(\s|$)/,
    /reset\s+--hard/,
    /clean\s+-[a-z]*f/,
    /branch\s+-D/,
    /tag\s+-d/,
    /checkout\s+--\s+\./,
    /restore\s+\./,
];

/** Comando que apaga trabalho ou reescreve histórico: pede confirmação. */
function ehDestrutivo(texto) {
    const alvo = String(texto ?? '');
    return PADROES_DESTRUTIVOS.some((padrao) => padrao.test(alvo));
}

/**
 * Árvore de comandos: categorias → comandos → variações. Cada variação
 * declara os campos do formulário pequeno e monta os passos (argv).
 */
const ARVORE_COMANDOS = [
    {
        id: 'preparar', nome: 'Preparar',
        comandos: [
            {
                id: 'add', nome: 'git add',
                variacoes: [
                    { id: 'arquivo', nome: 'Arquivo específico', campos: [{ id: 'arquivo', rotulo: 'Arquivo', tipo: 'arquivo' }],
                        montar: (c) => [{ argv: ['git', 'add', '--', c.arquivo] }] },
                    { id: 'tudo', nome: 'Tudo (git add .)', campos: [],
                        montar: () => [{ argv: ['git', 'add', '.'] }] },
                    { id: 'alterados', nome: 'Só os alterados (git add -u)', campos: [],
                        montar: () => [{ argv: ['git', 'add', '-u'] }] },
                ],
            },
            {
                id: 'status', nome: 'git status',
                variacoes: [
                    { id: 'completo', nome: 'Completo', campos: [], montar: () => [{ argv: ['git', 'status'] }] },
                    { id: 'resumo', nome: 'Resumo', campos: [], montar: () => [{ argv: ['git', 'status', '--short'] }] },
                ],
            },
            {
                id: 'diff', nome: 'git diff',
                variacoes: [
                    { id: 'atual', nome: 'Mudanças atuais', campos: [], montar: () => [{ argv: ['git', 'diff'] }] },
                    { id: 'preparado', nome: 'Já preparado (staged)', campos: [], montar: () => [{ argv: ['git', 'diff', '--cached'] }] },
                ],
            },
        ],
    },
    {
        id: 'registrar', nome: 'Registrar e enviar',
        comandos: [
            {
                id: 'commit', nome: 'git commit',
                variacoes: [
                    { id: 'mensagem', nome: 'Com mensagem', campos: [{ id: 'mensagem', rotulo: 'Mensagem (feat:/fix:)', tipo: 'texto' }],
                        montar: (c) => [{ argv: ['git', 'commit', '-m', c.mensagem] }] },
                    { id: 'tudo-mensagem', nome: 'Tudo + mensagem', campos: [{ id: 'mensagem', rotulo: 'Mensagem (feat:/fix:)', tipo: 'texto' }],
                        montar: (c) => [{ argv: ['git', 'add', '.'] }, { argv: ['git', 'commit', '-m', c.mensagem] }] },
                ],
            },
            {
                id: 'push', nome: 'git push',
                variacoes: [
                    { id: 'normal', nome: 'Push normal', campos: [], montar: () => [{ argv: ['git', 'push'] }] },
                    { id: 'tag', nome: 'Push da tag', campos: [{ id: 'tag', rotulo: 'Tag (ex.: v1.7.0)', tipo: 'texto' }],
                        montar: (c) => [{ argv: ['git', 'push', 'origin', c.tag] }] },
                    { id: 'todas-tags', nome: 'Push de todas as tags', campos: [],
                        montar: () => [{ argv: ['git', 'push', '--tags'] }] },
                ],
            },
            {
                id: 'pull', nome: 'git pull',
                variacoes: [
                    { id: 'normal', nome: 'Pull normal', campos: [], montar: () => [{ argv: ['git', 'pull'] }] },
                ],
            },
        ],
    },
    {
        id: 'versao', nome: 'Versão',
        comandos: [
            {
                id: 'tag', nome: 'git tag',
                variacoes: [
                    { id: 'criar', nome: 'Criar tag da versão', campos: [
                        { id: 'tag', rotulo: 'Tag (ex.: v1.7.0)', tipo: 'texto' },
                        { id: 'mensagem', rotulo: 'Mensagem da tag', tipo: 'texto' },
                    ], montar: (c) => [{ argv: ['git', 'tag', '-a', c.tag, '-m', c.mensagem || c.tag] }] },
                    { id: 'listar', nome: 'Listar tags', campos: [], montar: () => [{ argv: ['git', 'tag', '--list'] }] },
                ],
            },
            {
                id: 'log', nome: 'git log',
                variacoes: [
                    { id: 'recentes', nome: 'Commits recentes', campos: [],
                        montar: () => [{ argv: ['git', 'log', '--oneline', '-15'] }] },
                    { id: 'desde-tag', nome: 'Desde a última tag', campos: [{ id: 'tag', rotulo: 'Tag', tipo: 'texto' }],
                        montar: (c) => [{ argv: ['git', 'log', c.tag + '..HEAD', '--oneline'] }] },
                ],
            },
        ],
    },
];

/** Versão serializável da árvore (sem as funções montar) para a tela. */
function arvoreParaTela() {
    return ARVORE_COMANDOS.map((categoria) => ({
        id: categoria.id,
        nome: categoria.nome,
        comandos: categoria.comandos.map((comando) => ({
            id: comando.id,
            nome: comando.nome,
            variacoes: comando.variacoes.map((variacao) => ({
                id: variacao.id,
                nome: variacao.nome,
                campos: variacao.campos,
            })),
        })),
    }));
}

/** Monta os passos de uma variação da árvore com os campos preenchidos. */
function montarDaArvore(categoriaId, comandoId, variacaoId, campos) {
    const categoria = ARVORE_COMANDOS.find((item) => item.id === categoriaId);
    const comando = categoria && categoria.comandos.find((item) => item.id === comandoId);
    const variacao = comando && comando.variacoes.find((item) => item.id === variacaoId);
    if (!variacao) {
        throw new Error('Comando não encontrado na árvore.');
    }
    const valores = campos && typeof campos === 'object' ? campos : {};
    for (const campo of variacao.campos) {
        if (!String(valores[campo.id] ?? '').trim() && campo.id !== 'mensagem') {
            throw new Error('Preencha o campo "' + campo.rotulo + '".');
        }
    }
    if (variacao.campos.some((campo) => campo.id === 'mensagem')
        && comando.id === 'commit' && !String(valores.mensagem ?? '').trim()) {
        throw new Error('A mensagem do commit não pode ficar vazia.');
    }
    const passos = variacao.montar(valores);
    return { passos, texto: textoDosPassos(passos) };
}

/** Passos que uma tarefa da fila executa ao clicar em publicar. */
function passosDaTarefa(tarefa, opcoes) {
    const opts = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const mensagem = String(opts.mensagem ?? tarefa.mensagem ?? '').trim();
    const versao = String(opts.versao ?? tarefa.versaoSugerida ?? '').trim().replace(/^v/, '');
    const passos = [];
    if (tarefa.tipo === 'commit' || tarefa.tipo === 'commit+push') {
        if (!mensagem) {
            throw new Error('A tarefa ' + tarefa.id + ' não tem mensagem de commit.');
        }
        if (tarefa.arquivos && tarefa.arquivos.length) {
            passos.push({ rotulo: 'Preparar arquivos', argv: ['git', 'add', '--', ...tarefa.arquivos] });
        } else {
            passos.push({ rotulo: 'Preparar tudo', argv: ['git', 'add', '.'] });
        }
        passos.push({ rotulo: 'Commit', argv: ['git', 'commit', '-m', mensagem] });
        if (tarefa.tipo === 'commit+push') {
            passos.push({ rotulo: 'Push', argv: ['git', 'push'] });
        }
    } else if (tarefa.tipo === 'tag' || tarefa.tipo === 'release') {
        if (!versao) {
            throw new Error('A tarefa ' + tarefa.id + ' não tem versão para a tag.');
        }
        passos.push({ rotulo: 'Tag', argv: ['git', 'tag', '-a', 'v' + versao, '-m', mensagem || ('Versão ' + versao)] });
        passos.push({ rotulo: 'Push da tag', argv: ['git', 'push', 'origin', 'v' + versao] });
    } else if (tarefa.tipo === 'versao') {
        throw new Error('Tarefa de versão se aplica pelo modal de sugestão, não pelo publicar.');
    }
    return passos;
}

/**
 * Sequência de versão daquele tipo de projeto, como passos montáveis
 * no terminal (subir número e changelog são ações do Gerenciador, não
 * comandos de shell — marcados com `acao`).
 */
function sequenciaVersao(preconfiguracao, versaoNova) {
    const versao = String(versaoNova ?? '').trim().replace(/^v/, '');
    const passosPreconfigurados = preconfiguracao && preconfiguracao.sequenciaVersao
        ? preconfiguracao.sequenciaVersao
        : ['subir-numero', 'changelog', 'commit', 'tag', 'push', 'push-tag'];
    const definicoes = {
        'subir-numero': { rotulo: 'Subir o número', acao: 'subir-numero' },
        changelog: { rotulo: 'Entrada no CHANGELOG', acao: 'changelog' },
        commit: { rotulo: 'Commit da versão', argv: ['git', 'add', '.'] },
        tag: { rotulo: 'Tag v' + versao, argv: ['git', 'tag', '-a', 'v' + versao, '-m', 'Versão ' + versao] },
        push: { rotulo: 'Push', argv: ['git', 'push'] },
        'push-tag': { rotulo: 'Push da tag', argv: ['git', 'push', 'origin', 'v' + versao] },
    };
    const passos = [];
    for (const nome of passosPreconfigurados) {
        if (nome === 'commit') {
            passos.push({ rotulo: 'Preparar arquivos', argv: ['git', 'add', '.'] });
            passos.push({ rotulo: 'Commit da versão', argv: ['git', 'commit', '-m', 'chore: versão ' + versao] });
        } else if (definicoes[nome]) {
            passos.push(definicoes[nome]);
        }
    }
    return passos;
}

/** Executa os passos em ordem, parando no primeiro erro. */
async function executarPassos(raiz, passos, opcoes) {
    const opts = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const saidas = [];
    for (const passo of passos) {
        const texto = textoDoPasso(passo);
        if (typeof opts.aoReceberSaida === 'function') {
            opts.aoReceberSaida('$ ' + texto + '\n');
        }
        const resultado = passo.argv
            ? await executarGit(raiz, passo.argv.slice(1), opts)
            : await executarComandoTexto(raiz, passo.texto, opts);
        saidas.push({ passo: texto, codigo: resultado.codigo, saida: resultado.saida });
        if (resultado.codigo !== 0) {
            return {
                ok: false,
                saidas,
                erro: resultado.erro || ('Falhou: ' + texto + ' (código ' + resultado.codigo + ')'),
            };
        }
    }
    return { ok: true, saidas, erro: null };
}

/**
 * Publica uma tarefa da fila: executa os passos e, com sucesso, apaga
 * a tarefa; com falha, mantém marcada "falhou" com o erro anotado.
 */
async function publicarTarefa(raiz, contextoDir, id, opcoes) {
    const { tarefas } = filaGit.lerFila(contextoDir);
    const tarefa = tarefas.find((item) => item.id === id);
    if (!tarefa) {
        throw new Error('Tarefa ' + id + ' não encontrada na fila.');
    }
    const passos = passosDaTarefa(tarefa, opcoes);
    const resultado = await executarPassos(raiz, passos, opcoes);
    let aviso = null;
    if (resultado.ok) {
        filaGit.removerTarefa(contextoDir, id);
        const detalhe = String(opcoes && opcoes.mensagem ? opcoes.mensagem : tarefa.mensagem || '')
            .trim().slice(0, 200);
        aviso = gravador.registrarRastroUsuarioGerenciador(
            contextoDir,
            'Tarefa de git ' + id + ' (' + tarefa.tipo
                + (detalhe ? ': ' + detalhe : '')
                + ') concluída pelo usuário no Gerenciador.',
        );
    } else {
        filaGit.marcarFalha(contextoDir, id, resultado.erro);
    }
    return { ...resultado, tarefa, aviso };
}

/**
 * Aplica a sugestão de versão de uma tarefa: sobe o número onde a
 * pré-configuração indica e insere a entrada do CHANGELOG preparada.
 * Com sucesso apaga a tarefa; a sequência (commit/tag/push) continua
 * montável no terminal, respeitando a granularidade.
 */
function aplicarTarefaVersao(raiz, contextoDir, id, preconfiguracao, versaoEscolhida) {
    const { tarefas } = filaGit.lerFila(contextoDir);
    const tarefa = tarefas.find((item) => item.id === id);
    if (!tarefa) {
        throw new Error('Tarefa ' + id + ' não encontrada na fila.');
    }
    const versao = String(versaoEscolhida ?? tarefa.versaoSugerida ?? '').trim().replace(/^v/, '');
    if (!versionamento.interpretarVersao(versao)) {
        throw new Error('Versão inválida (esperado SemVer, ex.: 1.7.0): ' + versao);
    }
    try {
        const resultado = versionamento.aplicarVersao(
            raiz, preconfiguracao, versao, tarefa.changelog,
        );
        filaGit.removerTarefa(contextoDir, id);
        const aviso = gravador.registrarRastroUsuarioGerenciador(
            contextoDir,
            'Tarefa de git ' + id + ' (versao ' + versao
                + ') concluída pelo usuário no Gerenciador.',
        );
        return { ok: true, ...resultado, tarefa, aviso };
    } catch (erro) {
        filaGit.marcarFalha(contextoDir, id, erro.message);
        return { ok: false, erro: erro.message, tarefa };
    }
}

module.exports = {
    TIMEOUT_PADRAO,
    executarProcesso,
    executarGit,
    gitTexto,
    executarComandoTexto,
    interpretarStatusPorcelana,
    estadoGit,
    commitsDaVersao,
    diffGit,
    citar,
    textoDoPasso,
    textoDosPassos,
    ehDestrutivo,
    ARVORE_COMANDOS,
    arvoreParaTela,
    montarDaArvore,
    passosDaTarefa,
    sequenciaVersao,
    executarPassos,
    publicarTarefa,
    aplicarTarefaVersao,
};
