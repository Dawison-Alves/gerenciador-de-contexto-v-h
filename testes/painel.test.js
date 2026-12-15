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
        + '\n;globalThis.__abrirModalRenomearSecaoPadrao = typeof abrirModalRenomearSecaoPadrao;'
        + '\n;globalThis.__abrirModalRenomearSecaoContexto = typeof abrirModalRenomearSecaoContexto;'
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
        + '\n;globalThis.__configurarBotaoTopo = typeof configurarBotaoTopo;'
        + '\n;globalThis.__resolverVariante = typeof resolverVariante;'
        + '\n;globalThis.__calcularPosicaoAncora = typeof calcularPosicaoAncora;'
        + '\n;globalThis.__desenharListaProjetos = typeof desenharListaProjetos;'
        + '\n;globalThis.__configurarListaProjetos = typeof configurarListaProjetos;'
        + '\n;globalThis.__salvarProjetoSilencioso = typeof salvarProjetoSilencioso;'
        + '\n;globalThis.__nomePasta = typeof nomePasta;'
        + '\n;globalThis.__acoesDaAbaSrc = acoesDaAba.toString();'
        + '\n;globalThis.__abrirModalSrc = abrirModal.toString();'
        + '\n;globalThis.__confirmarModalSrc = confirmarModal.toString();'
        + '\n;globalThis.__MODO_PADRAO = MODO_PADRAO;',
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
        abrirModalRenomearSecaoPadrao: caixa.__abrirModalRenomearSecaoPadrao,
        abrirModalRenomearSecaoContexto: caixa.__abrirModalRenomearSecaoContexto,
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
        resolverVariante: caixa.__resolverVariante,
        calcularPosicaoAncora: caixa.__calcularPosicaoAncora,
        desenharListaProjetos: caixa.__desenharListaProjetos,
        configurarListaProjetos: caixa.__configurarListaProjetos,
        salvarProjetoSilencioso: caixa.__salvarProjetoSilencioso,
        nomePasta: caixa.__nomePasta,
        acoesDaAbaSrc: caixa.__acoesDaAbaSrc,
        abrirModalSrc: caixa.__abrirModalSrc,
        confirmarModalSrc: caixa.__confirmarModalSrc,
        modoPadrao: caixa.__MODO_PADRAO,
    };
}

test('1.8.0: lateral é contexto, topo é Gerenciador; projetos em lista, sem dropdown', () => {
    const { fonte, abas, desenharMapa, desenharPadroesMapa } = carregarPainel();
    // Lateral, na ordem de Dawison: só gerenciamento do contexto.
    assert.deepEqual(
        abas.map((aba) => aba[1]),
        ['Pendências', 'Estado e Log', 'Padrões', 'Decisões', 'Armadilhas', 'Telas', 'Mapa', 'Git'],
    );
    assert.equal(desenharMapa, 'function');
    assert.equal(desenharPadroesMapa, 'undefined');
    assert.equal(fonte.includes('Padrões e Mapa'), false);
    const html = fs.readFileSync(path.join(__dirname, '..', 'tela', 'index.html'), 'utf8')
        .replace(/\r\n/g, '\n');
    // Projetos: lista clicável, sem dropdown; adicionar + lixeira por projeto.
    assert.equal(html.includes('id="lista-projetos"'), true);
    assert.equal(html.includes('id="campo-projeto"'), false);
    assert.equal(html.includes('id="btn-adicionar-projeto"'), true);
    assert.equal(fonte.includes('btn-lixeira'), true);
    assert.equal(fonte.includes('ICONE_LIXEIRA'), true);
    // Barra superior: instalar, tema, configurações, sobre.
    for (const id of ['btn-topo-instalar', 'btn-topo-tema', 'btn-configuracao-projeto', 'btn-topo-sobre']) {
        assert.equal(html.includes('id="' + id + '"'), true, id);
    }
    // Botões que perderam o sentido saíram; "atualizar agora" virou "atualizar".
    for (const removido of ['btn-abrir-pasta', 'btn-procurar', 'form-pasta', 'campo-pasta', 'Atualizar agora']) {
        assert.equal(html.includes(removido), false, removido);
        assert.equal(fonte.includes(removido), false, removido);
    }
    assert.equal(html.includes('>Atualizar<') || html.includes('Atualizar\n'), true);
    // Ícones SVG na navegação lateral.
    assert.equal(fonte.includes('ICONES_ABAS'), true);
    assert.equal(fonte.includes('criarIcone'), true);
});

test('seções: rótulo "Seção N — título" e renomear seção (1.6.1: sem edição da seção inteira)', () => {
    const { fonte, rotuloSecao, abrirModalRenomearSecaoPadrao, abrirModalEditarSecaoPadrao, abrirModalEditarItemPadrao } = carregarPainel();
    assert.equal(rotuloSecao, 'function');
    assert.equal(abrirModalRenomearSecaoPadrao, 'function');
    // A edição da seção inteira saiu: só renomear (título) — a edição é item a item.
    assert.equal(abrirModalEditarSecaoPadrao, 'undefined');
    assert.equal(fonte.includes('abrirModalEditarSecao'), false);
    assert.equal(fonte.includes('Editar seção'), false);
    assert.equal(fonte.includes('Renomear seção'), true);
    assert.equal(abrirModalEditarItemPadrao, 'function');
    // O rótulo usa "Seção" (nunca "sessão") para os blocos `##`.
    assert.equal(fonte.includes('Seção '), true);
    // A lista de itens da seção usa o texto da entrada agrupada.
    assert.equal(fonte.includes('entrada.texto'), true);
    // A edição de item usa área de texto (a entrada pode ter várias linhas).
    assert.equal(fonte.includes('campoTextareaRotulado'), true);
    // O renomear chama o IPC com as entradas atuais (só o título muda).
    assert.equal(fonte.includes('editarSecaoPadrao'), true);
    assert.equal(fonte.includes('entradas: (secao.linhas || []).map((entrada) => entrada.texto)'), true);
});

test('1.6.1: "Renomear seção" abre em modal ancorado, sem o formulário da seção inteira', () => {
    const { fonte, abrirModalRenomearSecaoPadrao, abrirModalRenomearSecaoContexto } = carregarPainel();
    assert.equal(abrirModalRenomearSecaoPadrao, 'function');
    assert.equal(abrirModalRenomearSecaoContexto, 'function');
    // O modal antigo (título + uma área de texto por item) quebrou o layout
    // (campos cortados/sobrepostos): não sobra nenhum vestígio dele.
    assert.equal(fonte.includes('abrirModalEditarSecao'), false);
    assert.equal(fonte.includes('campo-editar-secao-titulo'), false);
    assert.equal(fonte.includes("mostrarToast('Informe o título da seção e ao menos um item.', 'erro')"), false);
    assert.equal(fonte.includes("mostrarToast('Seção \"' + tituloNovo.trim() + '\" salva.', 'ok')"), false);
    // O renomear tem só o campo de título e avisa o nome novo por toast.
    assert.equal(fonte.includes('campo-renomear-secao-titulo'), true);
    assert.equal(fonte.includes('Seção renomeada para'), true);
    assert.equal(fonte.includes("'Renomear seção'"), true);
    // O renomear do contexto regrava as entradas atuais (só o título muda).
    assert.equal(fonte.includes('editarSecao'), true);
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
    // A barra lateral tem a navegação do contexto; o tema fica no topo (1.8.0).
    assert.equal(html.includes('class="lateral"'), true);
    assert.equal(html.includes('id="btn-topo-tema"'), true);
    assert.equal(fonte.includes("'campo-tema'"), true);
    // Cada aba contribui com ações para a barra do topo.
    assert.equal(fonte.includes('acoesDaAba'), true);
    assert.equal(fonte.includes("abrirModalNovaPendencia"), true);
    assert.equal(fonte.includes("abrirModalNovaDecisao"), true);
    assert.equal(fonte.includes("abrirModalNovoPadrao"), true);
    assert.equal(fonte.includes("abrirModalAplicarPadrao"), true);
    assert.equal(fonte.includes("desenharConfiguracoes"), true);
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
    assert.equal(fonte.includes('Renomear seção'), true);
});

test('1.6.0: temas com 2 cores, padrão âmbar escuro e sem roxo', () => {
    const { fonte, aplicarTema, temaDerivado } = carregarPainel();
    assert.equal(aplicarTema, 'function');
    assert.equal(temaDerivado, 'function');
    assert.equal(fonte.includes('TEMAS'), true);
    assert.equal(fonte.includes("TEMA_PADRAO = 'ambar'"), true);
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

test('1.5.0/1.6.1: toast de confirmação/negação e botão voltar ao topo', () => {
    const { fonte, mostrarToast, configurarBotaoTopo } = carregarPainel();
    assert.equal(mostrarToast, 'function');
    assert.equal(configurarBotaoTopo, 'function');
    // 1.6.1: nenhum aviso fixo no topo — `aposGravar` guarda a mensagem em
    // `estado.aviso` e o `desenhar` mostra o toast uma só vez.
    assert.equal(fonte.includes("estado.aviso = mensagem;"), true);
    assert.equal(fonte.includes("mostrarToast(estado.aviso, estado.avisoTipo === 'erro' ? 'erro' : 'ok')"), true);
    assert.equal(fonte.includes("el('div', 'alerta', estado.aviso)"), false);
    // O toast é chamado nas confirmações (gravação, padrão criado/aplicado)
    // e nas negações (erro de gravação) — via `estado.aviso`/`avisoTipo`,
    // nunca direto no `catch` antes do `desenhar` (evita toast duplicado).
    assert.equal(fonte.includes("mostrarToast(mensagem, 'ok')"), false);
    assert.equal(fonte.includes("estado.avisoTipo = 'erro';"), true);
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

// ---------------------------------------------------------------- 1.6.1

test('1.6.1: temas com variação clara e escura, modo padrão claro', () => {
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
        + '\n;globalThis.__resolverVariante = resolverVariante;'
        + '\n;globalThis.__TEMAS = TEMAS;'
        + '\n;globalThis.__MODO_PADRAO = MODO_PADRAO;',
        caixa,
    );
    assert.equal(caixa.__MODO_PADRAO, 'escuro');
    const temas = JSON.parse(JSON.stringify(caixa.__TEMAS));
    for (const tema of temas) {
        // Todo tema tem variação clara (primaria/fundo) e escura.
        assert.match(tema.primaria, /^#[0-9a-f]{6}$/);
        assert.match(tema.fundo, /^#[0-9a-f]{6}$/);
        assert.equal(typeof tema.primariaEscuro === 'string' || tema.primariaEscuro === null, true);
        assert.equal(typeof tema.fundoEscuro === 'string' || tema.fundoEscuro === null, true);
    }
    // A variação escura do Neutro é escura de verdade; a clara, clara.
    const neutro = temas.find((t) => t.id === 'neutro');
    assert.equal(caixa.__resolverVariante(neutro, 'escuro').fundo, '#1c1c1f');
    assert.equal(caixa.__resolverVariante(neutro, 'claro').fundo, '#f4f4f5');
    // O Personalizado, sem variação escura definida, deriva uma escura.
    const personalizado = temas.find((t) => t.id === 'personalizado');
    const escuroDerivado = JSON.parse(JSON.stringify(caixa.__resolverVariante(personalizado, 'escuro')));
    assert.notEqual(escuroDerivado.fundo, personalizado.fundo);
    // O seletor de modo existe no modal de tema (barra superior, 1.8.0).
    const fontePainel = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8');
    assert.equal(fontePainel.includes("'campo-tema-modo'"), true);
    assert.equal(fontePainel.includes("'escuro'"), true);
});

test('1.6.1: tema salvo em arquivo (userData), não só no localStorage', () => {
    const { fonte, aplicarTema } = carregarPainel();
    assert.equal(aplicarTema, 'function');
    // O arquivo dados/preferencias.json é a fonte que sobrevive a updates.
    assert.equal(fonte.includes('salvarPreferencias'), true);
    assert.equal(fonte.includes('preferencias()'), true);
    // O localStorage continua como fallback imediato.
    assert.equal(fonte.includes('CHAVE_TEMA'), true);
    // O IPC e a ponte existem no processo principal.
    const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.equal(main.includes('painel:preferencias'), true);
    assert.equal(main.includes('painel:salvarPreferencias'), true);
    assert.equal(main.includes('nucleo/preferencias'), true);
    const preload = fs.readFileSync(path.join(__dirname, '..', 'electron', 'preload.js'), 'utf8');
    assert.equal(preload.includes('preferencias:'), true);
    assert.equal(preload.includes('salvarPreferencias:'), true);
    const prefs = fs.readFileSync(path.join(__dirname, '..', 'nucleo', 'preferencias.js'), 'utf8');
    assert.equal(prefs.includes('preferencias.json'), true);
    assert.equal(prefs.includes('VERSAO_PREFERENCIAS'), true);
});

test('1.6.1: botões "sec" com fundo preenchido (terceira cor neutra)', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    // Nenhum botão é fantasma: o secundário usa o neutro preenchido.
    assert.equal(css.includes('button.sec {'), true);
    assert.equal(css.includes('background: var(--sec-fundo)'), true);
    assert.equal(css.includes('background: transparent; color: var(--azul)'), false);
    // A terceira cor é derivada do fundo, nos dois modos.
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8');
    assert.equal(fonte.includes("'--sec-fundo'"), true);
    assert.equal(css.includes('--sec-fundo: #e2e2e7'), true);
});

test('1.6.1: modal centralizado e toast um pouco abaixo do centro', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.equal(css.includes('align-items: center;'), true);
    assert.equal(css.includes('justify-content: center;'), true);
    assert.equal(css.includes('align-items: flex-start;'), false);
    // O toast fica um pouco abaixo do centro (58%), não no rodapé.
    assert.equal(css.includes('top: 58%;'), true);
    assert.equal(css.includes('bottom: 24px;'), false);
});

test('1.6.1: modal ancorado perto do botão (calcularPosicaoAncora)', () => {
    const { fonte, calcularPosicaoAncora, abrirModalSrc, confirmarModalSrc } = carregarPainel();
    assert.equal(calcularPosicaoAncora, 'function');
    assert.equal(abrirModalSrc.includes('ancora'), true);
    assert.equal(confirmarModalSrc.includes('ancora'), true);
    // Abaixo do botão, alinhado à esquerda.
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
        fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.js'), 'utf8')
        + '\n;globalThis.__calcular = calcularPosicaoAncora;',
        caixa,
    );
    const pos = JSON.parse(JSON.stringify(
        caixa.__calcular({ left: 100, top: 200, bottom: 230, right: 300 }, 420, 300, 1280, 800),
    ));
    assert.equal(pos.esquerda, 100);
    assert.equal(pos.topo, 238);
    assert.equal(pos.largura, 420);
    // Sem espaço embaixo, vai para cima do botão.
    const posCima = JSON.parse(JSON.stringify(
        caixa.__calcular({ left: 100, top: 700, bottom: 730, right: 300 }, 420, 300, 1280, 800),
    ));
    assert.equal(posCima.topo, 392);
    // Sem sair da janela pela direita.
    const posDireita = JSON.parse(JSON.stringify(
        caixa.__calcular({ left: 1200, top: 100, bottom: 130, right: 1270 }, 420, 300, 1280, 800),
    ));
    assert.ok(posDireita.esquerda + posDireita.largura <= 1280 - 12);
    // O CSS do ancorado existe; os botões do meio da tela passam a âncora.
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.equal(css.includes('.modal.ancorado'), true);
    assert.equal(fonte.includes('editarPendencia(p, botaoEditar)'), true);
    assert.equal(fonte.includes('abrirModalStatus(p, botao)'), true);
    assert.equal(fonte.includes('abrirModalEditarDecisao(d, botaoEditar)'), true);
    // Ações da barra do topo continuam centralizadas (sem âncora).
    assert.equal(fonte.includes("abrirModal('Nova pendência', formNovaPendencia())"), true);
});

test('1.6.1: painéis de contagem são os botões de filtro das pendências', () => {
    const { fonte } = carregarPainel();
    // Não há mais botões de filtro separados.
    assert.equal(fonte.includes('desenharFiltros'), false);
    assert.equal(fonte.includes("el('div', 'filtros')"), false);
    // O resumo desenha botões .num, um por tipo, com o filtro ativo marcado.
    assert.equal(fonte.includes("el('button', 'num'"), true);
    assert.equal(fonte.includes("'num' + (estado.filtro === filtro ? ' ativo' : '')"), true);
    assert.equal(fonte.includes("estado.filtro = filtro;"), true);
    // Todos os filtros continuam alcançáveis, incluindo anotação e todas.
    assert.equal(fonte.includes("'anotacao'"), true);
    assert.equal(fonte.includes("'todas'"), true);
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.equal(css.includes('.num.ativo'), true);
    assert.equal(css.includes('.filtros'), false);
});

test('1.6.1: decisões ponto a ponto, sem edição do arquivo inteiro', () => {
    const { fonte, abrirModalEditarDecisao, excluirDecisao, abrirModalNovaDecisao } = carregarPainel();
    assert.equal(abrirModalNovaDecisao, 'function');
    assert.equal(abrirModalEditarDecisao, 'function');
    assert.equal(excluirDecisao, 'function');
    // Não existe mais edição de seção/arquivo inteiro de decisões.
    assert.equal(fonte.includes('abrirModalEditarSecaoDecisoes'), false);
    assert.equal(fonte.includes('abrirModalEditarSecaoContexto'), false);
    assert.equal(fonte.includes('editarDecisao'), true);
    assert.equal(fonte.includes('excluirDecisao'), true);
});

test('1.6.1: telas simples em janela pequena, botões dentro dela', () => {
    const { fonte, acoesDaAbaSrc } = carregarPainel();
    // Instalar e Sobre não contribuem mais com a barra de ações do topo.
    assert.equal(acoesDaAbaSrc.includes("case 'instalar'"), false);
    assert.equal(acoesDaAbaSrc.includes("case 'sobre'"), false);
    assert.equal(acoesDaAbaSrc.includes("case 'projetos'"), false);
    // Instalar fica numa janela pequena e discreta no centro, com os botões dentro.
    assert.equal(fonte.includes('janela-simples'), true);
    assert.equal(fonte.includes("botaoAcao('Instalar contexto limpo (vh-2)'"), true);
    assert.equal(fonte.includes("botaoAcao('Instalar guia de projeto vazio'"), true);
    // Sobre tem os botões de atualização dentro da própria tela.
    assert.equal(fonte.includes("botaoAcao('Verificar atualizações'"), true);
    assert.equal(fonte.includes("botaoAcao('Instalar atualização e reiniciar'"), true);
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.equal(css.includes('.janela-simples'), true);
    assert.equal(css.includes('.janela-acoes'), true);
});

test('1.8.0: pasta carregada já vira projeto salvo e aparece na lista lateral', () => {
    const { fonte, desenharListaProjetos, configurarListaProjetos, salvarProjetoSilencioso, nomePasta } = carregarPainel();
    assert.equal(desenharListaProjetos, 'function');
    assert.equal(configurarListaProjetos, 'function');
    assert.equal(salvarProjetoSilencioso, 'function');
    assert.equal(nomePasta, 'function');
    // O carregar salva a pasta silenciosamente, uma vez por pasta.
    assert.equal(fonte.includes('salvarProjetoSilencioso(dados.raiz)'), true);
    assert.equal(fonte.includes('ultimoProjetoSalvo'), true);
    assert.equal(fonte.includes('configurarListaProjetos()'), true);
});

test('1.6.1: listas longas com separação visual (balões)', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.equal(css.includes('.lista-simples li {'), true);
    assert.equal(css.includes('.log-lista li {'), true);
    assert.equal(css.includes('border-radius: 8px;'), true);
});

// ---------------------------------------------------------------- 1.7.0

test('1.7.0: área do git meio a meio, terminal em cima e selo na aba', () => {
    const { fonte } = carregarPainel();
    assert.equal(fonte.includes('desenharGit'), true);
    assert.equal(fonte.includes('desenharFilaGit'), true);
    assert.equal(fonte.includes('desenharPainelVersao'), true);
    assert.equal(fonte.includes('desenharTerminalGit'), true);
    assert.equal(fonte.includes('desenharComandosGit'), true);
    assert.equal(fonte.includes('selo-aba-git'), true);
    assert.equal(fonte.includes('abrirModalVersaoTarefa'), true);
    const css = fs.readFileSync(path.join(__dirname, '..', 'tela', 'painel.css'), 'utf8');
    assert.match(css, /\.git-grade\s*\{[^}]*grid-template-columns:\s*1fr 1fr/);
    // Sem toast para a fila: a notificação é o selo (aba + barra de tarefas).
    assert.equal(fonte.includes('onFilaAlterada'), true);
});

test('1.8.0: adicionar projeto é modal menor; configurações é tela independente com área do agente', () => {
    const { fonte } = carregarPainel();
    assert.equal(fonte.includes('abrirModalAdicionarProjeto'), true);
    assert.equal(fonte.includes('campo-novo-projeto-nome'), true);
    assert.equal(fonte.includes('campo-novo-projeto-pasta'), true);
    assert.equal(fonte.includes('campo-novo-projeto-tipo'), true);
    // Ao criar, redireciona para a tela de configurações.
    assert.equal(fonte.includes("trocarAba('configuracoes')"), true);
    assert.equal(fonte.includes('desenharConfiguracoes'), true);
    assert.equal(fonte.includes('desenharConfiguracaoAgente'), true);
    // Aplicar mudanças com modal de aviso e prévia antes de gravar.
    assert.equal(fonte.includes("'Aplicar mudanças'"), true);
    assert.equal(fonte.includes('agentePrevia'), true);
    assert.equal(fonte.includes('agenteAplicar'), true);
    assert.equal(fonte.includes('Aviso: aplicar mudanças no agente'), true);
    assert.equal(fonte.includes('desenharAtualizacaoApp'), true);
    const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.equal(main.includes('painel:agenteConfiguracao'), true);
    assert.equal(main.includes('painel:agentePrevia'), true);
    assert.equal(main.includes('painel:agenteAplicar'), true);
    const preload = fs.readFileSync(path.join(__dirname, '..', 'electron', 'preload.js'), 'utf8');
    assert.equal(preload.includes('agenteAplicar:'), true);
});

test('1.8.1: adicionar projeto não escreve no AGENTS; agente fica embaixo', () => {
    const { fonte } = carregarPainel();
    // O modal de adicionar usa o cadastro que não toca no AGENTS.
    assert.equal(fonte.includes('window.painel.adicionarProjeto'), true);
    const modal = fonte.slice(
        fonte.indexOf('async function abrirModalAdicionarProjeto'),
        fonte.indexOf('async function carregarConfiguracoes'),
    );
    assert.equal(modal.includes('salvarConfiguracaoProjeto'), false);
    assert.equal(modal.includes('reescreverAgents'), false);
    // Salvar configuração sem AGENTS avisa de forma discreta, sem erro.
    assert.equal(fonte.includes('agents.aplicada === false'), true);
    assert.equal(fonte.includes('depois que o contexto for instalado'), true);
    // Layout: projeto em cima, agente + AGENTS juntos na parte de baixo.
    const tela = fonte.slice(
        fonte.indexOf('function desenharConfiguracoes'),
        fonte.indexOf('function desenharConfiguracaoProjeto'),
    );
    assert.equal(
        tela.indexOf('desenharConfiguracaoProjeto()')
            < tela.indexOf('desenharConfiguracaoAgente()'),
        true,
    );
    assert.equal(
        tela.indexOf('desenharAtualizarPagina()')
            < tela.indexOf('desenharConfiguracaoAgente()'),
        true,
    );
    // Tela do agente enxuta (1.8.3): só Modo do agente, Perfil e
    // Comandos. Permissões e Funcionamento não aparecem.
    const agente = fonte.slice(
        fonte.indexOf('function desenharConfiguracaoAgente'),
        fonte.indexOf('function coletarAlteracoesAgente'),
    );
    assert.equal(agente.includes("'h3', null, 'Modo do agente'"), true);
    assert.equal(agente.includes("'h3', null, 'Perfil'"), true);
    assert.equal(agente.includes("'h3', null, 'Comandos'"), true);
    assert.equal(agente.includes('Seções do AGENTS'), false);
    assert.equal(agente.includes('Funcionamento do contexto'), false);
    assert.equal(agente.includes('agente-somente-leitura'), false);
    assert.equal(agente.includes('parte.editavel'), true);
    const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.equal(main.includes('painel:adicionarProjeto'), true);
    const handlerAdicionar = main.slice(
        main.indexOf("ipcMain.handle('painel:adicionarProjeto'"),
        main.indexOf("ipcMain.handle('painel:salvarConfiguracaoProjeto'"),
    );
    assert.equal(handlerAdicionar.includes('reescreverAgents'), false);
    const preload = fs.readFileSync(path.join(__dirname, '..', 'electron', 'preload.js'), 'utf8');
    assert.equal(preload.includes('adicionarProjeto:'), true);
});

test('1.8.2: modo de agente embaixo, caixinha nas configurações, auto-update no Sobre', () => {
    const { fonte } = carregarPainel();
    // Modo de agente é a primeira opção da configuração do agente.
    const agente = fonte.slice(
        fonte.indexOf('function desenharConfiguracaoAgente'),
        fonte.indexOf('function coletarAlteracoesAgente'),
    );
    assert.equal(agente.includes("'campo-agente-modo', 'Modo do agente'"), true);
    assert.equal(
        agente.indexOf('campo-agente-modo') < agente.indexOf("'Comandos'"),
        true,
    );
    // Só Automático e Manual (1.8.3): sem Personalizado nem campos
    // individuais por operação na tela do agente.
    assert.equal(agente.includes('campo-agente-op-'), false);
    assert.equal(agente.includes('personalizado'), false);
    assert.equal(agente.includes("[['automatico', 'Automático'], ['manual', 'Manual']]"), true);
    // Granularidade não mora mais no bloco do projeto.
    const projeto = fonte.slice(
        fonte.indexOf('function desenharConfiguracaoProjeto'),
        fonte.indexOf('function desenharConfiguracaoAgente'),
    );
    assert.equal(projeto.includes("'campo-config-' + operacao"), false);
    // Salvar projeto passa pelo modal de aviso com a prévia da coerência.
    assert.equal(projeto.includes('configuracaoPrevia'), true);
    assert.equal(projeto.includes('Aviso: salvar configuração do projeto'), true);
    assert.equal(projeto.includes('plano.bloqueado'), true);
    // Caixinha de 10s nas Configurações; botão Atualizar continua no topo.
    assert.equal(fonte.includes('campo-auto-atualizar-pagina'), true);
    assert.equal(fonte.includes('Atualizar automaticamente a cada 10s'), true);
    const html = fs.readFileSync(path.join(__dirname, '..', 'tela', 'index.html'), 'utf8');
    assert.equal(html.includes('id="auto"'), false);
    assert.equal(html.includes('id="btn-atualizar"'), true);
    // Atualização do Gerenciador de volta ao Sobre.
    const sobre = fonte.slice(
        fonte.indexOf('function desenharSobre'),
        fonte.indexOf('async function verificarAtualizacao'),
    );
    assert.equal(sobre.includes('desenharAtualizacaoApp()'), true);
    assert.equal(fonte.includes("'Atualização do Gerenciador'"), true);
    const configuracoes = fonte.slice(
        fonte.indexOf('function desenharConfiguracoes'),
        fonte.indexOf('function desenharConfiguracaoProjeto'),
    );
    assert.equal(configuracoes.includes('desenharAtualizacaoApp'), false);
    // IPC novo da prévia.
    const main = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.js'), 'utf8');
    assert.equal(main.includes('painel:configuracaoPrevia'), true);
    assert.equal(main.includes('coerencia-contexto'), true);
    const preload = fs.readFileSync(path.join(__dirname, '..', 'electron', 'preload.js'), 'utf8');
    assert.equal(preload.includes('configuracaoPrevia:'), true);
});
