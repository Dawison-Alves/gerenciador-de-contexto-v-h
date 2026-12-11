'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const filaGit = require('../nucleo/fila-git');
const preconfiguracoes = require('../nucleo/preconfiguracoes');
const configuracaoProjeto = require('../nucleo/configuracao-projeto');
const versionamento = require('../nucleo/versionamento');
const git = require('../nucleo/git');

function limpar(raiz) {
    fs.rmSync(raiz, { recursive: true, force: true });
}

function pastaTemporaria(prefixo) {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

function gitSync(raiz, argumentos) {
    return execFileSync('git', argumentos, { cwd: raiz, encoding: 'utf8' });
}

function criarRepositorio() {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-git-');
    gitSync(raiz, ['init', '-q']);
    gitSync(raiz, ['config', 'user.email', 'teste@exemplo.local']);
    gitSync(raiz, ['config', 'user.name', 'Teste']);
    fs.mkdirSync(path.join(raiz, 'contexto'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'contexto', 'pendencias.md'), '# Pendências\n');
    fs.writeFileSync(path.join(raiz, 'arquivo.txt'), 'um\n');
    gitSync(raiz, ['add', '.']);
    gitSync(raiz, ['commit', '-q', '-m', 'feat: começo']);
    return raiz;
}

/* ---------- Pré-configurações ---------- */

test('preconfiguracoes: tipos iniciais existem e são arquivos (1.7.0)', () => {
    const { tipos, erros } = preconfiguracoes.listarPreconfiguracoes();
    assert.deepEqual(erros, []);
    const ids = tipos.map((tipo) => tipo.id);
    for (const esperado of ['laravel', 'electron', 'unity', 'android-studio', 'generico']) {
        assert.equal(ids.includes(esperado), true, esperado);
    }
    const laravel = preconfiguracoes.lerPreconfiguracao('laravel');
    assert.equal(laravel.publicar, 'tag'); // sem instalador, sem release
    const electron = preconfiguracoes.lerPreconfiguracao('electron');
    assert.equal(electron.publicar, 'tag-release');
    assert.equal(electron.versaoOnde[0].arquivo, 'package.json');
    // Genérico por último no dropdown.
    assert.equal(tipos[tipos.length - 1].id, 'generico');
});

test('preconfiguracoes: arquivo inválido é ignorado com erro, tipo novo é arquivo novo', () => {
    const pasta = pastaTemporaria('gerenciador-contexto-vh-preconf-');
    try {
        fs.writeFileSync(path.join(pasta, 'meu-tipo.json'), JSON.stringify({
            id: 'meu-tipo', nome: 'Meu Tipo', publicar: 'tag',
            versaoOnde: [{ arquivo: 'versao.txt', formato: 'texto', padrao: '(\\d+\\.\\d+\\.\\d+)' }],
        }));
        fs.writeFileSync(path.join(pasta, 'quebrado.json'), '{ inválido');
        const { tipos, erros } = preconfiguracoes.listarPreconfiguracoes(pasta);
        assert.deepEqual(tipos.map((tipo) => tipo.id), ['meu-tipo']);
        assert.equal(erros.length, 1);
        assert.equal(erros[0].arquivo, 'quebrado.json');
    } finally {
        limpar(pasta);
    }
});

/* ---------- Fila do git ---------- */

test('fila: interpretar, serializar e reler (markdown com ID estável)', () => {
    const texto = [
        '# Fila do git',
        '',
        '## G-001 — commit',
        '- Status: preparada',
        '- Mensagem: feat: seletor de projetos',
        '- Arquivos: tela/painel.js, tela/index.html',
        '',
        '## G-002 — versao',
        '- Status: preparada',
        '- Versão sugerida: 1.7.0',
        '- Motivo: MINOR (função nova)',
        '- Changelog: - Área do git nova.',
        '  - Tela de configuração do projeto.',
        '',
    ].join('\n');
    const tarefas = filaGit.interpretarFila(texto);
    assert.equal(tarefas.length, 2);
    assert.equal(tarefas[0].tipo, 'commit');
    assert.deepEqual(tarefas[0].arquivos, ['tela/painel.js', 'tela/index.html']);
    assert.equal(tarefas[1].versaoSugerida, '1.7.0');
    assert.match(tarefas[1].changelog, /Área do git nova\.\n- Tela de configuração/);
    // Ida e volta sem perder nada.
    assert.deepEqual(filaGit.interpretarFila(filaGit.serializarFila(tarefas)), tarefas);
    assert.equal(filaGit.proximoId(tarefas), 'G-003');
    assert.equal(filaGit.contarEsperando(tarefas), 2);
});

test('fila: adicionar, marcar falha e remover no arquivo do contexto', () => {
    const contexto = pastaTemporaria('gerenciador-contexto-vh-fila-');
    try {
        assert.deepEqual(filaGit.lerFila(contexto).tarefas, []); // sem arquivo = vazia
        const tarefa = filaGit.adicionarTarefa(contexto, {
            tipo: 'commit + push', mensagem: 'fix: algo', arquivos: ['a.js'],
        });
        assert.equal(tarefa.id, 'G-001');
        assert.equal(tarefa.tipo, 'commit+push');
        assert.equal(fs.existsSync(path.join(contexto, 'fila-git.md')), true);
        assert.equal(filaGit.marcarFalha(contexto, 'G-001', 'push recusado'), true);
        const relida = filaGit.lerFila(contexto).tarefas[0];
        assert.equal(relida.status, 'falhou');
        assert.equal(relida.erro, 'push recusado');
        assert.equal(filaGit.removerTarefa(contexto, 'G-001'), true);
        assert.deepEqual(filaGit.lerFila(contexto).tarefas, []);
        assert.equal(filaGit.removerTarefa(contexto, 'G-999'), false);
    } finally {
        limpar(contexto);
    }
});

/* ---------- Versionamento SemVer ---------- */

test('versionamento: SemVer de mercado (quebra, função, correção, 0.x, estágios)', () => {
    assert.equal(versionamento.proximaVersao('1.6.1', 'funcao', 'estavel'), '1.7.0');
    assert.equal(versionamento.proximaVersao('1.7.0', 'correcao', 'estavel'), '1.7.1');
    assert.equal(versionamento.proximaVersao('1.7.1', 'quebra', 'estavel'), '2.0.0');
    // Em 0.x a quebra sobe o MINOR, não o MAJOR.
    assert.equal(versionamento.proximaVersao('0.3.2', 'quebra', 'alfa'), '0.4.0-alpha.1');
    assert.equal(versionamento.proximaVersao('0.1.0-alpha.1', 'correcao', 'alfa'), '0.1.1-alpha.1');
    assert.equal(versionamento.proximaVersao('0.9.0-beta.2', 'correcao', 'beta'), '0.9.1-beta.1');
    assert.equal(versionamento.compararVersoes('1.6.1', '0.6.1'), 1); // número publicado não volta
    assert.equal(versionamento.compararVersoes('1.0.0-alpha.1', '1.0.0'), -1);
    assert.equal(versionamento.interpretarVersao('v1.7.0').texto, '1.7.0');
    assert.equal(versionamento.interpretarVersao('banana'), null);
});

test('versionamento: sugestão a partir de feat:/fix:/quebra', () => {
    const sugestao = versionamento.sugerirVersao('1.6.1', [
        'feat: área do git', 'fix: selo', 'docs: readme',
    ], 'estavel');
    assert.equal(sugestao.versao, '1.7.0');
    assert.match(sugestao.motivo, /MINOR/);
    const quebra = versionamento.sugerirVersao('1.7.0', ['feat!: formato novo'], 'estavel');
    assert.equal(quebra.versao, '2.0.0');
    const correcao = versionamento.sugerirVersao('1.7.0', ['fix: um', 'fix: dois'], 'estavel');
    assert.equal(correcao.versao, '1.7.1');
});

test('versionamento: ler onde mora, consistência e aplicar (electron)', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-versao-');
    try {
        fs.writeFileSync(path.join(raiz, 'package.json'),
            JSON.stringify({ name: 'app', version: '1.6.1' }, null, 2) + '\n');
        fs.writeFileSync(path.join(raiz, 'README.md'), '# App\n\n**Versão atual:** 1.5.0\n');
        fs.writeFileSync(path.join(raiz, 'CHANGELOG.md'), '# Log\n\n## 1.6.1 — 2026-12-10\n\n- Algo.\n');
        const preconf = preconfiguracoes.lerPreconfiguracao('electron');
        const leitura = versionamento.lerVersaoProjeto(raiz, preconf);
        assert.equal(leitura.atual, '1.6.1');
        assert.equal(leitura.consistente, false); // README ficou para trás
        assert.deepEqual(leitura.divergentes.map((item) => item.arquivo), ['README.md']);

        const aplicada = versionamento.aplicarVersao(raiz, preconf, '1.7.0', '- Área do git.');
        assert.deepEqual(aplicada.alterados.sort(), ['CHANGELOG.md', 'README.md', 'package.json']);
        const depois = versionamento.lerVersaoProjeto(raiz, preconf);
        assert.equal(depois.atual, '1.7.0');
        assert.equal(depois.consistente, true);
        assert.match(fs.readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8'),
            /## 1\.7\.0 — \d{4}-\d{2}-\d{2}\n\n- Área do git\./);
        // Aplicar de novo não duplica a entrada.
        versionamento.aplicarVersao(raiz, preconf, '1.7.0', '- Área do git.');
        const changelog = fs.readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8');
        assert.equal(changelog.match(/## 1\.7\.0/g).length, 1);
    } finally {
        limpar(raiz);
    }
});

/* ---------- Configuração do projeto ---------- */

test('configuração: salvar por projeto com granularidade, formato versionado', () => {
    const dadosDir = pastaTemporaria('gerenciador-contexto-vh-config-');
    try {
        const padrao = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir, '/projetos/imob');
        assert.equal(padrao.tipo, 'generico');
        assert.equal(padrao.granularidade.commit, 'manual');

        configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir, '/projetos/imob', {
            tipo: 'laravel',
            estagio: 'pre-alfa',
            granularidade: { commit: 'automatico', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
            comandosSalvos: [{ nome: 'status curto', comando: 'git status --short' }],
        });
        const lida = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir, '/projetos/imob');
        assert.equal(lida.tipo, 'laravel');
        assert.equal(lida.estagio, 'pre-alfa');
        assert.equal(lida.granularidade.commit, 'automatico');
        assert.equal(lida.granularidade.push, 'manual');
        assert.deepEqual(lida.comandosSalvos, [{ nome: 'status curto', comando: 'git status --short' }]);
        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'configuracao-projetos.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
    } finally {
        limpar(dadosDir);
    }
});

test('configuração: reescreve só a seção gerenciada do AGENTS.md, preservando o resto', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-agents-');
    try {
        const original = '# Meu projeto\n\nRegra do usuário que não pode sumir.\n';
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), original);
        const config = {
            tipo: 'laravel', estagio: 'alfa',
            granularidade: { commit: 'automatico', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
        };
        configuracaoProjeto.reescreverAgents(raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'));
        let texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.match(texto, /Regra do usuário que não pode sumir\./);
        assert.match(texto, /Tipo de projeto: Laravel\. Estágio do produto: Alfa\./);
        assert.match(texto, /commit: automático/);
        assert.match(texto, /git push: manual/);
        assert.match(texto, /contexto\/fila-git\.md/);

        // Salvar de novo substitui a seção, sem duplicar nem tocar no resto.
        config.granularidade.commit = 'manual';
        configuracaoProjeto.reescreverAgents(raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'));
        texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.equal(texto.match(/gerenciador:inicio/g).length, 1);
        assert.match(texto, /commit: manual/);
        assert.match(texto, /Regra do usuário que não pode sumir\./);
    } finally {
        limpar(raiz);
    }
});

/* ---------- Comandos e tarefas ---------- */

test('comandos: árvore monta variações e destrutivo pede confirmação', () => {
    const arvore = git.arvoreParaTela();
    assert.equal(arvore.some((categoria) => categoria.id === 'preparar'), true);
    const arquivo = git.montarDaArvore('preparar', 'add', 'arquivo', { arquivo: 'tela/painel.js' });
    assert.equal(arquivo.texto, 'git add -- tela/painel.js');
    const tudo = git.montarDaArvore('preparar', 'add', 'tudo', {});
    assert.equal(tudo.texto, 'git add .');
    const commit = git.montarDaArvore('registrar', 'commit', 'mensagem', { mensagem: 'feat: algo novo' });
    assert.equal(commit.texto, 'git commit -m "feat: algo novo"');
    assert.throws(() => git.montarDaArvore('registrar', 'commit', 'mensagem', { mensagem: ' ' }),
        /mensagem do commit/);
    assert.equal(git.ehDestrutivo('git push --force'), true);
    assert.equal(git.ehDestrutivo('git reset --hard HEAD~1'), true);
    assert.equal(git.ehDestrutivo('git push'), false);
    assert.equal(git.ehDestrutivo('git commit -m "fix: x"'), false);
});

test('comandos: passos da tarefa e sequência de versão por tipo', () => {
    const passos = git.passosDaTarefa({
        id: 'G-001', tipo: 'commit+push', mensagem: 'feat: x', arquivos: ['a.js'],
    });
    assert.deepEqual(passos.map((passo) => passo.argv.join(' ')), [
        'git add -- a.js', 'git commit -m feat: x', 'git push',
    ]);
    const laravel = preconfiguracoes.lerPreconfiguracao('laravel');
    const sequencia = git.sequenciaVersao(laravel, '0.2.0');
    const rotulos = sequencia.map((passo) => passo.rotulo);
    assert.deepEqual(rotulos, [
        'Subir o número', 'Entrada no CHANGELOG', 'Preparar arquivos',
        'Commit da versão', 'Tag v0.2.0', 'Push', 'Push da tag',
    ]);
});

test('git: estado do repositório, publicar tarefa e aplicar versão', async () => {
    const raiz = criarRepositorio();
    const contexto = path.join(raiz, 'contexto');
    try {
        gitSync(raiz, ['tag', '-a', 'v0.1.0', '-m', 'Versão 0.1.0']);
        fs.writeFileSync(path.join(raiz, 'novo.txt'), 'novo\n');
        let estado = await git.estadoGit(raiz);
        assert.equal(estado.ehRepositorio, true);
        assert.equal(estado.ultimaTag, 'v0.1.0');
        assert.equal(estado.naoCommitados, 1);
        assert.equal(estado.push.temRemoto, false);

        // Publicar a tarefa de commit: executa e apaga da fila.
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit', mensagem: 'feat: arquivo novo', arquivos: ['novo.txt'],
        });
        const publicado = await git.publicarTarefa(raiz, contexto, 'G-001');
        assert.equal(publicado.ok, true);
        assert.deepEqual(filaGit.lerFila(contexto).tarefas, []);
        estado = await git.estadoGit(raiz);
        assert.equal(estado.commitsDesdeTag, 1);
        assert.deepEqual(estado.mensagensDesdeTag, ['feat: arquivo novo']);

        // Tarefa que falha fica marcada com o erro.
        filaGit.adicionarTarefa(contexto, { tipo: 'commit', mensagem: 'fix: nada', arquivos: ['inexistente.txt'] });
        const falhou = await git.publicarTarefa(raiz, contexto, 'G-001');
        assert.equal(falhou.ok, false);
        assert.equal(filaGit.lerFila(contexto).tarefas[0].status, 'falhou');

        // Sugestão de versão: aplica número + changelog e apaga a tarefa.
        fs.writeFileSync(path.join(raiz, 'composer.json'),
            JSON.stringify({ name: 'app', version: '0.1.0' }, null, 2) + '\n');
        filaGit.adicionarTarefa(contexto, {
            tipo: 'versao', versaoSugerida: '0.2.0-alpha.1',
            motivo: 'MINOR (função nova)', changelog: '- Arquivo novo.',
        });
        const aplicada = git.aplicarTarefaVersao(
            raiz, contexto, 'G-002', preconfiguracoes.lerPreconfiguracao('laravel'));
        assert.equal(aplicada.ok, true);
        assert.equal(JSON.parse(fs.readFileSync(path.join(raiz, 'composer.json'), 'utf8')).version,
            '0.2.0-alpha.1');
        assert.match(fs.readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8'), /## 0\.2\.0-alpha\.1/);

        const commits = await git.commitsDaVersao(raiz, 'HEAD', 'v0.1.0');
        assert.equal(commits[0].mensagem, 'feat: arquivo novo');
        const diff = await git.diffGit(raiz, { commit: commits[0].hash });
        assert.match(diff.texto, /arquivo novo/);
    } finally {
        limpar(raiz);
    }
});

test('git: pasta sem repositório não quebra o estado', async () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-semgit-');
    try {
        const estado = await git.estadoGit(raiz);
        assert.equal(estado.ehRepositorio, false);
    } finally {
        limpar(raiz);
    }
});

test('1.8.1: salvar configuração sem AGENTS.md não cria arquivo órfão', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-sem-agents-');
    try {
        const config = {
            tipo: 'laravel', estagio: 'pre-alfa',
            granularidade: { commit: 'manual', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
        };
        const resultado = configuracaoProjeto.reescreverAgents(
            raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        assert.equal(resultado.aplicada, false);
        assert.equal(resultado.motivo, 'sem-agents');
        assert.equal(fs.existsSync(path.join(raiz, 'AGENTS.md')), false);

        // AGENTS vazio também não vira só a seção gerenciada.
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), '');
        const vazio = configuracaoProjeto.reescreverAgents(
            raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        assert.equal(vazio.aplicada, false);
        assert.equal(fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8'), '');
    } finally {
        limpar(raiz);
    }
});

test('1.8.1: seção gerenciada mora em Comandos e não toca o Funcionamento', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-agents-areas-');
    try {
        const template = fs.readFileSync(
            path.join(__dirname, '..', 'modelo-contexto', 'AGENTS.md'), 'utf8',
        ).replace(/\r\n/g, '\n');
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), template);
        const funcionamento = (texto) => texto.slice(texto.indexOf('# Funcionamento do contexto'));
        const config = {
            tipo: 'laravel', estagio: 'alfa',
            granularidade: { commit: 'manual', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
        };
        const resultado = configuracaoProjeto.reescreverAgents(
            raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        assert.equal(resultado.aplicada, true);
        let texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        // A seção entrou antes do Funcionamento (área de Comandos) e o
        // trecho do Funcionamento ficou byte a byte igual.
        assert.equal(texto.indexOf('gerenciador:inicio') < texto.indexOf('# Funcionamento do contexto'), true);
        assert.equal(texto.indexOf('gerenciador:inicio') > texto.indexOf('# Comandos'), true);
        assert.equal(funcionamento(texto), funcionamento(template));
        // Fora a seção gerenciada, o arquivo é o template intacto.
        const semSecao = texto.replace(
            /<!-- gerenciador:inicio[\s\S]*?<!-- gerenciador:fim git-e-versionamento -->\n\n/,
            '',
        );
        assert.equal(semSecao, template);

        // Salvar de novo substitui no mesmo lugar, sem duplicar.
        config.granularidade.commit = 'automatico';
        configuracaoProjeto.reescreverAgents(raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'));
        texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.equal(texto.match(/gerenciador:inicio/g).length, 1);
        assert.match(texto, /commit: automático/);
        assert.equal(funcionamento(texto), funcionamento(template));
    } finally {
        limpar(raiz);
    }
});
