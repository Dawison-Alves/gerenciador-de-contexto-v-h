'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const eol = require('../nucleo/eol');
const leitor = require('../nucleo/leitor');
const gravador = require('../nucleo/gravador');
const filaGit = require('../nucleo/fila-git');
const coerencia = require('../nucleo/coerencia-contexto');
const configuracaoProjeto = require('../nucleo/configuracao-projeto');
const configuracaoAgente = require('../nucleo/configuracao-agente');
const modelo = require('../nucleo/modelo');
const padroes = require('../nucleo/padroes');
const versionamento = require('../nucleo/versionamento');
const git = require('../nucleo/git');
const preconfiguracoes = require('../nucleo/preconfiguracoes');

function temporaria(prefixo) {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

function limpar(pasta) {
    fs.rmSync(pasta, { recursive: true, force: true });
}

/** Sem `\r` duplicado e sem LF solto; com CRLF quando há mais de uma linha. */
function assertCrlf(texto, rotulo) {
    assert.equal(texto.includes('\r\r'), false, rotulo + ' com \\r duplicado');
    assert.equal(/(?<!\r)\n/.test(texto), false, rotulo + ' com LF solto');
    if (texto.includes('\n')) {
        assert.ok(texto.includes('\r\n'), rotulo + ' sem CRLF');
    }
}

function ler(raiz, ...partes) {
    return fs.readFileSync(path.join(raiz, ...partes), 'utf8');
}

const PENDENCIAS = [
    '# Pendências',
    '',
    '- Ativas: 2',
    '- ultimo_id: P-002',
    '',
    '## Ativas',
    '',
    '| ID | Pri | Status | Origem | Título | Dono | Motivo | Atualizado |',
    '|---|---:|---|---|---|---|---|---|',
    '| P-001 | 1 | pendente | manual | Um | | motivo | 2026-12-16 |',
    '| P-002 | 1 | parcial | manual | Dois | | motivo | 2026-12-16 |',
    '',
    '## Concluídas',
    '',
    '| ID | Pri | Título | Origem | Motivo | Evidência | Validado |',
    '|---|---:|---|---|---|---|---|',
    '|  |  |  |  |  |  |  |',
    '',
    '## Descartadas',
    '',
    '| ID | Pri | Título | Origem | Motivo | Data |',
    '|---|---:|---|---|---|---|',
    '|  |  |  |  |  |  |',
    '',
].join('\n');

function contextoComLog() {
    const raiz = temporaria('gerenciador-eol-rastro-');
    const contexto = path.join(raiz, 'contexto');
    fs.mkdirSync(contexto, { recursive: true });
    fs.writeFileSync(path.join(contexto, 'pendencias.md'), PENDENCIAS);
    fs.writeFileSync(path.join(contexto, 'log.md'), '# Log\n\n');
    return { raiz, contexto };
}

/* ---------- EOL: normalização e leitura ---------- */

test('eol: \\r\\r\\n colapsa num CRLF só, linha em branco real fica, idempotente', () => {
    const entrada = 'a\r\r\n\r\nb\nc\r\nd\re\r\n\r\n\r\nf';
    const esperado = 'a\r\n\r\nb\r\nc\r\nd\r\ne\r\n\r\n\r\nf';
    assert.equal(eol.normalizarParaCrlf(entrada), esperado);
    assert.equal(eol.normalizarParaCrlf(esperado), esperado);
    assert.deepEqual(eol.dividirLinhas('a\r\r\n\r\nb'), ['a', '', 'b']);
    assert.equal(eol.normalizarSeMarkdown('x.json', 'a\nb'), 'a\nb');
    assert.equal(eol.normalizarSeMarkdown('x.md', 'a\nb'), 'a\r\nb');
});

test('eol: leitura de tabela com \\r\\r\\n não inventa linha em branco', () => {
    const md = '## Ativas\r\r\n\r\r\n| ID | Status |\r\r\n|---|---|\r\r\n'
        + '| P-001 | pendente |\r\r\n| P-002 | parcial |\r\r\n';
    const tabelas = leitor.lerTabelas(md);
    assert.deepEqual(tabelas.ativas.map((linha) => linha.id), ['P-001', 'P-002']);
});

test('eol: gravador lê \\r\\r\\n/LF e grava CRLF sem duplicar nem perder linha', () => {
    const { raiz, contexto } = contextoComLog();
    try {
        const arquivo = path.join(contexto, 'pendencias.md');
        fs.writeFileSync(arquivo, PENDENCIAS.replace(/\n/g, '\r\r\n'));
        const resultado = gravador.alterarStatus(arquivo, 'P-001', 'analise', null);
        assert.equal(resultado.ativas, 2);
        const texto = ler(contexto, 'pendencias.md');
        assertCrlf(texto, 'pendencias.md');
        assert.equal(texto.includes('\r\n\r\n| P-001'), false);
        assert.match(texto, /\| P-001 \| 1 \| analise \|/);
        assert.equal(leitor.lerPendencias(arquivo).ativasDeclaradas, 2);
    } finally {
        limpar(raiz);
    }
});

test('eol: fila com \\r\\r\\n adiciona, marca falha e remove sempre em CRLF', () => {
    const contexto = temporaria('gerenciador-eol-fila-');
    try {
        assertCrlf(filaGit.paraCrlf('a\r\r\n\nb'), 'paraCrlf');
        filaGit.adicionarTarefa(contexto, {
            tipo: 'versao', versaoSugerida: '1.0.0', changelog: '- Um\r\r\n- Dois',
        });
        let texto = ler(contexto, 'fila-git.md');
        assertCrlf(texto, 'fila-git.md');
        assert.match(texto, /- Changelog: - Um\r\n {2}- Dois/);
        // Arquivo danificado à mão: a próxima escrita normaliza tudo.
        fs.writeFileSync(path.join(contexto, 'fila-git.md'), texto.replace(/\r\n/g, '\r\r\n'));
        assert.equal(filaGit.lerFila(contexto).tarefas.length, 1);
        filaGit.marcarFalha(contexto, 'G-001', 'push\r\r\nrecusado');
        texto = ler(contexto, 'fila-git.md');
        assertCrlf(texto, 'fila-git.md após falha');
        assert.match(texto, /- Status: falhou\r\n- Erro: push recusado/);
        filaGit.removerTarefa(contexto, 'G-001');
        assertCrlf(ler(contexto, 'fila-git.md'), 'fila-git.md após remover');
    } finally {
        limpar(contexto);
    }
});

test('eol: mapa, AGENTS gerenciado e AGENTS do agente saem em CRLF', () => {
    const mapa = ler(path.join(__dirname, '..', 'template', 'contexto'), 'mapa.md')
        .replace(/\r\n/g, '\n');
    assertCrlf(coerencia.mapaComFila(mapa.replace(/\n/g, '\r\r\n')), 'mapaComFila');
    assertCrlf(coerencia.mapaSemFila(mapa), 'mapaSemFila');
    assert.equal(coerencia.mapaSemFila(mapa).includes('fila-git'), false);

    const agentsLf = ler(path.join(__dirname, '..', 'template'), 'AGENTS-automatico.md')
        .replace(/\r\n/g, '\n');
    for (const modoAgente of ['manual', 'automatico']) {
        const montado = configuracaoProjeto.montarAgentsGerenciado(
            agentsLf.replace(/\n/g, '\r\r\n'), { modoAgente }, null);
        assertCrlf(montado, 'AGENTS gerenciado ' + modoAgente);
    }

    const raiz = temporaria('gerenciador-eol-agente-');
    try {
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), agentsLf);
        const aplicado = configuracaoAgente.aplicarAgents(raiz, {
            novosComandos: [{ nome: 'mostre o plano', descricao: 'Mostra o plano.' }],
        });
        assert.equal(aplicado.mudou, true);
        assertCrlf(ler(raiz, 'AGENTS.md'), 'AGENTS.md do agente');
    } finally {
        limpar(raiz);
    }
});

test('eol: instalar de template em LF/\\r\\r\\n entrega todo .md em CRLF', () => {
    const raiz = temporaria('gerenciador-eol-modelo-');
    try {
        const pastaModelo = path.join(raiz, 'template');
        fs.cpSync(path.join(__dirname, '..', 'template'), pastaModelo, { recursive: true });
        const converter = (pasta) => {
            for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
                const caminho = path.join(pasta, item.name);
                if (item.isDirectory()) {
                    converter(caminho);
                } else if (item.name.endsWith('.md')) {
                    fs.writeFileSync(caminho,
                        fs.readFileSync(caminho, 'utf8').replace(/\r\n/g, '\r\r\n'));
                }
            }
        };
        converter(pastaModelo);
        for (const modoAgente of ['manual', 'automatico']) {
            const destino = path.join(raiz, 'destino-' + modoAgente);
            fs.mkdirSync(destino, { recursive: true });
            modelo.instalarContexto(destino, { modoAgente, pastaModelo });
            const conferir = (pasta) => {
                for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
                    const caminho = path.join(pasta, item.name);
                    if (item.isDirectory()) {
                        conferir(caminho);
                    } else if (item.name.endsWith('.md')) {
                        assertCrlf(fs.readFileSync(caminho, 'utf8'),
                            modoAgente + '/' + path.relative(destino, caminho));
                    }
                }
            };
            conferir(destino);
        }
    } finally {
        limpar(raiz);
    }
});

test('eol: biblioteca de padrões e padrão aplicado saem em CRLF', () => {
    const raiz = temporaria('gerenciador-eol-padroes-');
    try {
        const biblioteca = path.join(raiz, 'biblioteca-padroes');
        padroes.criarPadrao(biblioteca, 'meu', '# Padrões\r\r\n\r\n## 1. Nomes\n\n- Um.\n');
        assertCrlf(ler(biblioteca, 'meu.md'), 'biblioteca/meu.md');
        padroes.adicionarItemPadrao(biblioteca, 'meu', '1. Nomes', 'Dois.');
        assertCrlf(ler(biblioteca, 'meu.md'), 'biblioteca/meu.md após item');
        padroes.renomearPadrao(biblioteca, 'meu', 'meu-novo');
        assertCrlf(ler(biblioteca, 'meu-novo.md'), 'biblioteca/meu-novo.md');
    } finally {
        limpar(raiz);
    }
});

test('eol: CHANGELOG e README em CRLF; JSON continua como está', () => {
    const raiz = temporaria('gerenciador-eol-versao-');
    try {
        fs.writeFileSync(path.join(raiz, 'package.json'),
            JSON.stringify({ name: 'app', version: '1.0.0' }, null, 2) + '\n');
        fs.writeFileSync(path.join(raiz, 'README.md'), '# App\n\n**Versão atual:** 1.0.0\n');
        fs.writeFileSync(path.join(raiz, 'CHANGELOG.md'),
            '# Log\r\r\n\r\r\n## 1.0.0 — 2026-12-10\r\r\n\r\r\n- Algo.\r\r\n');
        const preconf = {
            versaoOnde: [
                { arquivo: 'package.json', formato: 'json', campo: 'version' },
                { arquivo: 'README.md', formato: 'texto', padrao: '\\*\\*Versão atual:\\*\\* (\\d+\\.\\d+\\.\\d+)' },
                { arquivo: 'CHANGELOG.md', formato: 'changelog' },
            ],
        };
        versionamento.aplicarVersao(raiz, preconf, '1.1.0', '- Novo\r\r\n- Outro');
        assertCrlf(ler(raiz, 'CHANGELOG.md'), 'CHANGELOG.md');
        assertCrlf(ler(raiz, 'README.md'), 'README.md');
        assert.match(ler(raiz, 'CHANGELOG.md'), /## 1\.1\.0 — \d{4}-\d{2}-\d{2}\r\n\r\n- Novo\r\n- Outro/);
        const json = ler(raiz, 'package.json');
        assert.equal(json.includes('\r'), false);
        assert.equal(JSON.parse(json).version, '1.1.0');
    } finally {
        limpar(raiz);
    }
});

/* ---------- Fila não é trabalho da IA + git de leitura + rastro no AGENTS ---------- */

const OBRIGACOES_FILA = [
    /ler (também )?(inteiro )?`contexto\/fila-git\.md`/,
    /avisar tarefa (de git )?pendente/,
    /fila não vazia significa git pendente/,
    /lê este arquivo inteiro e\s*>?\s*avisa/,
    /No início de sessão no modo manual, o agente lê/,
];

function assertSemObrigacaoFila(texto, rotulo) {
    for (const padrao of OBRIGACOES_FILA) {
        assert.equal(padrao.test(texto), false, rotulo + ' ainda obriga a conferir a fila: ' + padrao);
    }
}

test('textos: templates e gerados sem obrigação de conferir a fila, com a regra', () => {
    const template = path.join(__dirname, '..', 'template');
    const manual = ler(template, 'AGENTS-manual.md');
    const automatico = ler(template, 'AGENTS-automatico.md');
    const filaTemplate = ler(template, 'contexto', 'fila-git.md');
    const filaGerada = filaGit.cabecalhoFila(filaGit.tiposPermitidos('pre-alfa', 'tag'));
    const permissoesManual = configuracaoProjeto.textoPermissoesGit({ modoAgente: 'manual' }, null);
    const permissoesAuto = configuracaoProjeto.textoPermissoesGit({ modoAgente: 'automatico' }, null);
    const checkpointManual = configuracaoProjeto.textoCheckpointGit({ modoAgente: 'manual' });
    const checkpointAuto = configuracaoProjeto.textoCheckpointGit({ modoAgente: 'automatico' });

    for (const [rotulo, texto] of [
        ['AGENTS-manual', manual], ['AGENTS-automatico', automatico],
        ['fila template', filaTemplate], ['fila gerada', filaGerada],
        ['permissões manual', permissoesManual], ['permissões automático', permissoesAuto],
        ['checkpoint manual', checkpointManual], ['checkpoint automático', checkpointAuto],
    ]) {
        assertSemObrigacaoFila(texto, rotulo);
    }
    // A regra clara mora nas Permissões do manual, no cabeçalho da fila
    // (template e gerado) — e em nenhum lugar do automático.
    for (const texto of [manual, filaTemplate, filaGerada, permissoesManual]) {
        assert.match(texto.replace(/\r\n/g, '\n'),
            /caixa de\s*>?\s*tarefas do usuário, não trabalho da IA/);
        assert.match(texto, /não confere a fila/);
        assert.match(texto, /não cobra status/);
    }
    assert.equal(automatico.includes('fila-git'), false);
    assert.equal(permissoesAuto.includes('fila-git'), false);
    assert.equal(checkpointAuto.includes('fila-git'), false);
});

test('textos: git de leitura nos dois modos, uma vez só, template e gerado alinhados', () => {
    const template = path.join(__dirname, '..', 'template');
    for (const modoAgente of ['manual', 'automatico']) {
        const textoTemplate = ler(template, 'AGENTS-' + modoAgente + '.md');
        assert.equal((textoTemplate.match(/Git de leitura/g) || []).length, 1, modoAgente);
        assert.match(textoTemplate, /Git de leitura.*\(`status`\/`diff`\/`log`\): permitido/);
        // Aplicar a configuração (reescreve Permissões/checkpoint) não
        // duplica nem apaga a permissão de leitura.
        const montado = configuracaoProjeto.montarAgentsGerenciado(
            textoTemplate, { modoAgente }, null);
        assert.equal((montado.match(/Git de leitura/g) || []).length, 1, modoAgente + ' gerado');
        assertSemObrigacaoFila(montado, 'AGENTS gerado ' + modoAgente);
    }
});

test('textos: rastro do usuário no Gerenciador não é inconsistência (dois templates)', () => {
    const template = path.join(__dirname, '..', 'template');
    for (const modoAgente of ['manual', 'automatico']) {
        const texto = ler(template, 'AGENTS-' + modoAgente + '.md').replace(/\r\n/g, '\n');
        assert.equal(
            (texto.match(/feita pelo usuário no Gerenciador/g) || []).length, 1, modoAgente);
        assert.match(texto, /aprovação\/conclusão dele/);
        assert.match(texto, /não é inconsistência nem pendente\/esperando aprovação/);
        assert.match(texto, /não questionar/);
        assert.match(texto, /no checkpoint, só incorporar o fato ao estado/);
        // Sobrevive à reescrita gerenciada de Permissões/checkpoint.
        const montado = configuracaoProjeto.montarAgentsGerenciado(
            texto, { modoAgente }, null);
        assert.equal(
            (montado.match(/feita pelo usuário no Gerenciador/g) || []).length, 1,
            modoAgente + ' gerado');
    }
});

/* ---------- Rastro no log ---------- */

test('rastro: concluir e descartar pendência registra no log pelo usuário', () => {
    const { raiz, contexto } = contextoComLog();
    try {
        const arquivo = path.join(contexto, 'pendencias.md');
        const concluido = gravador.alterarStatus(arquivo, 'P-001', 'concluido', null);
        assert.equal(concluido.aviso, null);
        assert.equal(concluido.ativas, 1);
        let log = leitor.lerLog(path.join(contexto, 'log.md'));
        assert.match(log.entradas[0].texto,
            /^Pendência P-001 concluída pelo usuário no Gerenciador\.$/);
        assert.match(log.entradas[0].data, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);

        const descartado = gravador.editarPendencia(contexto, 'P-002', {
            status: 'descartado', confirmacaoHumana: true,
        });
        assert.equal(descartado.aviso, null);
        assert.equal(descartado.ativas, 0);
        log = leitor.lerLog(path.join(contexto, 'log.md'));
        assert.match(log.entradas[0].texto,
            /^Pendência P-002 descartada pelo usuário no Gerenciador\.$/);
        assert.equal(log.total, 2);
        assertCrlf(ler(contexto, 'log.md'), 'log.md');
        assert.equal(leitor.lerPendencias(arquivo).ativasDeclaradas, 0);
    } finally {
        limpar(raiz);
    }
});

test('rastro: log falhando não desfaz a conclusão, devolve aviso', () => {
    const { raiz, contexto } = contextoComLog();
    try {
        fs.rmSync(path.join(contexto, 'log.md'));
        const arquivo = path.join(contexto, 'pendencias.md');
        const resultado = gravador.alterarStatus(arquivo, 'P-001', 'concluido', null);
        assert.equal(resultado.alterado, true);
        assert.equal(resultado.movidoPara, 'Concluídas');
        assert.match(resultado.aviso, /registro no log falhou/);
        assert.equal(leitor.lerPendencias(arquivo).concluidas.length, 1);
    } finally {
        limpar(raiz);
    }
});

test('rastro: publicar tarefa e aplicar versão registram no log; sem log, aviso', async () => {
    const raiz = temporaria('gerenciador-rastro-git-');
    const contexto = path.join(raiz, 'contexto');
    const gitSync = (argumentos) => execFileSync('git', argumentos, { cwd: raiz, encoding: 'utf8' });
    try {
        gitSync(['init', '-q']);
        gitSync(['config', 'user.email', 'teste@exemplo.local']);
        gitSync(['config', 'user.name', 'Teste']);
        fs.mkdirSync(contexto, { recursive: true });
        fs.writeFileSync(path.join(contexto, 'pendencias.md'), '# Pendências\n');
        fs.writeFileSync(path.join(contexto, 'log.md'), '# Log\n\n');
        fs.writeFileSync(path.join(raiz, 'arquivo.txt'), 'um\n');
        gitSync(['add', '.']);
        gitSync(['commit', '-q', '-m', 'feat: começo']);

        fs.writeFileSync(path.join(raiz, 'novo.txt'), 'novo\n');
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit', mensagem: 'feat: arquivo novo', arquivos: ['novo.txt'],
        });
        const publicado = await git.publicarTarefa(raiz, contexto, 'G-001');
        assert.equal(publicado.ok, true);
        assert.equal(publicado.aviso, null);
        let log = leitor.lerLog(path.join(contexto, 'log.md'));
        assert.match(log.entradas[0].texto,
            /^Tarefa de git G-001 \(commit: feat: arquivo novo\) concluída pelo usuário no Gerenciador\.$/);

        fs.writeFileSync(path.join(raiz, 'composer.json'),
            JSON.stringify({ name: 'app', version: '0.1.0' }, null, 2) + '\n');
        filaGit.adicionarTarefa(contexto, {
            tipo: 'versao', versaoSugerida: '0.2.0', changelog: '- Arquivo novo.',
        });
        const aplicada = git.aplicarTarefaVersao(
            raiz, contexto, 'G-001', preconfiguracoes.lerPreconfiguracao('laravel'));
        assert.equal(aplicada.ok, true);
        assert.equal(aplicada.aviso, null);
        log = leitor.lerLog(path.join(contexto, 'log.md'));
        assert.match(log.entradas[0].texto,
            /^Tarefa de git G-001 \(versao 0\.2\.0\) concluída pelo usuário no Gerenciador\.$/);
        assertCrlf(ler(raiz, 'CHANGELOG.md'), 'CHANGELOG.md');

        // Sem log.md: publica mesmo assim, tarefa sai da fila, aviso volta.
        fs.rmSync(path.join(contexto, 'log.md'));
        fs.writeFileSync(path.join(raiz, 'outro.txt'), 'outro\n');
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit', mensagem: 'feat: outro', arquivos: ['outro.txt'],
        });
        const semLog = await git.publicarTarefa(raiz, contexto, 'G-001');
        assert.equal(semLog.ok, true);
        assert.match(semLog.aviso, /registro no log falhou/);
        assert.deepEqual(filaGit.lerFila(contexto).tarefas, []);
    } finally {
        limpar(raiz);
    }
});

test('rastro: exclusão de tarefa pela tela registra no log só se remover', () => {
    const main = ler(path.join(__dirname, '..', 'electron'), 'main.js');
    const trecho = main.slice(main.indexOf("ipcMain.handle('painel:gitExcluirTarefa'"));
    assert.match(trecho, /const removeu = filaGit\.removerTarefa/);
    assert.match(trecho, /const aviso = removeu\s*\? gravador\.registrarRastroUsuarioGerenciador/);
    assert.match(trecho, /excluída pelo usuário no Gerenciador/);
    assert.match(trecho, /dados: \{ removeu, aviso \}/);
});
