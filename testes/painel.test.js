'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/**
 * Carrega `tela/painel.js` num contexto `vm` sem DOM real: o arquivo só
 * define constantes e funções no topo, então basta um `document`/`window`/
 * `localStorage` de mentira para ele avaliar. A sonda no fim expõe o que o
 * teste precisa conferir (a lista de abas não é exportada pelo arquivo).
 */
function carregarPainel() {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8');
    const caixa = {
        document: {
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: () => {},
            createElement: () => { throw new Error('sem DOM neste teste'); },
        },
        window: {},
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        setInterval: () => 0,
        clearInterval: () => {},
        console,
    };
    vm.createContext(caixa);
    vm.runInContext(
        fonte
        + '\n;globalThis.__ABAS = ABAS;'
        + '\n;globalThis.__desenharMapa = typeof desenharMapa;'
        + '\n;globalThis.__desenharPadroesMapa = typeof desenharPadroesMapa;'
        + '\n;globalThis.__rotuloSecao = typeof rotuloSecao;'
        + '\n;globalThis.__editarSecaoPadraoInline = typeof editarSecaoPadraoInline;'
        + '\n;globalThis.__editarItemPadraoInline = typeof editarItemPadraoInline;',
        caixa,
    );
    // Os valores vêm de outro reino (vm): normaliza via JSON para o
    // deepStrictEqual não reclamar de protótipo diferente.
    return {
        fonte,
        abas: JSON.parse(JSON.stringify(caixa.__ABAS)),
        desenharMapa: caixa.__desenharMapa,
        desenharPadroesMapa: caixa.__desenharPadroesMapa,
        rotuloSecao: caixa.__rotuloSecao,
        editarSecaoPadraoInline: caixa.__editarSecaoPadraoInline,
        editarItemPadraoInline: caixa.__editarItemPadraoInline,
    };
}

test('abas: Mapa logo antes de Sobre, sem "Padrões e Mapa"', () => {
    const { fonte, abas, desenharMapa, desenharPadroesMapa } = carregarPainel();
    assert.deepEqual(
        abas.map((aba) => aba[1]),
        ['Pendências', 'Estado e Log', 'Decisões', 'Armadilhas', 'Telas', 'Padrões', 'Projetos', 'Instalar', 'Mapa', 'Sobre'],
    );
    const indiceMapa = abas.findIndex((aba) => aba[0] === 'padroes');
    const indiceSobre = abas.findIndex((aba) => aba[0] === 'sobre');
    assert.equal(indiceSobre, indiceMapa + 1);
    assert.equal(desenharMapa, 'function');
    assert.equal(desenharPadroesMapa, 'undefined');
    assert.equal(fonte.includes('Padrões e Mapa'), false);
    assert.equal(fonte.includes('desenharPadroesMapa'), false);
});

test('seções: rótulo "Seção N — título" e edição da seção inteira na aba Padrões', () => {
    const { fonte, rotuloSecao, editarSecaoPadraoInline, editarItemPadraoInline } = carregarPainel();
    assert.equal(rotuloSecao, 'function');
    assert.equal(editarSecaoPadraoInline, 'function');
    assert.equal(editarItemPadraoInline, 'function');
    // O rótulo usa "Seção" (nunca "sessão") para os blocos `##`.
    assert.equal(fonte.includes('Seção '), true);
    assert.equal(fonte.includes('Editar seção'), true);
    // A lista de itens da seção usa o texto da entrada agrupada.
    assert.equal(fonte.includes('entrada.texto'), true);
    // A edição de item usa área de texto (a entrada pode ter várias linhas).
    assert.equal(fonte.includes('campoTextareaRotulado'), true);
    // A edição da seção chama o IPC novo.
    assert.equal(fonte.includes('editarSecaoPadrao'), true);
});
