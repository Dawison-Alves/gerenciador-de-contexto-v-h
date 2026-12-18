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

function caminho(contexto, nome) {
    return path.join(contexto, nome);
}

function montarDados() {
    // Biblioteca temporária injetada: as funções de padrões recebem a
    // pasta da biblioteca, sem fallback para dados/padroes.
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    return path.join(raiz, 'biblioteca-padroes');
}

/** Hoje em America/Fortaleza (mesma regra do gravador). */
function hojeFortaleza() {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Fortaleza',
        year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const valor = (tipo) => partes.find((parte) => parte.type === tipo).value;
    return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

function deslocarDia(dia, dias) {
    const data = new Date(dia + 'T12:00:00');
    data.setDate(data.getDate() + dias);
    return data.toISOString().slice(0, 10);
}

/** Escreve um estado-atual.md mínimo com o bloco yaml dado. */
function escreverEstado(contexto, yaml) {
    const linhas = [
        '# Estado atual',
        '',
        '```yaml',
        'ultima_atualizacao: ' + (yaml.ultima_atualizacao ?? 'null') + '   # checkpoint',
        'dia_de_trabalho: ' + (yaml.dia_de_trabalho ?? 'null'),
        'jornada_iniciada_em: ' + (yaml.jornada_iniciada_em ?? 'null'),
        'status_dia: ' + (yaml.status_dia ?? 'null'),
        '```',
        '---------------------------------------------------------------------------------------------',
        '## Anotações manuais',
        '',
        '---------------------------------------------------------------------------------------------',
        '',
    ];
    fs.writeFileSync(caminho(contexto, 'estado-atual.md'), linhas.join('\n'));
}

// ---------------------------------------------------------------- agrupamento de entradas

test('agruparEntradas junta bullet e continuações numa entrada só', () => {
    const entradas = leitor.agruparEntradas([
        'texto solto antes de tudo',
        '- Primeira que quebra',
        '  em duas linhas.',
        '',
        '- Segunda.',
        'continuação sem indentação.',
    ]);
    assert.equal(entradas.length, 3);
    assert.equal(entradas[0].texto, 'texto solto antes de tudo');
    assert.deepEqual(entradas[0].linhas, ['texto solto antes de tudo']);
    assert.equal(entradas[1].texto, 'Primeira que quebra\nem duas linhas.');
    assert.deepEqual(entradas[1].linhas, ['- Primeira que quebra', '  em duas linhas.']);
    assert.equal(entradas[2].texto, 'Segunda.\ncontinuação sem indentação.');
    assert.deepEqual(entradas[2].linhas, ['- Segunda.', 'continuação sem indentação.']);
});

test('lerPadroes agrupa as linhas: 38 entradas, não 55 linhas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const lido = leitor.lerPadroes(caminho(contexto, 'padroes-projeto.md'));
        const total = lido.secoes.reduce((soma, secao) => soma + secao.linhas.length, 0);
        assert.equal(total, 38);
        const secao0 = lido.secoes.find((secao) => secao.titulo === '0. Ambiente e configuração');
        assert.equal(secao0.linhas.length, 4);
        assert.equal(
            secao0.linhas[1].texto,
            'O contexto (`estado-atual`, `log`, `pendencias`) usa o horário local do\nprojeto.',
        );
        assert.deepEqual(secao0.linhas[1].linhas, [
            '- O contexto (`estado-atual`, `log`, `pendencias`) usa o horário local do',
            '  projeto.',
        ]);
    } finally {
        limpar(raiz);
    }
});

test('lerDecisoes mantém a continuação no texto da decisão', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-'));
    try {
        const arquivo = path.join(pasta, 'decisoes.md');
        fs.writeFileSync(arquivo, [
            '# Decisões',
            '',
            '## Produto e escopo',
            '',
            '- D9: Decisão longa que quebra em',
            '  duas linhas no arquivo.',
            '- D10: Curta.',
            '',
        ].join('\n'));
        const decisoes = leitor.lerDecisoes(arquivo);
        assert.equal(decisoes.length, 2);
        assert.equal(decisoes[0].id, 'D9');
        assert.equal(decisoes[0].texto, 'Decisão longa que quebra em\nduas linhas no arquivo.');
        assert.equal(decisoes[1].texto, 'Curta.');
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
});

test('lerArmadilhas mantém a continuação no texto do alerta', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-'));
    try {
        const arquivo = path.join(pasta, 'armadilhas.md');
        fs.writeFileSync(arquivo, [
            '# Armadilhas',
            '',
            '## Dados / arquivo de texto',
            '',
            '- Arquivo some → sem backup →',
            '  manter cópia fora da pasta.',
            '',
        ].join('\n'));
        const armadilhas = leitor.lerArmadilhas(arquivo);
        assert.equal(armadilhas.length, 1);
        assert.equal(armadilhas[0].texto, 'Arquivo some → sem backup →\nmanter cópia fora da pasta.');
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
});

test('lerEstado agrupa anotação quebrada em duas linhas', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-'));
    try {
        const arquivo = path.join(pasta, 'estado-atual.md');
        fs.writeFileSync(arquivo, [
            '# Estado atual',
            '',
            '```yaml',
            'ultima_atualizacao: null',
            'dia_de_trabalho: null',
            'jornada_iniciada_em: null',
            'status_dia: null',
            '```',
            '---',
            '## Anotações manuais',
            '',
            '- P-010 Ideia longa que quebra em',
            '  duas linhas no arquivo.',
            '- Outra ideia.',
            '',
            '---',
            '',
        ].join('\n'));
        const estado = leitor.lerEstado(arquivo);
        assert.equal(estado.anotacoes.length, 2);
        assert.equal(estado.anotacoes[0].id, 'P-010');
        assert.equal(estado.anotacoes[0].texto, 'Ideia longa que quebra em\nduas linhas no arquivo.');
        assert.deepEqual(estado.anotacoes[0].linhas, ['Ideia longa que quebra em', 'duas linhas no arquivo.']);
        assert.equal(estado.anotacoes[1].texto, 'Outra ideia.');
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
});

// ---------------------------------------------------------------- edição de seção na biblioteca

test('editarSecaoPadrao reescreve a seção inteira sem deixar continuação órfã', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', [
            '<!-- padrão: laravel -->',
            '# Padrões',
            '',
            '## 1. Nomes',
            '',
            '- Nomes em português, sem siglas',
            '  obscuras.',
            '- Sem abreviação.',
            '',
            '## 2. Dados',
            '',
            '- Dono único.',
            '',
        ].join('\n'));
        const resultado = padroes.editarSecaoPadrao(dadosDir, 'laravel', '1. Nomes', {
            tituloNovo: '1. Nomes e idioma',
            entradas: ['Nomes claros em português,\ncom exemplos.', 'Nova regra.'],
        });
        assert.deepEqual(resultado, { nome: 'laravel', secao: '1. Nomes e idioma', entradas: 2 });
        const texto = fs.readFileSync(path.join(dadosDir, 'laravel.md'), 'utf8');
        assert.ok(texto.includes('## 1. Nomes e idioma'));
        assert.ok(texto.includes('- Nomes claros em português,\r\n  com exemplos.'));
        assert.ok(texto.includes('- Nova regra.'));
        assert.equal(texto.includes('obscuras.'), false);
        assert.equal(texto.includes('Sem abreviação.'), false);
        assert.ok(texto.includes('## 2. Dados'));
        assert.ok(texto.includes('- Dono único.'));
        const lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.equal(lido.secoes[0].titulo, '1. Nomes e idioma');
        assert.equal(lido.secoes[0].linhas.length, 2);
        assert.equal(lido.secoes[0].linhas[0].texto, 'Nomes claros em português,\ncom exemplos.');
    } finally {
        limpar(dadosDir);
    }
});

test('editarSecaoPadrao recusa seção inexistente e entradas ausentes', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel');
        assert.throws(
            () => padroes.editarSecaoPadrao(dadosDir, 'laravel', 'Seção que não existe', { entradas: ['X'] }),
            /não encontrada/,
        );
        assert.throws(
            () => padroes.editarSecaoPadrao(dadosDir, 'laravel', '0. Sobre', {}),
            /Informe as entradas/,
        );
        assert.throws(
            () => padroes.editarSecaoPadrao(dadosDir, 'inexistente', '0. Sobre', { entradas: ['X'] }),
            /não encontrado/,
        );
    } finally {
        limpar(dadosDir);
    }
});

test('editarItemPadrao preserva as continuações e excluirItemPadrao remove a entrada inteira', () => {
    const dadosDir = montarDados();
    try {
        padroes.criarPadrao(dadosDir, 'laravel', [
            '<!-- padrão: laravel -->',
            '# Padrões',
            '',
            '## 1. Nomes',
            '',
            '- Nomes em português, sem siglas',
            '  obscuras.',
            '- Sem abreviação.',
            '',
        ].join('\n'));
        padroes.editarItemPadrao(dadosDir, 'laravel', '1. Nomes', 0, 'Nomes claros,\ncom exemplos.');
        let texto = fs.readFileSync(path.join(dadosDir, 'laravel.md'), 'utf8');
        assert.ok(texto.includes('- Nomes claros,\r\n  com exemplos.'));
        assert.ok(texto.includes('- Sem abreviação.'));
        assert.equal(texto.includes('obscuras.'), false);
        padroes.excluirItemPadrao(dadosDir, 'laravel', '1. Nomes', 1);
        texto = fs.readFileSync(path.join(dadosDir, 'laravel.md'), 'utf8');
        assert.equal(texto.includes('Sem abreviação.'), false);
        const lido = padroes.lerPadrao(dadosDir, 'laravel');
        assert.equal(lido.secoes[0].linhas.length, 1);
        padroes.excluirItemPadrao(dadosDir, 'laravel', '1. Nomes', 0);
        assert.equal(padroes.lerPadrao(dadosDir, 'laravel').secoes[0].linhas.length, 0);
    } finally {
        limpar(dadosDir);
    }
});

// ---------------------------------------------------------------- edição de seção no projeto

test('editarSecao reescreve a seção de decisoes.md e renomeia o título', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarSecao(contexto, 'decisoes.md', 'Dados e domínio', {
            tituloNovo: 'Dados',
            entradas: [
                'D1: Email do cliente é único,\nrejeitado quando repetido.',
                'D9: Cidade é obrigatória.',
            ],
        });
        assert.equal(resultado.arquivo, 'decisoes.md');
        assert.equal(resultado.secao, 'Dados');
        assert.equal(resultado.entradas, 2);
        const texto = fs.readFileSync(caminho(contexto, 'decisoes.md'), 'utf8');
        assert.ok(texto.includes('## Dados\r\n'));
        assert.ok(texto.includes('- D1: Email do cliente é único,\r\n  rejeitado quando repetido.'));
        assert.ok(texto.includes('- D9: Cidade é obrigatória.'));
        assert.equal(texto.includes('Telefone é opcional'), false);
        const decisoes = leitor.lerDecisoes(caminho(contexto, 'decisoes.md'));
        assert.equal(decisoes.length, 4);
        assert.equal(decisoes.find((decisao) => decisao.id === 'D2'), undefined);
        const d1 = decisoes.find((decisao) => decisao.id === 'D1');
        assert.equal(d1.texto, 'Email do cliente é único,\nrejeitado quando repetido.');
        assert.equal(d1.secao, 'Dados');
    } finally {
        limpar(raiz);
    }
});

test('editarSecao edita armadilhas.md e recusa outros arquivos', () => {
    const { raiz, contexto } = montarFixture();
    try {
        fs.writeFileSync(caminho(contexto, 'armadilhas.md'), [
            '# Armadilhas',
            '',
            '## Dados / arquivo de texto',
            '',
            '- Arquivo some → sem backup →',
            '  manter cópia.',
            '',
        ].join('\n'));
        gravador.editarSecao(contexto, 'armadilhas.md', 'Dados / arquivo de texto', {
            entradas: ['Arquivo some → sem backup → manter cópia fora da pasta.'],
        });
        const armadilhas = leitor.lerArmadilhas(caminho(contexto, 'armadilhas.md'));
        assert.equal(armadilhas.length, 1);
        assert.equal(armadilhas[0].texto, 'Arquivo some → sem backup → manter cópia fora da pasta.');
        assert.throws(
            () => gravador.editarSecao(contexto, 'padroes-projeto.md', '0. Sobre', { entradas: ['X'] }),
            /só edita seções de decisoes.md e armadilhas.md/,
        );
        assert.throws(
            () => gravador.editarSecao(contexto, 'decisoes.md', 'Seção que não existe', { entradas: ['X'] }),
            /não encontrada/,
        );
    } finally {
        limpar(raiz);
    }
});

test('editarSecao recusa revisão desatualizada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const revisao = gravador.revisao(caminho(contexto, 'decisoes.md'));
        fs.appendFileSync(caminho(contexto, 'decisoes.md'), '\n<!-- alterado fora -->\n');
        assert.throws(
            () => gravador.editarSecao(contexto, 'decisoes.md', 'Dados e domínio', {
                entradas: ['D1: X.'],
            }, { revisaoEsperada: revisao }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- dia de trabalho

test('abrirDia abre o dia e não toca ultima_atualizacao', () => {
    const { raiz, contexto } = montarFixture();
    try {
        escreverEstado(contexto, {});
        const hoje = hojeFortaleza();
        const resultado = gravador.abrirDia(contexto);
        assert.equal(resultado.aberto, true);
        assert.equal(resultado.dia, hoje);
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.equal(estado.yaml.dia_de_trabalho, hoje);
        assert.equal(estado.yaml.status_dia, 'aberto');
        assert.match(estado.yaml.jornada_iniciada_em, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
        assert.equal(estado.yaml.ultima_atualizacao, null);
        const texto = fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8');
        assert.ok(texto.includes('# checkpoint'));
    } finally {
        limpar(raiz);
    }
});

test('abrirDia não reabre o dia de hoje sem confirmação e reabre com ela', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const hoje = hojeFortaleza();
        escreverEstado(contexto, {
            dia_de_trabalho: hoje,
            jornada_iniciada_em: hoje + ' 07:00',
            status_dia: 'aberto',
        });
        const jaAberto = gravador.abrirDia(contexto);
        assert.equal(jaAberto.aberto, false);
        assert.match(jaAberto.motivo, /já está aberto/);
        escreverEstado(contexto, {
            dia_de_trabalho: hoje,
            jornada_iniciada_em: hoje + ' 07:00',
            status_dia: 'fechado',
        });
        assert.throws(() => gravador.abrirDia(contexto), /já foi fechado/);
        const reaberto = gravador.abrirDia(contexto, { confirmacaoHumana: true });
        assert.equal(reaberto.aberto, true);
        assert.equal(leitor.lerEstado(caminho(contexto, 'estado-atual.md')).yaml.status_dia, 'aberto');
    } finally {
        limpar(raiz);
    }
});

test('abrirDia trata dia anterior aberto e fechado, e recusa data futura', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const hoje = hojeFortaleza();
        const ontem = deslocarDia(hoje, -1);
        const amanha = deslocarDia(hoje, 1);
        escreverEstado(contexto, { dia_de_trabalho: ontem, status_dia: 'fechado' });
        assert.equal(gravador.abrirDia(contexto).aberto, true);
        assert.equal(leitor.lerEstado(caminho(contexto, 'estado-atual.md')).yaml.dia_de_trabalho, hoje);
        escreverEstado(contexto, { dia_de_trabalho: ontem, status_dia: 'aberto' });
        assert.throws(() => gravador.abrirDia(contexto), /ficou aberto/);
        assert.equal(gravador.abrirDia(contexto, { confirmacaoHumana: true }).aberto, true);
        escreverEstado(contexto, { dia_de_trabalho: amanha, status_dia: 'aberto' });
        assert.throws(() => gravador.abrirDia(contexto), /futuro/);
    } finally {
        limpar(raiz);
    }
});

test('encerrarDia exige dia aberto e confirmação, fecha e registra no log', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const hoje = hojeFortaleza();
        escreverEstado(contexto, {});
        assert.throws(() => gravador.encerrarDia(contexto, { confirmacaoHumana: true }), /não foi aberto/);
        escreverEstado(contexto, { dia_de_trabalho: hoje, status_dia: 'aberto' });
        assert.throws(() => gravador.encerrarDia(contexto), /confirmação humana/);
        const resultado = gravador.encerrarDia(contexto, { confirmacaoHumana: true });
        assert.equal(resultado.fechado, true);
        assert.equal(resultado.dia, hoje);
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.equal(estado.yaml.status_dia, 'fechado');
        assert.notEqual(estado.yaml.ultima_atualizacao, null);
        const log = leitor.lerLog(caminho(contexto, 'log.md'));
        assert.match(log.entradas[0].texto, /Dia .* encerrado pelo usuário no Gerenciador/);
        const deNovo = gravador.encerrarDia(contexto, { confirmacaoHumana: true });
        assert.equal(deNovo.fechado, false);
        assert.match(deNovo.motivo, /já está fechado/);
    } finally {
        limpar(raiz);
    }
});

test('editarSessao edita os campos, valida e preserva comentários', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const hoje = hojeFortaleza();
        escreverEstado(contexto, {
            ultima_atualizacao: hoje + ' 07:30',
            dia_de_trabalho: hoje,
            jornada_iniciada_em: hoje + ' 07:30',
            status_dia: 'aberto',
        });
        const resultado = gravador.editarSessao(contexto, {
            dia_de_trabalho: hoje,
            status_dia: 'fechado',
        });
        assert.equal(resultado.alterado, true);
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.equal(estado.yaml.status_dia, 'fechado');
        assert.equal(estado.yaml.dia_de_trabalho, hoje);
        assert.equal(estado.yaml.ultima_atualizacao, hoje + ' 07:30');
        const texto = fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8');
        assert.ok(texto.includes('# checkpoint'));
        assert.throws(
            () => gravador.editarSessao(contexto, { dia_de_trabalho: '09/12/2026' }),
            /Dia de trabalho inválido/,
        );
        assert.throws(
            () => gravador.editarSessao(contexto, { dia_de_trabalho: deslocarDia(hoje, 1) }),
            /futura/,
        );
        assert.throws(
            () => gravador.editarSessao(contexto, { status_dia: 'pausado' }),
            /Status do dia inválido/,
        );
        assert.throws(
            () => gravador.editarSessao(contexto, { ultima_atualizacao: hoje + ' 07:00' }),
            /não pode ser anterior/,
        );
        assert.throws(
            () => gravador.editarSessao(contexto, { campo_que_nao_existe: 'x' }),
            /Campo desconhecido/,
        );
        assert.throws(() => gravador.editarSessao(contexto, {}), /ao menos um campo/);
    } finally {
        limpar(raiz);
    }
});

test('editarSessao insere a chave quando ela não existe no bloco', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const linhas = [
            '# Estado atual',
            '',
            '```yaml',
            'ultima_atualizacao: null',
            'dia_de_trabalho: null',
            'status_dia: null',
            '```',
            '',
        ];
        fs.writeFileSync(caminho(contexto, 'estado-atual.md'), linhas.join('\n'));
        gravador.editarSessao(contexto, { jornada_iniciada_em: hojeFortaleza() + ' 08:00' });
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.equal(estado.yaml.jornada_iniciada_em, hojeFortaleza() + ' 08:00');
        const texto = fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8');
        assert.ok(texto.indexOf('jornada_iniciada_em:') < texto.indexOf('```', texto.indexOf('jornada_iniciada_em:')));
    } finally {
        limpar(raiz);
    }
});

test('abrirDia recusa revisão desatualizada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        escreverEstado(contexto, {});
        const revisao = gravador.revisao(caminho(contexto, 'estado-atual.md'));
        fs.appendFileSync(caminho(contexto, 'estado-atual.md'), '\n<!-- alterado fora -->\n');
        assert.throws(
            () => gravador.abrirDia(contexto, { revisaoEsperada: revisao }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(raiz);
    }
});
