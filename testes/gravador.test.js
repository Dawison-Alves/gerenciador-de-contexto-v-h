'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');
const gravador = require('../nucleo/gravador');

const FIXTURA = path.join(__dirname, 'fixtures', 'projeto', 'contexto', 'pendencias.md');

function copiarFixture() {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-'));
    const arquivo = path.join(pasta, 'pendencias.md');
    fs.copyFileSync(FIXTURA, arquivo);
    return { pasta, arquivo };
}

function limpar(pasta) {
    fs.rmSync(pasta, { recursive: true, force: true });
}

test('altera somente a célula Status e preserva o pipe escapado', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const resultado = gravador.alterarStatus(
            arquivo,
            'P-001',
            'análise',
            gravador.revisao(arquivo),
        );

        assert.equal(resultado.alterado, true);
        assert.equal(resultado.statusAnterior, 'pendente');
        assert.equal(resultado.statusNovo, 'analise');
        assert.equal(resultado.ativas, 3);

        const p = leitor.lerPendencias(arquivo);
        assert.equal(p.ativas.find((item) => item.id === 'P-001').status, 'analise');
        assert.equal(p.ativas.find((item) => item.id === 'P-002').titulo, 'Ajustar layout | tabela');
        assert.equal(p.ativasDeclaradas, 3);

        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.ok(texto.includes('| P-001 | 9 | analise | anotacao | Corrigir login |'));
        assert.ok(texto.includes('| P-002 | 5 | parcial | codigo | Ajustar layout \\| tabela |'));
        assert.equal(fs.readdirSync(pasta).filter((nome) => nome.endsWith('.tmp')).length, 0);
    } finally {
        limpar(pasta);
    }
});

test('concluir move para Concluídas e reabrir volta para Ativas com o mesmo ID', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const concluido = gravador.alterarStatus(
            arquivo,
            'P-001',
            'concluido',
            gravador.revisao(arquivo),
        );
        assert.equal(concluido.alterado, true);
        assert.equal(concluido.ativas, 2);
        assert.equal(concluido.movidoPara, 'Concluídas');

        const depois = leitor.lerPendencias(arquivo);
        assert.equal(depois.ativasCalculadas, 2);
        assert.equal(depois.ativasDeclaradas, 2);
        assert.equal(depois.contagem.pendente, 0);
        assert.equal(depois.ativas.find((item) => item.id === 'P-001'), undefined);
        assert.equal(depois.concluidas.length, 2); // a original + a movida
        assert.equal(depois.concluidas.find((item) => item.id === 'P-001').titulo, 'Corrigir login');

        const reaberto = gravador.alterarStatus(
            arquivo,
            'P-001',
            'pendente',
            concluido.revisao,
        );
        assert.equal(reaberto.ativas, 3);
        assert.equal(reaberto.movidoPara, 'Ativas');

        const final = leitor.lerPendencias(arquivo);
        assert.equal(final.ativasDeclaradas, 3);
        assert.equal(final.ativas.find((item) => item.id === 'P-001').status, 'pendente');
        assert.equal(final.concluidas.length, 1);
    } finally {
        limpar(pasta);
    }
});

test('descartar move para Descartadas', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const resultado = gravador.alterarStatus(
            arquivo,
            'P-002',
            'descartado',
            gravador.revisao(arquivo),
        );
        assert.equal(resultado.alterado, true);
        assert.equal(resultado.movidoPara, 'Descartadas');
        assert.equal(resultado.ativas, 2);

        const depois = leitor.lerPendencias(arquivo);
        assert.equal(depois.ativas.find((item) => item.id === 'P-002'), undefined);
        assert.equal(depois.descartadas.length, 2);
        assert.equal(depois.descartadas.find((item) => item.id === 'P-002').titulo, 'Ajustar layout | tabela');
        assert.equal(depois.ativasDeclaradas, 2);
    } finally {
        limpar(pasta);
    }
});

test('recusa gravar quando o arquivo mudou fora do app', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const revisao = gravador.revisao(arquivo);
        fs.appendFileSync(arquivo, '\n');

        assert.throws(
            () => gravador.alterarStatus(arquivo, 'P-001', 'parcial', revisao),
            /mudou fora do Gerenciador/,
        );

        const p = leitor.lerPendencias(arquivo);
        assert.equal(p.ativas.find((item) => item.id === 'P-001').status, 'pendente');
    } finally {
        limpar(pasta);
    }
});

test('reabrir move de Concluídas/Descartadas para Ativas com o mesmo ID', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const reaberto = gravador.alterarStatus(
            arquivo,
            'P-005',
            'pendente',
            gravador.revisao(arquivo),
        );
        assert.equal(reaberto.alterado, true);
        assert.equal(reaberto.movidoPara, 'Ativas');
        assert.equal(reaberto.ativas, 4);

        const depois = leitor.lerPendencias(arquivo);
        assert.equal(depois.ativas.find((item) => item.id === 'P-005').status, 'pendente');
        assert.equal(depois.descartadas.length, 0);
        assert.equal(depois.ativasDeclaradas, 4);
    } finally {
        limpar(pasta);
    }
});

test('valida ID, status e nome do arquivo', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        assert.throws(
            () => gravador.alterarStatus(arquivo, 'X-1', 'pendente', null),
            /ID inválido/,
        );
        assert.throws(
            () => gravador.alterarStatus(arquivo, 'P-001', 'feito', null),
            /Status inválido/,
        );
        assert.throws(
            () => gravador.alterarStatus(path.join(pasta, 'outro.md'), 'P-001', 'pendente', null),
            /só altera o arquivo pendencias.md/,
        );
    } finally {
        limpar(pasta);
    }
});

test('preserva BOM e quebras de linha CRLF', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-'));
    const arquivo = path.join(pasta, 'pendencias.md');
    const conteudo = '\uFEFF' + [
        '- Ativas: 1',
        '',
        '## Ativas',
        '',
        '| ID | Pri | Status | Título |',
        '|---|---:|---|---|',
        '| P-001 | 1 | pendente | Algo |',
    ].join('\r\n') + '\r\n';
    fs.writeFileSync(arquivo, conteudo, 'utf8');
    try {
        const resultado = gravador.alterarStatus(
            arquivo,
            'P-001',
            'analise',
            gravador.revisao(arquivo),
        );
        assert.equal(resultado.ativas, 1);

        const bruto = fs.readFileSync(arquivo);
        assert.equal(bruto[0], 0xEF);
        assert.equal(bruto[1], 0xBB);
        assert.equal(bruto[2], 0xBF);
        const texto = bruto.toString('utf8');
        assert.ok(texto.includes('\r\n'));
        assert.ok(!/[^\r]\n/.test(texto));
        assert.ok(texto.includes('| P-001 | 1 | analise | Algo |'));
        assert.ok(texto.includes('- Ativas: 1'));
    } finally {
        limpar(pasta);
    }
});

test('altera mesmo sem a linha - Ativas e devolve aviso', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-'));
    const arquivo = path.join(pasta, 'pendencias.md');
    fs.writeFileSync(arquivo, [
        '## Ativas',
        '',
        '| ID | Pri | Status | Título |',
        '|---|---:|---|---|',
        '| P-001 | 1 | pendente | Algo |',
    ].join('\n'));
    try {
        const resultado = gravador.alterarStatus(
            arquivo,
            'P-001',
            'concluido',
            gravador.revisao(arquivo),
        );
        assert.equal(resultado.alterado, true);
        assert.equal(resultado.ativas, 0);
        assert.match(resultado.aviso, /não foi encontrada/);
        assert.ok(fs.readFileSync(arquivo, 'utf8').includes('| P-001 | 1 | concluido | Algo |'));
    } finally {
        limpar(pasta);
    }
});

test('não reescreve o arquivo quando o status é o mesmo', () => {
    const { pasta, arquivo } = copiarFixture();
    try {
        const antes = fs.readFileSync(arquivo, 'utf8');
        const resultado = gravador.alterarStatus(
            arquivo,
            'P-002',
            'parcial',
            gravador.revisao(arquivo),
        );
        assert.equal(resultado.alterado, false);
        assert.equal(fs.readFileSync(arquivo, 'utf8'), antes);
    } finally {
        limpar(pasta);
    }
});

/* ---------- Decisões: editar e excluir (1.6.0) ---------- */

const DECISOES_FIXTURA = `# Decisões

## Produto e escopo

- D1: Usar Laravel sem Vite.
  Continuação da D1, segunda linha.
- D2: Preço de lançamento R$ 49,90.

## Propostas não aprovadas

- P-CPF (proposta, NÃO aprovada, não implementar): Adicionar campo CPF ao cadastro.
`;

function montarContextoDecisoes() {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-decisoes-'));
    const contexto = path.join(raiz, 'contexto');
    fs.mkdirSync(contexto, { recursive: true });
    fs.writeFileSync(path.join(contexto, 'pendencias.md'), '# Pendências\n', 'utf8');
    fs.writeFileSync(path.join(contexto, 'decisoes.md'), DECISOES_FIXTURA, 'utf8');
    return { raiz, arquivo: path.join(contexto, 'decisoes.md') };
}

test('editarDecisao reescreve o texto da D1 e preserva a continuação removida', () => {
    const { raiz, arquivo } = montarContextoDecisoes();
    try {
        const resultado = gravador.editarDecisao(
            raiz, 'D1', 'Usar Laravel com Vite.', gravador.revisao(arquivo),
        );
        assert.equal(resultado.id, 'D1');
        assert.equal(resultado.secao, 'Produto e escopo');
        const decisoes = leitor.lerDecisoes(arquivo);
        assert.equal(decisoes.find((d) => d.id === 'D1').texto, 'Usar Laravel com Vite.');
        assert.equal(decisoes.find((d) => d.id === 'D2').texto, 'Preço de lançamento R$ 49,90.');
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.ok(texto.includes('- D1: Usar Laravel com Vite.'));
        assert.equal(texto.includes('Continuação da D1'), false);
        assert.equal(fs.readdirSync(path.dirname(arquivo)).filter((n) => n.endsWith('.tmp')).length, 0);
    } finally {
        limpar(raiz);
    }
});

test('editarDecisao edita proposta preservando o marcador P- e aceita texto multi-linha', () => {
    const { raiz, arquivo } = montarContextoDecisoes();
    try {
        const resultado = gravador.editarDecisao(
            raiz, 'P-CPF', 'Adicionar campo CPF e RG ao cadastro.\nSó depois do lançamento.',
            gravador.revisao(arquivo),
        );
        assert.equal(resultado.id, 'P-CPF');
        const propostas = leitor.lerDecisoes(arquivo).filter((d) => d.proposta);
        assert.equal(propostas.length, 1);
        assert.equal(propostas[0].propostaId, 'P-CPF');
        assert.match(propostas[0].texto, /Adicionar campo CPF e RG/);
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.ok(texto.includes('- P-CPF (proposta, NÃO aprovada, não implementar): Adicionar campo CPF e RG ao cadastro.'));
        assert.ok(texto.includes('  Só depois do lançamento.'));
    } finally {
        limpar(raiz);
    }
});

test('editarDecisao recusa ID inexistente e texto vazio', () => {
    const { raiz, arquivo } = montarContextoDecisoes();
    try {
        assert.throws(
            () => gravador.editarDecisao(raiz, 'D99', 'Texto.', gravador.revisao(arquivo)),
            /não encontrada/,
        );
        assert.throws(
            () => gravador.editarDecisao(raiz, 'D1', '   ', gravador.revisao(arquivo)),
            /Texto da decisão/,
        );
        assert.equal(fs.readFileSync(arquivo, 'utf8'), DECISOES_FIXTURA);
    } finally {
        limpar(raiz);
    }
});

test('excluirDecisao remove a entrada inteira, com as continuações, sem apagar a seção', () => {
    const { raiz, arquivo } = montarContextoDecisoes();
    try {
        const resultado = gravador.excluirDecisao(raiz, 'D1', gravador.revisao(arquivo));
        assert.equal(resultado.id, 'D1');
        const decisoes = leitor.lerDecisoes(arquivo);
        assert.equal(decisoes.find((d) => d.id === 'D1'), undefined);
        assert.equal(decisoes.find((d) => d.id === 'D2').texto, 'Preço de lançamento R$ 49,90.');
        assert.equal(decisoes.filter((d) => d.proposta).length, 1);
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.equal(texto.includes('Continuação da D1'), false);
        assert.ok(texto.includes('## Produto e escopo'));
        assert.ok(texto.includes('## Propostas não aprovadas'));
    } finally {
        limpar(raiz);
    }
});

test('excluirDecisao remove proposta e recusa revisão desatualizada', () => {
    const { raiz, arquivo } = montarContextoDecisoes();
    try {
        const resultado = gravador.excluirDecisao(raiz, 'p-cpf', gravador.revisao(arquivo));
        assert.equal(resultado.id, 'P-CPF');
        assert.equal(leitor.lerDecisoes(arquivo).filter((d) => d.proposta).length, 0);
        assert.throws(
            () => gravador.excluirDecisao(raiz, 'D2', { revisaoEsperada: { hash: 'desatualizado' } }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(raiz);
    }
});
