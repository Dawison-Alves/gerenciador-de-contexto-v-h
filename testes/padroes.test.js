'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');
const gravador = require('../nucleo/gravador');
const padroes = require('../nucleo/padroes');
const { montarFixture, limpar: limparFixture } = require('./fixture-veiculo');

function limpar(caminho) {
    // montarDados devolve <temp>/biblioteca-padroes: limpa o temp inteiro.
    limparFixture(path.basename(caminho) === 'biblioteca-padroes'
        ? path.dirname(caminho)
        : caminho);
}

function montarDados() {
    // Biblioteca temporária injetada: as funções de padrões recebem a
    // pasta da biblioteca, sem fallback para dados/padroes.
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    return path.join(raiz, 'biblioteca-padroes');
}

// ---------------------------------------------------------------- tag de identificação

test('lerTagPadrao lê a tag da primeira linha e ignora o resto', () => {
    assert.equal(leitor.lerTagPadrao('<!-- padrão: laravel -->\n# Padrões\n'), 'laravel');
    assert.equal(leitor.lerTagPadrao('<!-- padrão: meu padrao -->\n'), 'meu padrao');
    assert.equal(leitor.lerTagPadrao('<!--  padrão:  laravel  -->\n'), 'laravel');
    assert.equal(leitor.lerTagPadrao('# Padrões do projeto\n'), null);
    assert.equal(leitor.lerTagPadrao(''), null);
    assert.equal(leitor.lerTagPadrao('<!-- padrão: -->\n'), null);
    assert.equal(leitor.lerTagPadrao('texto\n<!-- padrão: laravel -->\n'), null);
});

test('lerPadraoEmUso devolve null sem tag e o nome com tag', () => {
    const { raiz, contexto } = montarFixture();
    try {
        // O fixture do veículo não tem tag: projeto antigo, sem nome inventado.
        assert.equal(leitor.lerPadraoEmUso(path.join(contexto, 'padroes-projeto.md')), null);
        const arquivo = path.join(contexto, 'padroes-projeto.md');
        const texto = fs.readFileSync(arquivo, 'utf8');
        fs.writeFileSync(arquivo, '<!-- padrão: laravel -->\n' + texto);
        assert.equal(leitor.lerPadraoEmUso(arquivo), 'laravel');
        assert.equal(leitor.lerPadraoEmUso(path.join(contexto, 'nao-existe.md')), null);
    } finally {
        limpar(raiz);
    }
});

test('lerContextoCompleto traz padraoEmUso e a revisão de padroes', () => {
    const { raiz, projeto, contexto } = montarFixture();
    try {
        const completo = leitor.lerContextoCompleto(projeto);
        assert.equal(completo.padraoEmUso, null);
        assert.match(completo.revisoes.padroes.hash, /^[0-9a-f]{64}$/);
        const arquivo = path.join(contexto, 'padroes-projeto.md');
        fs.writeFileSync(arquivo, '<!-- padrão: laravel -->\n' + fs.readFileSync(arquivo, 'utf8'));
        assert.equal(leitor.lerContextoCompleto(projeto).padraoEmUso, 'laravel');
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- biblioteca: listar/criar/ler

test('listarPadroes devolve lista vazia sem a pasta e cria a pasta ao criar', () => {
    const dadosDir = montarDados();
    try {
        assert.deepEqual(padroes.listarPadroes(dadosDir), []);
        assert.equal(fs.existsSync(dadosDir), false);
        padroes.criarPadrao(dadosDir, 'laravel');
        assert.ok(fs.existsSync(dadosDir));
        assert.deepEqual(padroes.listarPadroes(dadosDir), [{ nome: 'laravel', secoes: 1, itens: 1 }]);
    } finally {
        limpar(dadosDir);
    }
});

test('criarPadrao grava a tag na primeira linha e recusa duplicata', () => {
    const dadosDir = montarDados();
    try {
        const criado = padroes.criarPadrao(dadosDir, 'laravel');
        assert.equal(criado.nome, 'laravel');
        const arquivo = path.join(dadosDir, 'laravel.md');
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.equal(texto.split(/\r\n|\n/)[0], '<!-- padrão: laravel -->');
        // A tag não vira seção nem item: é só um comentário antes do primeiro ##.
        const lido = leitor.lerPadroes(arquivo);
        assert.equal(lido.secoes.length, 1);
        assert.equal(lido.secoes[0].titulo, '0. Sobre');
        assert.throws(() => padroes.criarPadrao(dadosDir, 'laravel'), /Já existe um padrão/);
    } finally {
        limpar(dadosDir);
    }
});

test('criarPadrao aceita conteúdo dado e garante a tag', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'php', '# Padrões — PHP\n\n## 1. Nomes\n\n- Nomes em português.\n');
        const texto = fs.readFileSync(path.join(dadosDir, 'php.md'), 'utf8');
        assert.equal(texto.split(/\r\n|\n/)[0], '<!-- padrão: php -->');
        assert.ok(texto.includes('## 1. Nomes'));
    } finally {
        limpar(dadosDir);
    }
});

test('validarNomePadrao recusa nomes que quebram caminho', () => {
    assert.throws(() => padroes.validarNomePadrao(''), /não pode ser vazio/);
    assert.throws(() => padroes.validarNomePadrao('../laravel'), /inválido/);
    assert.throws(() => padroes.validarNomePadrao('a/b'), /inválido/);
    assert.throws(() => padroes.validarNomePadrao('a\\b'), /inválido/);
    assert.throws(() => padroes.validarNomePadrao('.oculto'), /inválido/);
    assert.throws(() => padroes.validarNomePadrao('con'), /reservado/);
    assert.equal(padroes.validarNomePadrao('laravel'), 'laravel');
    assert.equal(padroes.validarNomePadrao('meu padrao'), 'meu padrao');
    assert.equal(padroes.validarNomePadrao('laravel.md'), 'laravel');
});

test('lerPadrao lê as seções com a mesma interpretação do leitor', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', '# Padrões\n\n## 1. Nomes\n\n- Nomes em português.\n- Sem siglas obscuras.\n\n## 2. Dados\n\n- Dono único de leitura/escrita.\n');
        const lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.equal(lido.nome, 'laravel');
        assert.equal(lido.tag, 'laravel');
        assert.equal(lido.secoes.length, 2);
        assert.equal(lido.secoes[0].titulo, '1. Nomes');
        assert.deepEqual(lido.secoes[0].linhas.map((entrada) => entrada.texto), ['Nomes em português.', 'Sem siglas obscuras.']);
        assert.throws(() => padroes.lerPadrao(dadosDir, 'inexistente'), /não encontrado/);
        assert.throws(() => padroes.lerPadrao(dadosDir, '../x'), /inválido/);
    } finally {
        limpar(dadosDir);
    }
});

// ---------------------------------------------------------------- padrão base (biblioteca do template)

test('pastaPadroes sem argumento é a biblioteca do template, com o padrão base', () => {
    const biblioteca = padroes.pastaPadroes();
    assert.equal(biblioteca, path.join(__dirname, '..', 'template', 'contexto', 'biblioteca-padroes'));
    const arquivo = path.join(biblioteca, 'Laravel sem Vite - Tailwind.md');
    assert.ok(fs.existsSync(arquivo));
    assert.equal(leitor.lerTagPadrao(fs.readFileSync(arquivo, 'utf8')), 'Laravel sem Vite - Tailwind');
    assert.deepEqual(padroes.listarPadroes().map((item) => item.nome), ['Laravel sem Vite - Tailwind']);
    // Sem semeadura: a biblioteca já mora no template completo.
    assert.equal(padroes.semearPadraoBase, undefined);
    assert.equal(padroes.caminhoSementeBase, undefined);
});

test('validarNomePadrao aceita o nome exato do padrão base', () => {
    // Espaços e hífen são válidos: a convenção "nome do padrão = nome do
    // arquivo" vale para "Laravel sem Vite - Tailwind" sem sanitização.
    assert.equal(padroes.validarNomePadrao('Laravel sem Vite - Tailwind'), 'Laravel sem Vite - Tailwind');
    assert.equal(padroes.PADRAO_BASE, 'Laravel sem Vite - Tailwind');
});

// ---------------------------------------------------------------- renomear / copiar / excluir

test('renomearPadrao renomeia o arquivo e atualiza a tag', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        const resultado = padroes.renomearPadrao(dadosDir, 'laravel', 'laravel-11');
        assert.deepEqual(resultado, { de: 'laravel', para: 'laravel-11' });
        assert.equal(fs.existsSync(path.join(dadosDir, 'laravel.md')), false);
        const texto = fs.readFileSync(path.join(dadosDir, 'laravel-11.md'), 'utf8');
        assert.equal(texto.split(/\r\n|\n/)[0], '<!-- padrão: laravel-11 -->');
        assert.deepEqual(padroes.listarPadroes(dadosDir).map((item) => item.nome), ['laravel-11']);
    } finally {
        limpar(dadosDir);
    }
});

test('renomearPadrao recusa destino existente e nome igual', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'a');
        padroes.criarPadrao(dadosDir, 'b');
        assert.throws(() => padroes.renomearPadrao(dadosDir, 'a', 'b'), /Já existe um padrão/);
        assert.throws(() => padroes.renomearPadrao(dadosDir, 'a', 'a'), /igual ao atual/);
        assert.throws(() => padroes.renomearPadrao(dadosDir, 'inexistente', 'c'), /não encontrado/);
    } finally {
        limpar(dadosDir);
    }
});

test('copiarPadrao duplica como -copia com a tag no nome novo', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', '# Padrões\n\n## 1. Nomes\n\n- Nomes em português.\n');
        const primeira = padroes.copiarPadrao(dadosDir, 'laravel');
        assert.deepEqual(primeira, { de: 'laravel', para: 'laravel-copia' });
        const texto = fs.readFileSync(path.join(dadosDir, 'laravel-copia.md'), 'utf8');
        assert.equal(texto.split(/\r\n|\n/)[0], '<!-- padrão: laravel-copia -->');
        assert.ok(texto.includes('Nomes em português.'));
        const segunda = padroes.copiarPadrao(dadosDir, 'laravel');
        assert.equal(segunda.para, 'laravel-copia-2');
        assert.throws(() => padroes.copiarPadrao(dadosDir, 'inexistente'), /não encontrado/);
    } finally {
        limpar(dadosDir);
    }
});

test('excluirPadrao apaga o arquivo e recusa padrão inexistente', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        assert.equal(padroes.excluirPadrao(dadosDir, 'laravel'), true);
        assert.deepEqual(padroes.listarPadroes(dadosDir), []);
        assert.throws(() => padroes.excluirPadrao(dadosDir, 'laravel'), /não encontrado/);
    } finally {
        limpar(dadosDir);
    }
});

// ---------------------------------------------------------------- itens dentro do padrão

test('adicionarItemPadrao adiciona em seção existente e cria seção nova', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', '<!-- padrão: laravel -->\n# Padrões\n\n## 1. Nomes\n\n- Nomes em português.\n');
        const emExistente = padroes.adicionarItemPadrao(dadosDir, 'laravel', '1. Nomes', 'Sem siglas obscuras.');
        assert.deepEqual(emExistente, { nome: 'laravel', secao: '1. Nomes', indice: 1 });
        const emNova = padroes.adicionarItemPadrao(dadosDir, 'laravel', '2. Dados', 'Dono único de leitura/escrita.');
        assert.deepEqual(emNova, { nome: 'laravel', secao: '2. Dados', indice: 0 });
        const lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.deepEqual(lido.secoes[0].linhas.map((entrada) => entrada.texto), ['Nomes em português.', 'Sem siglas obscuras.']);
        assert.equal(lido.secoes[1].titulo, '2. Dados');
        assert.deepEqual(lido.secoes[1].linhas.map((entrada) => entrada.texto), ['Dono único de leitura/escrita.']);
        assert.equal(lido.tag, 'laravel');
    } finally {
        limpar(dadosDir);
    }
});

test('editarItemPadrao troca só o item e excluirItemPadrao remove só a linha', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', '# Padrões\n\n## 1. Nomes\n\n- Nomes em português.\n- Sem siglas obscuras.\n\n## 2. Dados\n\n- Dono único.\n');
        padroes.editarItemPadrao(dadosDir, 'laravel', '1. Nomes', 0, 'Nomes claros em português.');
        let lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.deepEqual(lido.secoes[0].linhas.map((entrada) => entrada.texto), ['Nomes claros em português.', 'Sem siglas obscuras.']);
        assert.deepEqual(lido.secoes[1].linhas.map((entrada) => entrada.texto), ['Dono único.']);
        padroes.excluirItemPadrao(dadosDir, 'laravel', '1. Nomes', 1);
        lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.deepEqual(lido.secoes[0].linhas.map((entrada) => entrada.texto), ['Nomes claros em português.']);
        assert.deepEqual(lido.secoes[1].linhas.map((entrada) => entrada.texto), ['Dono único.']);
        assert.throws(
            () => padroes.editarItemPadrao(dadosDir, 'laravel', '1. Nomes', 5, 'X'),
            /não encontrado/,
        );
        assert.throws(
            () => padroes.excluirItemPadrao(dadosDir, 'laravel', 'Seção inexistente', 0),
            /não encontrado/,
        );
        assert.throws(
            () => padroes.adicionarItemPadrao(dadosDir, 'laravel', '1. Nomes', '   '),
            /não pode ser vazio/,
        );
    } finally {
        limpar(dadosDir);
    }
});

// ---------------------------------------------------------------- referências e aplicação

test('referenciasPadroesProjeto encontra padroes-projeto.md §N no decisoes.md', () => {
    const { raiz, contexto } = montarFixture();
    try {
        // O fixture só tem "§N" (letra, sem dígito): nenhuma referência real.
        assert.deepEqual(padroes.referenciasPadroesProjeto(contexto), []);
        fs.appendFileSync(
            path.join(contexto, 'decisoes.md'),
            '\n- D6: Troca de padrão. Altera: padroes-projeto.md §3 e padroes-projeto.md §3.\n',
        );
        assert.deepEqual(padroes.referenciasPadroesProjeto(contexto), ['padroes-projeto.md §3']);
        assert.deepEqual(padroes.referenciasPadroesProjeto(path.join(raiz, 'sem-contexto')), []);
    } finally {
        limpar(raiz);
    }
});

test('aplicarPadrao recusa sem confirmação humana', () => {
    const dadosDir = montarDados();
    const { raiz, projeto } = montarFixture();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        assert.throws(
            () => padroes.aplicarPadrao(dadosDir, 'laravel', projeto),
            /confirmação humana/,
        );
        assert.throws(
            () => padroes.aplicarPadrao(dadosDir, 'laravel', projeto, { confirmacaoHumana: false }),
            /confirmação humana/,
        );
        const texto = fs.readFileSync(path.join(projeto, 'contexto', 'padroes-projeto.md'), 'utf8');
        assert.equal(texto.split('\n')[0].startsWith('<!-- padrão:'), false);
    } finally {
        limpar(dadosDir);
        limpar(raiz);
    }
});

test('aplicarPadrao copia o arquivo com a tag, registra o log e avisa nada sem referências', () => {
    const dadosDir = montarDados();
    const { raiz, projeto, contexto } = montarFixture();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', '# Padrões — Laravel\n\n## 1. Nomes\n\n- Nomes em português.\n');
        const resultado = padroes.aplicarPadrao(dadosDir, 'laravel', projeto, { confirmacaoHumana: true });
        assert.equal(resultado.padrao, 'laravel');
        assert.equal(resultado.destino, path.join(contexto, 'padroes-projeto.md'));
        assert.equal(resultado.avisoDecisoes, false);
        assert.deepEqual(resultado.referencias, []);
        const texto = fs.readFileSync(path.join(contexto, 'padroes-projeto.md'), 'utf8');
        assert.equal(texto.split('\n')[0].replace(/\r$/, ''), '<!-- padrão: laravel -->');
        // Padrão aplicado sai em CRLF, igual ao resto do contexto.
        assert.ok(texto.includes('\r\n'));
        assert.equal(/(?<!\r)\n/.test(texto), false);
        assert.ok(texto.includes('## 1. Nomes'));
        assert.equal(leitor.lerPadraoEmUso(path.join(contexto, 'padroes-projeto.md')), 'laravel');
        assert.equal(leitor.lerContextoCompleto(projeto).padraoEmUso, 'laravel');
        const log = leitor.lerLog(path.join(contexto, 'log.md'));
        assert.match(log.entradas[0].texto, /Padrão laravel aplicado pelo usuário no Gerenciador/);
    } finally {
        limpar(dadosDir);
        limpar(raiz);
    }
});

test('aplicarPadrao avisa quando o decisoes.md referencia padroes-projeto.md §N', () => {
    const dadosDir = montarDados();
    const { raiz, projeto, contexto } = montarFixture();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        fs.appendFileSync(
            path.join(contexto, 'decisoes.md'),
            '\n- D6: Exceção ao default. Altera: padroes-projeto.md §3.\n',
        );
        const resultado = padroes.aplicarPadrao(dadosDir, 'laravel', projeto, { confirmacaoHumana: true });
        assert.equal(resultado.avisoDecisoes, true);
        assert.deepEqual(resultado.referencias, ['padroes-projeto.md §3']);
    } finally {
        limpar(dadosDir);
        limpar(raiz);
    }
});

test('aplicarPadrao recusa padrão inexistente e projeto sem contexto', () => {
    const dadosDir = montarDados();
    const { raiz, projeto } = montarFixture();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        assert.throws(
            () => padroes.aplicarPadrao(dadosDir, 'inexistente', projeto, { confirmacaoHumana: true }),
            /não encontrado/,
        );
        assert.throws(
            () => padroes.aplicarPadrao(dadosDir, 'laravel', raiz, { confirmacaoHumana: true }),
            /não encontrada/,
        );
    } finally {
        limpar(dadosDir);
        limpar(raiz);
    }
});

test('aplicarPadrao recusa quando o padroes-projeto.md mudou fora do app', () => {
    const dadosDir = montarDados();
    const { raiz, projeto, contexto } = montarFixture();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        const revisao = gravador.revisao(path.join(contexto, 'padroes-projeto.md'));
        fs.appendFileSync(path.join(contexto, 'padroes-projeto.md'), '\n');
        assert.throws(
            () => padroes.aplicarPadrao(dadosDir, 'laravel', projeto, {
                confirmacaoHumana: true,
                revisaoEsperada: revisao,
            }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(dadosDir);
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- biblioteca no template (v-o)

test('v-o: pastaPadroes é a biblioteca informada, sem fallback dados/padroes', () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-biblioteca-'));
    try {
        const biblioteca = path.join(raiz, 'template', 'contexto', 'biblioteca-padroes');
        assert.equal(padroes.pastaPadroes(biblioteca), biblioteca);
        // Criar/listar passando a pasta da biblioteca grava nela mesma,
        // sem criar subpasta padroes/ dentro dela nem dados/ ao lado.
        padroes.criarPadrao(biblioteca, 'laravel');
        assert.ok(fs.existsSync(path.join(biblioteca, 'laravel.md')));
        assert.equal(fs.existsSync(path.join(biblioteca, 'padroes')), false);
        assert.equal(fs.existsSync(path.join(raiz, 'dados')), false);
        assert.deepEqual(padroes.listarPadroes(biblioteca).map((p) => p.nome), ['laravel']);
    } finally {
        limparFixture(raiz);
    }
});
