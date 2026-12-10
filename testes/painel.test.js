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
        + '\n;globalThis.__abrirModalEditarSecaoPadrao = typeof abrirModalEditarSecaoPadrao;'
        + '\n;globalThis.__abrirModalEditarItemPadrao = typeof abrirModalEditarItemPadrao;'
        + '\n;globalThis.__abrirModal = typeof abrirModal;'
        + '\n;globalThis.__fecharModal = typeof fecharModal;'
        + '\n;globalThis.__confirmarModal = typeof confirmarModal;'
        + '\n;globalThis.__desenharBarraAcoes = typeof desenharBarraAcoes;'
        + '\n;globalThis.__aplicarTema = typeof aplicarTema;'
        + '\n;globalThis.__temaDerivado = typeof temaDerivado;'
        + '\n;globalThis.__abrirModalEditarDecisao = typeof abrirModalEditarDecisao;'
        + '\n;globalThis.__excluirDecisao = typeof excluirDecisao;'
        + '\n;globalThis.__abrirModalNovaDecisao = typeof abrirModalNovaDecisao;'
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
        abrirModalEditarSecaoPadrao: caixa.__abrirModalEditarSecaoPadrao,
        abrirModalEditarItemPadrao: caixa.__abrirModalEditarItemPadrao,
        abrirModal: caixa.__abrirModal,
        fecharModal: caixa.__fecharModal,
        confirmarModal: caixa.__confirmarModal,
        desenharBarraAcoes: caixa.__desenharBarraAcoes,
        aplicarTema: caixa.__aplicarTema,
        temaDerivado: caixa.__temaDerivado,
        abrirModalEditarDecisao: caixa.__abrirModalEditarDecisao,
        excluirDecisao: caixa.__excluirDecisao,
        abrirModalNovaDecisao: caixa.__abrirModalNovaDecisao,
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

test('seções: rótulo "Seção N — título" e edição da seção inteira na aba Padrões (em modal)', () => {
    const { fonte, rotuloSecao, abrirModalEditarSecaoPadrao, abrirModalEditarItemPadrao } = carregarPainel();
    assert.equal(rotuloSecao, 'function');
    assert.equal(abrirModalEditarSecaoPadrao, 'function');
    assert.equal(abrirModalEditarItemPadrao, 'function');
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

test('1.6.0: "Editar seção" abre em modal, não em formulário dentro da tela', () => {
    const { fonte } = carregarPainel();
    // A 1.5.0 abria o formulário logo abaixo do botão (botaoEditar.after);
    // a 1.6.0 abre tudo em modal — nenhum formulário inline sobra.
    assert.equal(fonte.includes('caixa.append(painel)'), false);
    assert.equal(fonte.includes('botaoEditar.after(painel)'), false);
    assert.equal(fonte.includes('scrollIntoView'), false);
    assert.equal(fonte.includes('abrirModal('), true);
    assert.equal(fonte.includes('abrirModalEditarSecaoPadrao'), true);
    // Validação vazia e erro de gravação avisam em vez de silenciar.
    assert.equal(fonte.includes("mostrarToast('Informe o título da seção e ao menos um item.', 'erro')"), true);
    assert.equal(fonte.includes("mostrarToast('Seção \"' + tituloNovo.trim() + '\" salva.', 'ok')"), true);
});

test('1.6.0: nenhuma confirmação usa window.confirm nem window.prompt', () => {
    const { fonte, confirmarModal, abrirModal, fecharModal } = carregarPainel();
    assert.equal(confirmarModal, 'function');
    assert.equal(abrirModal, 'function');
    assert.equal(fecharModal, 'function');
    assert.equal(fonte.includes('window.confirm'), false);
    assert.equal(fonte.includes('window.prompt'), false);
    // A confirmação é um modal com Confirmar/Cancelar e fecha com Esc.
    assert.equal(fonte.includes("'Confirmar'"), true);
    assert.equal(fonte.includes("'Cancelar'"), true);
    assert.equal(fonte.includes("evento.key === 'Escape'"), true);
});

test('1.6.0: barra de ações no topo e modal no HTML', () => {
    const { fonte, desenharBarraAcoes } = carregarPainel();
    assert.equal(desenharBarraAcoes, 'function');
    const html = fs.readFileSync(path.join(__dirname, '..', 'tela', 'index.html'), 'utf8');
    assert.equal(html.includes('id="barra-acoes"'), true);
    assert.equal(html.includes('id="modal"'), true);
    assert.equal(html.includes('id="modal-titulo"'), true);
    assert.equal(html.includes('id="modal-conteudo"'), true);
    assert.equal(html.includes('id="modal-fechar"'), true);
    // A barra lateral tem a navegação e o seletor de tema.
    assert.equal(html.includes('class="lateral"'), true);
    assert.equal(html.includes('id="campo-tema"'), true);
    // Cada aba contribui com ações para a barra do topo.
    assert.equal(fonte.includes('acoesDaAba'), true);
    assert.equal(fonte.includes("abrirModalNovaPendencia"), true);
    assert.equal(fonte.includes("abrirModalNovaDecisao"), true);
    assert.equal(fonte.includes("abrirModalNovoPadrao"), true);
    assert.equal(fonte.includes("abrirModalAplicarPadrao"), true);
    assert.equal(fonte.includes("abrirModalSalvarProjeto"), true);
    assert.equal(fonte.includes("abrirModalInstalar"), true);
    // Nenhum formulário de criação/edição fica no fim de uma aba.
    assert.equal(fonte.includes('desenharFormNovaPendencia'), false);
    assert.equal(fonte.includes('desenharAplicarPadrao'), false);
});

test('1.6.0: decisões gerenciáveis como os padrões (adicionar, editar, excluir)', () => {
    const { fonte, abrirModalEditarDecisao, excluirDecisao, abrirModalNovaDecisao } = carregarPainel();
    assert.equal(abrirModalNovaDecisao, 'function');
    assert.equal(abrirModalEditarDecisao, 'function');
    assert.equal(excluirDecisao, 'function');
    assert.equal(fonte.includes('editarDecisao'), true);
    assert.equal(fonte.includes('excluirDecisao'), true);
    // Os canais IPC vivem no processo principal.
    const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.equal(main.includes('painel:editarDecisao'), true);
    assert.equal(main.includes('painel:excluirDecisao'), true);
    assert.equal(fonte.includes("'Editar'"), true);
    assert.equal(fonte.includes("'Excluir'"), true);
    assert.equal(fonte.includes('Editar seção'), true);
});

test('1.6.0: temas com 2 cores, padrão neutro e sem roxo', () => {
    const { fonte, aplicarTema, temaDerivado } = carregarPainel();
    assert.equal(aplicarTema, 'function');
    assert.equal(temaDerivado, 'function');
    assert.equal(fonte.includes('TEMAS'), true);
    assert.equal(fonte.includes("TEMA_PADRAO = 'neutro'"), true);
    // Nenhum tema usa o roxo brilhante da 1.5.0.
    assert.equal(fonte.includes('#6366f1'), false);
    assert.equal(fonte.includes('#4f46e5'), false);
    assert.equal(fonte.includes('#7c3aed'), false);
    // O tema persiste no localStorage e é lido na abertura.
    assert.equal(fonte.includes('CHAVE_TEMA'), true);
    assert.equal(fonte.includes('carregarTema'), true);
    assert.equal(fonte.includes('configurarTema'), true);
});

test('1.6.0: temaDerivado deriva card/texto/borda das 2 cores', () => {
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8');
    const caixa = {
        document: {
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: () => {},
            createElement: () => { throw new Error('sem DOM neste teste'); },
            documentElement: { style: { setProperty: () => {} } },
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
        + '\n;globalThis.__temaDerivado = temaDerivado;'
        + '\n;globalThis.__hexParaRgb = hexParaRgb;'
        + '\n;globalThis.__TEMAS = TEMAS;',
        caixa,
    );
    const derivado = JSON.parse(JSON.stringify(caixa.__temaDerivado('#475569', '#f4f4f5')));
    assert.equal(derivado['--azul'], '#475569');
    assert.equal(derivado['--fundo'], '#f4f4f5');
    assert.equal(typeof derivado['--card'], 'string');
    assert.equal(typeof derivado['--texto'], 'string');
    assert.equal(typeof derivado['--borda'], 'string');
    // Fundo claro gera texto escuro; fundo escuro gera texto claro.
    assert.equal(caixa.__temaDerivado('#475569', '#f4f4f5')['--texto'], '#1c2024');
    assert.equal(caixa.__temaDerivado('#475569', '#18181b')['--texto'], '#f4f4f5');
    // hex inválido vira o cinza neutro, sem quebrar.
    assert.deepEqual(JSON.parse(JSON.stringify(caixa.__hexParaRgb('zzz'))), [71, 85, 105]);
    // Todo tema tem só 2 cores (primária + fundo).
    const temas = JSON.parse(JSON.stringify(caixa.__TEMAS));
    assert.equal(temas.length >= 2, true);
    for (const tema of temas) {
        assert.equal(typeof tema.primaria, 'string');
        assert.equal(typeof tema.fundo, 'string');
        assert.match(tema.primaria, /^#[0-9a-f]{6}$/);
        assert.match(tema.fundo, /^#[0-9a-f]{6}$/);
    }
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
    // O botão de aplicação do padrão fica no topo do modal, não no fim da aba.
    assert.equal(fonte.includes('formAplicarPadrao'), true);
    assert.equal(fonte.includes('abrirModalAplicarPadrao'), true);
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

test('1.6.0: tokens neutros no CSS, sem o Filament escuro da 1.5.0', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    // Neutro claro: fundo zinc-100, card branco, borda zinc-200, primária slate-600.
    assert.equal(css.includes('--fundo: #f4f4f5'), true);
    assert.equal(css.includes('--card: #ffffff'), true);
    assert.equal(css.includes('--borda: #e5e7eb'), true);
    assert.equal(css.includes('--azul: #475569'), true);
    // O Filament escuro da 1.5.0 saiu: sem fundo zinc-950, sem indigo.
    assert.equal(css.includes('--fundo: #09090b'), false);
    assert.equal(css.includes('--card: #18181b'), false);
    assert.equal(css.includes('--borda: #27272a'), false);
    assert.equal(css.includes('#6366f1'), false);
    assert.equal(css.includes('#4f46e5'), false);
    assert.equal(css.includes('prefers-color-scheme'), false);
    assert.equal(css.includes('.toast'), true);
    assert.equal(css.includes('.btn-topo'), true);
    assert.equal(css.includes(':focus-visible'), true);
    // Aba ativa com indicador lateral (estilo Filament, na vertical da sidebar), não botão preenchido.
    assert.equal(css.includes('box-shadow: inset 3px 0 0 var(--azul)'), true);
    // Barra lateral, barra de ações fixa e modal da 1.6.0.
    assert.equal(css.includes('.lateral'), true);
    assert.equal(css.includes('.barra-acoes'), true);
    assert.equal(css.includes('.modal-caixa'), true);
    assert.equal(css.includes('.modal-acoes'), true);
});
