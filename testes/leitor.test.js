'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');

const FIXTURA = path.join(__dirname, 'fixtures', 'projeto');
const CONTEXTO = path.join(FIXTURA, 'contexto');
const MODELO = path.join(__dirname, '..', 'modelo-contexto', 'contexto');
const REAL_FIXTURA = fs.realpathSync(FIXTURA);
const REAL_CONTEXTO = fs.realpathSync(CONTEXTO);

test('normalizar remove acentos e espaços', () => {
    assert.equal(leitor.normalizar('  Concluídas  '), 'concluidas');
    assert.equal(leitor.normalizar('ANÁLISE'), 'analise');
});

test('dividirLinha respeita pipe escapado', () => {
    assert.deepEqual(leitor.dividirLinha('| A \\| B | C |'), ['A | B', 'C']);
    assert.deepEqual(leitor.dividirLinha('|---|---|'), ['---', '---']);
});

test('resolverPasta aceita a raiz e a própria pasta do contexto', () => {
    assert.deepEqual(leitor.resolverPasta(FIXTURA), { raiz: REAL_FIXTURA, contexto: REAL_CONTEXTO });
    assert.deepEqual(leitor.resolverPasta(CONTEXTO), { raiz: REAL_CONTEXTO, contexto: REAL_CONTEXTO });
});

test('resolverPasta recusa pasta sem contexto e caminho inexistente', () => {
    assert.equal(leitor.resolverPasta(path.join(__dirname, 'fixtures')), null);
    assert.equal(leitor.resolverPasta(path.join(FIXTURA, 'nao-existe')), null);
    assert.equal(leitor.resolverPasta('   '), null);
});

test('lerPendencias interpreta as três seções e os campos', () => {
    const p = leitor.lerPendencias(path.join(CONTEXTO, 'pendencias.md'));

    assert.equal(p.ativas.length, 3);
    assert.equal(p.concluidas.length, 1);
    assert.equal(p.descartadas.length, 1);
    assert.deepEqual(p.contagem, { pendente: 1, parcial: 1, analise: 1 });
    assert.equal(p.ativasCalculadas, 3);
    assert.equal(p.ativasDeclaradas, 3);
    assert.equal(p.ultimoId, 'P-012');

    const p002 = p.ativas.find((item) => item.id === 'P-002');
    assert.equal(p002.titulo, 'Ajustar layout | tabela');
    assert.equal(p002.status, 'parcial');
    assert.equal(p002.origem, 'codigo');

    assert.equal(p.concluidas[0].status, 'concluido');
    assert.equal(p.concluidas[0].evidencia, 'abc123');
    assert.equal(p.descartadas[0].status, 'descartado');
});

test('lerPendencias aceita o template vazio sem pendências fantasmas', () => {
    const p = leitor.lerPendencias(path.join(MODELO, 'pendencias.md'));

    assert.equal(p.ativas.length, 0);
    assert.equal(p.concluidas.length, 0);
    assert.equal(p.descartadas.length, 0);
    assert.equal(p.ativasCalculadas, 0);
    assert.equal(p.ativasDeclaradas, 0);
    assert.equal(p.ultimoId, 'P-000');
});

test('lerPendencias sinaliza inconsistência na contagem declarada', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-'));
    const arquivo = path.join(pasta, 'pendencias.md');
    try {
        fs.writeFileSync(arquivo, [
            '- Ativas: 9',
            '',
            '## Ativas',
            '',
            '| ID | Pri | Status | Título |',
            '|---|---:|---|---|',
            '| P-001 | 1 | pendente | Algo |',
        ].join('\n'));
        const p = leitor.lerPendencias(arquivo);
        assert.equal(p.ativasDeclaradas, 9);
        assert.equal(p.ativasCalculadas, 1);
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
});

test('lerEstado lê o yaml e as anotações manuais', () => {
    const e = leitor.lerEstado(path.join(CONTEXTO, 'estado-atual.md'));

    assert.equal(e.existe, true);
    assert.equal(e.yaml.ultima_atualizacao, '2026-01-07 10:00');
    assert.equal(e.yaml.dia_de_trabalho, '2026-01-07');
    assert.equal(e.yaml.jornada_iniciada_em, null);
    assert.equal(e.yaml.status_dia, 'aberto');
    assert.deepEqual(e.anotacoes, [
        { id: 'P-010', texto: 'Melhorar busca', linhas: ['Melhorar busca'] },
        { id: null, texto: 'Ideia sem id', linhas: ['Ideia sem id'] },
    ]);
});

test('lerEstado do template devolve yaml nulo e nenhuma anotação', () => {
    const e = leitor.lerEstado(path.join(MODELO, 'estado-atual.md'));

    assert.equal(e.existe, true);
    assert.equal(e.yaml.ultima_atualizacao, null);
    assert.equal(e.yaml.jornada_iniciada_em, null);
    assert.deepEqual(e.anotacoes, []);
});

test('lerEstado de arquivo inexistente não quebra', () => {
    const e = leitor.lerEstado(path.join(CONTEXTO, 'nao-existe.md'));
    assert.deepEqual(e, { existe: false, yaml: {}, anotacoes: [] });
});

test('listarPastas marca a pasta que tem contexto', () => {
    const lista = leitor.listarPastas(FIXTURA);

    assert.equal(lista.caminho, REAL_FIXTURA);
    assert.deepEqual(lista.pastas.map((pasta) => pasta.nome), ['contexto']);
    assert.equal(lista.pastas[0].temContexto, true);
    assert.equal(lista.temContexto, true);
});
