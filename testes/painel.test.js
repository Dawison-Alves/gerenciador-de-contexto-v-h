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
        + '\n;globalThis.__editarItemPadraoInline = typeof editarItemPadraoInline;'
        + '\n;globalThis.__mostrarToast = typeof mostrarToast;'
        + '\n;globalThis.__configurarBotaoTopo = typeof configurarBotaoTopo;',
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
        mostrarToast: caixa.__mostrarToast,
        configurarBotaoTopo: caixa.__configurarBotaoTopo,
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

test('1.5.0: "Editar seção" abre o formulário logo abaixo do botão clicado', () => {
    const { fonte } = carregarPainel();
    // Antes o painel era jogado no fim da caixa do padrão inteiro
    // (caixa.append(painel)) — parecia que o botão não fazia nada.
    assert.equal(fonte.includes('caixa.append(painel)'), false);
    assert.equal(fonte.includes('botaoEditar.after(painel)'), true);
    assert.equal(fonte.includes('scrollIntoView'), true);
    // Trocar de seção abre a nova sem precisar de dois cliques.
    assert.equal(fonte.includes('const mesmo = aberto.dataset.secao === secao.titulo'), true);
    // Validação vazia e erro de gravação avisam em vez de silenciar.
    assert.equal(fonte.includes("mostrarToast('Informe o título da seção e ao menos um item.', 'erro')"), true);
    assert.equal(fonte.includes("mostrarToast('Seção \"' + tituloNovo.trim() + '\" salva.', 'ok')"), true);
});

test('1.5.0: toast de confirmação/negação e botão voltar ao topo', () => {
    const { fonte, mostrarToast, configurarBotaoTopo } = carregarPainel();
    assert.equal(mostrarToast, 'function');
    assert.equal(configurarBotaoTopo, 'function');
    // O toast é chamado nas confirmações (gravação, padrão criado/aplicado)
    // e nas negações (erro de gravação).
    assert.equal(fonte.includes("mostrarToast(mensagem, 'ok')"), true);
    assert.equal(fonte.includes("mostrarToast(erro.message, 'erro')"), true);
    // O botão de topo existe no HTML e só aparece depois de rolar.
    const html = fs.readFileSync(path.join(__dirname, '..', 'tela', 'index.html'), 'utf8');
    assert.equal(html.includes('id="btn-topo"'), true);
    assert.equal(html.includes('id="toast"'), true);
    assert.equal(fonte.includes('window.scrollY < 400'), true);
    assert.equal(fonte.includes("window.scrollTo({ top: 0, behavior: 'smooth' })"), true);
    // O botão de aplicação do padrão fica no topo do formulário.
    assert.equal(fonte.includes('form.append(botao, caixaCampo)'), true);
});

test('1.5.0: mostrarToast preenche o texto e a classe de ok/erro', () => {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8');
    const criado = [];
    const caixa = {
        document: {
            querySelector: (seletor) => (seletor === '#toast' ? (criado[0] || null) : null),
            querySelectorAll: () => [],
            addEventListener: () => {},
            createElement: () => {
                const el = {
                    classList: { add: () => {}, remove: () => {} },
                    setAttribute: () => {},
                    textContent: '',
                    className: '',
                };
                criado.push(el);
                return el;
            },
            body: { appendChild: (el) => { criado[0] = el; } },
        },
        window: {},
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        setInterval: () => 0,
        clearInterval: () => {},
        setTimeout: () => 0,
        clearTimeout: () => {},
        console,
    };
    vm.createContext(caixa);
    vm.runInContext(fonte + '\n;globalThis.__toastFn = mostrarToast;', caixa);
    caixa.__toastFn('Seção salva.', 'ok');
    assert.equal(criado[0].textContent, 'Seção salva.');
    assert.match(criado[0].className, /toast visivel ok/);
    caixa.__toastFn('Falha ao editar a seção.', 'erro');
    assert.match(criado[0].className, /erro/);
});

test('1.5.0: tokens do Filament escuro no CSS', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    // Filament escuro: fundo zinc-950, painel zinc-900, borda zinc-800,
    // primária indigo-500; claro: primária indigo-600.
    assert.equal(css.includes('--fundo: #09090b'), true);
    assert.equal(css.includes('--card: #18181b'), true);
    assert.equal(css.includes('--borda: #27272a'), true);
    assert.equal(css.includes('--azul: #6366f1'), true);
    assert.equal(css.includes('--azul: #4f46e5'), true);
    assert.equal(css.includes('.toast'), true);
    assert.equal(css.includes('.btn-topo'), true);
    assert.equal(css.includes(':focus-visible'), true);
    // Aba ativa com underline (estilo Filament), não botão preenchido.
    assert.equal(css.includes('box-shadow: inset 0 -2px 0 var(--azul)'), true);
});
