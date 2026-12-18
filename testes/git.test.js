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
const coerencia = require('../nucleo/coerencia-contexto');
const modelo = require('../nucleo/modelo');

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
            /## 1\.7\.0 — \d{4}-\d{2}-\d{2}\r\n\r\n- Área do git\./);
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
        assert.equal(padrao.modoAgente, 'automatico'); // padrão de hoje (1.8.2)
        assert.equal(padrao.granularidade.commit, 'automatico');

        configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir, '/projetos/imob', {
            tipo: 'laravel',
            estagio: 'pre-alfa',
            granularidade: { commit: 'automatico', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
            comandosSalvos: [{ nome: 'status curto', comando: 'git status --short' }],
        });
        const lida = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir, '/projetos/imob');
        assert.equal(lida.tipo, 'laravel');
        assert.equal(lida.estagio, 'pre-alfa');
        // Granularidade mista salva migra para Manual (1.8.3): qualquer
        // operação manual preserva a fila, lado seguro.
        assert.equal(lida.modoAgente, 'manual');
        assert.equal(lida.granularidade.commit, 'manual');
        assert.equal(lida.granularidade.push, 'manual');
        assert.deepEqual(lida.comandosSalvos, [{ nome: 'status curto', comando: 'git status --short' }]);
        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'configuracao-projetos.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
    } finally {
        limpar(dadosDir);
    }
});

test('configuração: reescreve Permissões e checkpoint conforme o modo, sem seção separada', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-agents-');
    try {
        const original = '# Meu projeto\n\nRegra do usuário que não pode sumir.\n';
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), original);
        const config = { tipo: 'laravel', estagio: 'alfa', modoAgente: 'manual' };
        configuracaoProjeto.reescreverAgents(raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'));
        let texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.match(texto, /Regra do usuário que não pode sumir\./);
        assert.match(texto, /## Permissões/);
        assert.match(texto, /o agente não executa git/);
        assert.match(texto, /tipo de projeto Laravel; estágio Alfa; modo do agente Manual/);
        assert.match(texto, /cada alteração vira uma tarefa de commit na fila/);
        assert.equal(texto.includes('Git e versionamento (configurado'), false);
        assert.equal(texto.includes('git-e-versionamento'), false);

        // Voltar para Automático restaura os textos automáticos, sem
        // duplicar marcadores nem tocar no resto.
        configuracaoProjeto.reescreverAgents(
            raiz, { ...config, modoAgente: 'automatico' },
            preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.match(texto, /o agente controla o repositório/);
        assert.match(texto, /cada alteração é um commit/);
        assert.equal(texto.includes('fila-git'), false);
        assert.equal(texto.match(/gerenciador:inicio permissoes-git/g).length, 1);
        assert.equal(texto.match(/gerenciador:inicio checkpoint-git/g).length, 1);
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

test('1.8.3: Permissões e checkpoint por modo, sem seção separada, Funcionamento intacto', () => {
    const raiz = pastaTemporaria('gerenciador-contexto-vh-agents-areas-');
    try {
        const template = fs.readFileSync(
            path.join(__dirname, '..', 'template', 'AGENTS-automatico.md'), 'utf8',
        ).replace(/\r\n/g, '\n');
        // Projeto antigo: Autorização, Protocolos e a seção gerenciada
        // da 1.8.2 convivendo com os textos automáticos (a contradição).
        const antigo = template
            .replace('## Permissões', '## Autorização (regra central)')
            .replace('\n**Início de sessão (automático):**', '\n## Protocolos\n**Início de sessão (automático):**')
            .replace('# Funcionamento do contexto',
                '<!-- gerenciador:inicio git-e-versionamento -->\n'
                + '## Git e versionamento (configurado pelo Gerenciador de Contexto)\n\n'
                + '- Fila do git: `contexto/fila-git.md`.\n'
                + '<!-- gerenciador:fim git-e-versionamento -->\n\n'
                + '# Funcionamento do contexto');
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), antigo);
        const funcionamento = (texto) => texto.replace(/\r\n/g, '\n')
            .slice(texto.replace(/\r\n/g, '\n').indexOf('# Funcionamento do contexto'));
        const config = { tipo: 'laravel', estagio: 'alfa', modoAgente: 'manual' };
        const resultado = configuracaoProjeto.reescreverAgents(
            raiz, config, preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        assert.equal(resultado.aplicada, true);
        let texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        // Seção antiga removida; Autorização virou Permissões; os dois
        // lugares dizem Manual, sem contradição.
        assert.equal(texto.includes('git-e-versionamento'), false);
        assert.equal(texto.includes('## Git e versionamento'), false);
        assert.equal(texto.includes('## Permissões'), true);
        assert.equal(texto.includes('## Autorização'), false);
        assert.match(texto, /o agente não executa git/);
        assert.equal(texto.includes('controla o repositório'), false);
        assert.match(texto, /cada alteração vira uma tarefa de commit na fila/);
        assert.match(texto, /fecha a última tarefa\r\ncomo `commit\+push`/);
        // O resto das Permissões e o Funcionamento ficam byte a byte.
        assert.match(texto, /migrations\/banco, instalar ou/);
        assert.equal(funcionamento(texto), funcionamento(template));

        // Idempotente e restaurável: Automático volta aos textos
        // automáticos, sem resíduo de fila.
        configuracaoProjeto.reescreverAgents(
            raiz, { ...config, modoAgente: 'automatico' },
            preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        texto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.match(texto, /o agente controla o repositório/);
        assert.match(texto, /cada alteração é um commit/);
        assert.equal(texto.includes('fila-git'), false);
        assert.equal(funcionamento(texto), funcionamento(template));
        const deNovo = configuracaoProjeto.montarAgentsGerenciado(
            texto, { ...config, modoAgente: 'automatico' },
            preconfiguracoes.lerPreconfiguracao('laravel'),
        );
        assert.equal(deNovo, texto);
    } finally {
        limpar(raiz);
    }
});

/* ---------- 1.8.2: modo de agente, coerência e bug da fila ---------- */

function criarProjetoComContexto() {
    // Projeto aplicado a partir do template completo, no modo
    // automático (o padrão): AGENTS automático, sem fila, mapa sem
    // resíduo dela.
    const raiz = pastaTemporaria('gerenciador-contexto-vh-coerencia-');
    modelo.instalarContexto(raiz, { modoAgente: 'automatico' });
    return raiz;
}

test('1.8.3: modo só Automático/Manual — padrão e migração do Personalizado', () => {
    const dadosDir = pastaTemporaria('gerenciador-contexto-vh-modo-');
    try {
        // Projeto novo/nunca configurado: Automático, tudo automático.
        const novo = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir, '/projetos/novo');
        assert.equal(novo.modoAgente, 'automatico');
        assert.equal(preconfiguracoes.temOperacaoManual(novo.granularidade), false);

        // Salva antiga sem modoAgente: o modo sai da granularidade salva.
        const manual = configuracaoProjeto.normalizarConfiguracao({
            granularidade: { commit: 'manual', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
        });
        assert.equal(manual.modoAgente, 'manual');
        // Mista (Personalizado antigo): qualquer manual vira Manual.
        const mista = configuracaoProjeto.normalizarConfiguracao({
            granularidade: { commit: 'automatico', push: 'manual', versao: 'manual', tag: 'manual', release: 'manual' },
        });
        assert.equal(mista.modoAgente, 'manual');
        assert.equal(mista.granularidade.commit, 'manual');
        assert.equal(mista.granularidade.push, 'manual');

        // Personalizado salvo com alguma operação manual vira Manual;
        // com nenhuma manual, vira Automático. Só existem dois modos.
        assert.deepEqual(preconfiguracoes.MODOS_AGENTE, ['automatico', 'manual']);
        const personalizado = configuracaoProjeto.normalizarConfiguracao({
            modoAgente: 'personalizado',
            granularidade: { commit: 'automatico', push: 'automatico', versao: 'manual', tag: 'manual', release: 'manual' },
        });
        assert.equal(personalizado.modoAgente, 'manual');
        const personalizadoAuto = configuracaoProjeto.normalizarConfiguracao({
            modoAgente: 'personalizado',
            granularidade: { commit: 'automatico', push: 'automatico', versao: 'automatico', tag: 'automatico', release: 'automatico' },
        });
        assert.equal(personalizadoAuto.modoAgente, 'automatico');
        assert.equal(preconfiguracoes.temOperacaoManual(
            configuracaoProjeto.normalizarConfiguracao({ modoAgente: 'manual' }).granularidade,
        ), true);

        // Pré-configurações nascem automáticas.
        for (const tipo of preconfiguracoes.listarPreconfiguracoes().tipos) {
            assert.equal(preconfiguracoes.temOperacaoManual(tipo.granularidadePadrao), false, tipo.id);
        }
    } finally {
        limpar(dadosDir);
    }
});

test('1.8.2: coerência — automático sem fila/mapa/regra; manual cria os três; voltar apaga', () => {
    const raiz = criarProjetoComContexto();
    try {
        const contexto = path.join(raiz, 'contexto');
        const mapaAntes = fs.readFileSync(path.join(contexto, 'mapa.md'), 'utf8');
        const agentsAntes = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        // Aplicado automático: sem fila e sem resíduo no mapa/AGENTS.
        assert.equal(fs.existsSync(path.join(contexto, 'fila-git.md')), false);
        assert.equal(mapaAntes.includes('fila-git'), false);
        assert.equal(agentsAntes.includes('fila-git'), false);

        // Manual: cria fila com cabeçalho, linha no mapa e regra no AGENTS.
        const manual = configuracaoProjeto.normalizarConfiguracao({ tipo: 'laravel', modoAgente: 'manual' });
        const planoManual = coerencia.planejarCoerencia(raiz, manual, preconfiguracoes.lerPreconfiguracao('laravel'));
        assert.equal(planoManual.bloqueado, false);
        assert.equal(planoManual.arquivos.fila, 'criar');
        assert.equal(planoManual.arquivos.mapa, 'editar');
        assert.equal(planoManual.arquivos.agents, 'editar');
        assert.equal(planoManual.mudancas.length, 3);
        // Planejar não escreve nada.
        assert.equal(fs.existsSync(path.join(contexto, 'fila-git.md')), false);

        coerencia.aplicarCoerencia(raiz, manual, preconfiguracoes.lerPreconfiguracao('laravel'));
        const fila = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        assert.match(fila, /Formato de cada tarefa/);
        assert.deepEqual(filaGit.interpretarFila(fila), []); // exemplo em blockquote não é tarefa
        const mapaManual = fs.readFileSync(path.join(contexto, 'mapa.md'), 'utf8');
        assert.match(mapaManual, /No modo manual,\r?\n  também `fila-git\.md`;/);
        assert.match(mapaManual, /\| tarefas de git a executar \(só no modo manual\) \| `fila-git\.md` \|/);
        const agentsManual = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.match(agentsManual, /o agente não executa git/);
        assert.match(agentsManual, /modo do agente Manual/);
        assert.equal(agentsManual.includes('controla o repositório'), false);
        assert.equal(agentsManual.includes('git-e-versionamento'), false);
        // Cabeçalho da fila só com os tipos do projeto: Laravel
        // pré-alfa, sem tag e sem release.
        assert.match(fila, /> Tipos: commit, commit\+push, versao\./);
        assert.equal(/> Tipos:[^\n]*\btag\b/.test(fila), false);
        assert.equal(/> Tipos:[^\n]*\brelease\b/.test(fila), false);
        // Funcionamento intocado.
        const funcionamento = (t) => t.slice(t.indexOf('# Funcionamento do contexto'));
        assert.equal(funcionamento(agentsManual), funcionamento(agentsAntes));

        // Voltar para Automático (fila vazia): apaga fila e resíduos.
        const automatico = configuracaoProjeto.normalizarConfiguracao({ tipo: 'laravel', modoAgente: 'automatico' });
        const planoAuto = coerencia.planejarCoerencia(raiz, automatico, preconfiguracoes.lerPreconfiguracao('laravel'));
        assert.equal(planoAuto.arquivos.fila, 'apagar');
        coerencia.aplicarCoerencia(raiz, automatico, preconfiguracoes.lerPreconfiguracao('laravel'));
        assert.equal(fs.existsSync(path.join(contexto, 'fila-git.md')), false);
        assert.equal(fs.readFileSync(path.join(contexto, 'mapa.md'), 'utf8'), mapaAntes);
        const agentsAuto = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.equal(agentsAuto.includes('fila-git'), false);
        assert.match(agentsAuto, /modo do agente Automático/);
        assert.match(agentsAuto, /o agente controla o repositório/);
        assert.equal(funcionamento(agentsAuto), funcionamento(agentsAntes));
    } finally {
        limpar(raiz);
    }
});

test('1.8.2: tarefa esperando na fila bloqueia voltar para Automático', () => {
    const raiz = criarProjetoComContexto();
    try {
        const contexto = path.join(raiz, 'contexto');
        const manual = configuracaoProjeto.normalizarConfiguracao({ modoAgente: 'manual' });
        coerencia.aplicarCoerencia(raiz, manual, null);
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit+push', mensagem: 'feat: tarefa de teste da fila', arquivos: ['README.md'],
        });
        const automatico = configuracaoProjeto.normalizarConfiguracao({ modoAgente: 'automatico' });
        const plano = coerencia.planejarCoerencia(raiz, automatico, null);
        assert.equal(plano.bloqueado, true);
        assert.match(plano.motivoBloqueio, /G-001/);
        assert.throws(() => coerencia.aplicarCoerencia(raiz, automatico, null), /bloqueada/);
        // Nada foi apagado nem editado.
        assert.equal(fs.existsSync(path.join(contexto, 'fila-git.md')), true);
        assert.equal(filaGit.lerFila(contexto).tarefas.length, 1);
        assert.match(fs.readFileSync(path.join(contexto, 'mapa.md'), 'utf8'), /fila-git/);
    } finally {
        limpar(raiz);
    }
});

test('1.8.2: excluir tarefa preserva cabeçalho e exemplo byte a byte (regressão)', () => {
    const contexto = pastaTemporaria('gerenciador-contexto-vh-fila-regressao-');
    try {
        // O caso real do Dawison: cabeçalho com exemplo em blockquote +
        // tarefa de teste colada no fim do arquivo.
        const original = filaGit.CABECALHO + '\n'
            + '## G-001 — commit+push\n'
            + '- Status: preparada\n'
            + '- Mensagem: feat: tarefa de teste da fila\n'
            + '- Arquivos: README.md\n';
        fs.writeFileSync(path.join(contexto, 'fila-git.md'), original);
        assert.equal(filaGit.lerFila(contexto).tarefas.length, 1);
        assert.equal(filaGit.removerTarefa(contexto, 'G-001'), true);
        const depois = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        // Conteúdo preservado; quebras normalizadas para CRLF.
        assert.equal(depois, filaGit.paraCrlf(filaGit.CABECALHO + '\n'));
        assert.match(depois, /Formato de cada tarefa/);
        assert.equal(depois.includes('README.mduivos'), false);

        // Marcar falha e adicionar também são cirúrgicos.
        filaGit.adicionarTarefa(contexto, { tipo: 'commit', mensagem: 'fix: x', arquivos: ['a.js'] });
        filaGit.adicionarTarefa(contexto, { tipo: 'commit', mensagem: 'fix: y', arquivos: ['b.js'] });
        assert.equal(filaGit.marcarFalha(contexto, 'G-001', 'push recusado'), true);
        let texto = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        assert.equal(texto.startsWith(filaGit.paraCrlf(filaGit.CABECALHO)), true);
        assert.match(texto, /## G-001 — commit\r\n- Status: falhou\r\n- Erro: push recusado\r\n- Mensagem: fix: x/);
        assert.match(texto, /## G-002 — commit\r\n- Status: preparada\r\n- Mensagem: fix: y/);
        assert.equal(filaGit.removerTarefa(contexto, 'G-001'), true);
        texto = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        assert.equal(texto, filaGit.paraCrlf(filaGit.CABECALHO + '\n'
            + '## G-002 — commit\n- Status: preparada\n- Mensagem: fix: y\n- Arquivos: b.js\n'));
    } finally {
        limpar(contexto);
    }
});

test('v-o: template completo — dois AGENTS, fila, padrões e biblioteca dentro dele', () => {
    const modeloDir = path.join(__dirname, '..', 'template');
    const contextoModelo = path.join(modeloDir, 'contexto');
    // Única diferença template × aplicado: o template tem os dois
    // AGENTS e a pasta biblioteca-padroes.
    assert.equal(fs.existsSync(path.join(modeloDir, 'AGENTS.md')), false);
    const manual = fs.readFileSync(path.join(modeloDir, 'AGENTS-manual.md'), 'utf8');
    const automatico = fs.readFileSync(path.join(modeloDir, 'AGENTS-automatico.md'), 'utf8');
    assert.equal(manual.split(/\r\n|\n/)[0], '<!-- Versão do contexto: v-o-manual -->');
    assert.equal(automatico.split(/\r\n|\n/)[0], '<!-- Versão do contexto: v-o-automatico -->');
    assert.equal(automatico.includes('fila-git'), false);
    assert.ok(fs.existsSync(path.join(contextoModelo, 'biblioteca-padroes', 'Laravel sem Vite - Tailwind.md')));
    assert.equal(fs.existsSync(path.join(modeloDir, 'biblioteca-padroes')), false);
    assert.equal(fs.existsSync(path.join(contextoModelo, 'padroes-projeto.md')), false);
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'biblioteca-padroes')), false);
    // Contexto completo, incluindo fila e padroes-projeto.
    for (const arquivo of ['mapa.md', 'estado-atual.md', 'pendencias.md', 'decisoes.md',
        'armadilhas.md', 'log.md', 'fila-git.md',
        'telas/_modelo-tela.md', 'ferramentas/checar-sincronia.js', 'arquivo/.gitkeep']) {
        assert.ok(fs.existsSync(path.join(contextoModelo, arquivo)), arquivo);
    }
    // Cabeçalho da fila do template idêntico ao gerado por
    // nucleo/fila-git.js (tipos do padrão genérico pré-alfa), sem o
    // "sempre limpo" antigo e com a tarefa pendente não commitada.
    const fila = fs.readFileSync(path.join(contextoModelo, 'fila-git.md'), 'utf8')
        .replace(/\r\n/g, '\n');
    assert.equal(fila, filaGit.cabecalhoFila(filaGit.tiposPermitidos('pre-alfa', 'tag')) + '\n');
    assert.equal(fila.includes('sempre limpo'), false);
    assert.match(fila, /não commitada/);
    assert.match(fila, /não se descarta/);
    assert.match(fila, /fim de tarefa coerente e no checkpoint/);
    // padroes-projeto do template: cópia padrão do padrão base, com tag.
    const padroesProjeto = fs.readFileSync(path.join(contextoModelo, 'biblioteca-padroes', 'Laravel sem Vite - Tailwind.md'), 'utf8');
    assert.equal(padroesProjeto.split(/\r\n|\n/)[0],
        '<!-- padrão: Laravel sem Vite - Tailwind -->');
    const mapa = fs.readFileSync(path.join(contextoModelo, 'mapa.md'), 'utf8');
    assert.equal(mapa.includes('[node_modules/'), false);
    assert.match(mapa, /`node_modules\/`,\r?\n`vendor\/`, `dist\/`,/);
    assert.match(mapa, /default em\r?\n  `padroes-projeto\.md`; desvio ou particularidade em `decisoes\.md`/);
    assert.match(mapa, /Sem repositório git na pasta/);
    // CHANGELOG no mapa: onde mora e quando nasce.
    assert.match(mapa, /`CHANGELOG\.md` na raiz do projeto — nasce na primeira versão/);
    assert.match(mapa, /\| o que mudou em cada versão \| `CHANGELOG\.md`/);
    const pendencias = fs.readFileSync(path.join(contextoModelo, 'pendencias.md'), 'utf8');
    assert.equal(/^\|[\s|]*\|$/m.test(pendencias), false);
});

test('v-o: mapaComFila/mapaSemFila sobre o mapa do template, sem duplicar nem resíduo', () => {
    const mapa = fs.readFileSync(
        path.join(__dirname, '..', 'template', 'contexto', 'mapa.md'), 'utf8',
    );
    assert.equal(coerencia.mapaComFila(mapa), mapa);
    const sem = coerencia.mapaSemFila(mapa);
    assert.equal(sem.includes('fila-git'), false);
    assert.equal(coerencia.mapaSemFila(sem), sem);
    assert.equal(coerencia.mapaComFila(sem), mapa);
    assert.equal(coerencia.mapaComFila(coerencia.mapaComFila(sem)), mapa);
});

test('v-o: marcador migra de vh-2 para v-o e o bloco manual traz a tarefa não commitada', () => {
    for (const legado of ['vh-2', 'vh-2-manual', 'vh-2-automático', 'vh-2-automatico',
        'v-o', 'v-o-manual', 'v-o-automático']) {
        const texto = '<!-- Versão do contexto: ' + legado + ' -->\n\n# Meu projeto\n';
        const manual = configuracaoProjeto.montarAgentsGerenciado(
            texto, { modoAgente: 'manual' }, null);
        assert.equal(manual.split(/\r\n|\n/)[0], '<!-- Versão do contexto: v-o-manual -->', legado);
        assert.match(manual, /alteração não commitada na fila: não é sujeira, não se descarta/);
        assert.match(manual, /e não se apaga por conta própria/);
        const automatico = configuracaoProjeto.montarAgentsGerenciado(
            manual, { modoAgente: 'automatico' }, null);
        assert.equal(automatico.split(/\r\n|\n/)[0],
            '<!-- Versão do contexto: v-o-automatico -->', legado);
        assert.equal(automatico.includes('fila-git'), false);
    }
});

test('1.8.3: cabeçalho da fila por estágio/tipo e atualização preservando tarefas', () => {
    assert.deepEqual(filaGit.tiposPermitidos('pre-alfa', 'tag-release'),
        ['commit', 'commit+push', 'versao']);
    assert.deepEqual(filaGit.tiposPermitidos('alfa', 'tag'),
        ['commit', 'commit+push', 'versao', 'tag']);
    assert.deepEqual(filaGit.tiposPermitidos('beta', 'tag-release'),
        ['commit', 'commit+push', 'versao', 'tag', 'release']);

    const raiz = criarProjetoComContexto();
    try {
        const contexto = path.join(raiz, 'contexto');
        // Manual pré-alfa: cabeçalho sem tag/release.
        const preAlfa = configuracaoProjeto.normalizarConfiguracao(
            { tipo: 'electron', estagio: 'pre-alfa', modoAgente: 'manual' });
        coerencia.aplicarCoerencia(raiz, preAlfa, preconfiguracoes.lerPreconfiguracao('electron'));
        let fila = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        assert.match(fila, /> Tipos: commit, commit\+push, versao\./);
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit', mensagem: 'feat: x', arquivos: ['a.js'],
        });
        const tarefaAntes = filaGit.lerFila(contexto).tarefas;

        // Virar alfa (Electron publica tag+release): a coerência
        // atualiza o cabeçalho e preserva a tarefa esperando.
        const alfa = configuracaoProjeto.normalizarConfiguracao(
            { tipo: 'electron', estagio: 'alfa', modoAgente: 'manual' });
        const plano = coerencia.planejarCoerencia(
            raiz, alfa, preconfiguracoes.lerPreconfiguracao('electron'));
        assert.equal(plano.arquivos.fila, 'editar-cabecalho');
        assert.equal(plano.bloqueado, false);
        coerencia.aplicarCoerencia(raiz, alfa, preconfiguracoes.lerPreconfiguracao('electron'));
        fila = fs.readFileSync(path.join(contexto, 'fila-git.md'), 'utf8');
        assert.match(fila, /> Tipos: commit, commit\+push, versao, tag, release\./);
        // Fila criada, com tarefa adicionada e cabeçalho atualizado:
        // sempre CRLF, nenhuma quebra LF solta.
        assert.ok(fila.includes('\r\n'));
        assert.equal(/(?<!\r)\n/.test(fila), false);
        assert.deepEqual(filaGit.lerFila(contexto).tarefas, tarefaAntes);
        assert.match(fila, /## G-001 — commit\r\n- Status: preparada\r\n- Mensagem: feat: x/);
    } finally {
        limpar(raiz);
    }
});
