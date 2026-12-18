'use strict';

/* Gerenciador de Contexto — leitura + alterações manuais.
   Todo texto vindo dos .md entra via textContent (nunca innerHTML). */

const CHAVE_PASTA = 'gerenciador-contexto.pasta';
const CHAVE_PASTA_ANTIGA = 'painel-contexto.pasta';
const CHAVE_TEMA = 'gerenciador-contexto.tema';
/* Temas (1.6.0/1.6.1): cada tema tem só 2 cores — principal e fundo — e
   duas variações, clara e escura (`primariaEscuro`/`fundoEscuro`). O resto
   (card, texto, borda) é derivado do fundo em `temaDerivado`. O padrão é
   Âmbar, escuro (Dawison, 2026-12-15), sem roxo: a estrutura é a do
   Filament, as cores não.
   O Personalizado não define a variação escura: ela é derivada das cores
   que o usuário escolheu (escurece o fundo, clareia a principal). */
const TEMAS = [
    { id: 'neutro', nome: 'Neutro', primaria: '#475569', fundo: '#f4f4f5', primariaEscuro: '#94a3b8', fundoEscuro: '#1c1c1f' },
    { id: 'azul', nome: 'Azul', primaria: '#2563eb', fundo: '#eff6ff', primariaEscuro: '#60a5fa', fundoEscuro: '#0f172a' },
    { id: 'verde', nome: 'Verde', primaria: '#15803d', fundo: '#f0fdf4', primariaEscuro: '#4ade80', fundoEscuro: '#052e16' },
    { id: 'ambar', nome: 'Âmbar', primaria: '#b45309', fundo: '#fffbeb', primariaEscuro: '#fbbf24', fundoEscuro: '#292524' },
    { id: 'personalizado', nome: 'Personalizado', primaria: '#475569', fundo: '#f4f4f5', primariaEscuro: null, fundoEscuro: null },
];
const TEMA_PADRAO = 'ambar';
const MODO_PADRAO = 'escuro';
const STATUS_ATIVOS = ['pendente', 'parcial', 'analise'];
const ROTULO_STATUS = {
    pendente: 'pendente',
    parcial: 'parcial',
    analise: 'análise',
    concluido: 'concluído',
    descartado: 'descartado',
};
const OPCOES_STATUS = [
    ['pendente', 'Pendente'],
    ['parcial', 'Parcial'],
    ['analise', 'Análise'],
    ['concluido', 'Concluído'],
    ['descartado', 'Descartado'],
];
/* 1.8.0 — regra da UI: gerenciamento do contexto na barra lateral;
   configuração do Gerenciador (instalar, tema, configurações, sobre)
   na barra superior. */
const ABAS = [
    ['pendencias', 'Pendências'],
    ['estado', 'Estado e Log'],
    ['biblioteca', 'Padrões'],
    ['decisoes', 'Decisões'],
    ['armadilhas', 'Armadilhas'],
    ['telas', 'Telas'],
    ['padroes', 'Mapa'],
    ['git', 'Git'],
];
const ABAS_TOPO = ['instalar', 'configuracoes', 'sobre'];
const ICONES_ABAS = {
    pendencias: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
    estado: ['M12 8v4l3 3', 'M3.05 11a9 9 0 1 1 .5 4', 'M3 5v6h6'],
    biblioteca: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
    decisoes: ['m9 12 2 2 4-4', 'M12 3a9 9 0 1 0 9 9', 'M12 3v3'],
    armadilhas: ['M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
    telas: ['M2 4h20v13H2z', 'M8 21h8', 'M12 17v4'],
    padroes: ['M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z', 'M9 4v14', 'M15 6v14'],
    git: ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a9 9 0 0 1-9 9'],
};
const ICONE_LIXEIRA = ['M3 6h18', 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2',
    'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6', 'M10 11v6', 'M14 11v6'];

/** Ícone SVG inline (traços estáticos do próprio app, nunca texto de .md). */
function criarIcone(caminhos, tamanho) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(tamanho || 15));
    svg.setAttribute('height', String(tamanho || 15));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const caminho of caminhos || []) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', caminho);
        svg.append(path);
    }
    return svg;
}

const estado = {
    dados: null,
    completo: false,
    erroCompleto: null,
    filtro: 'ativas',
    buscaRef: '', // busca pela referência (P-###) na aba Pendências
    aba: 'pendencias',
    timer: null,
    autoAtualizarPagina: false, // caixinha nas Configurações (1.8.2)
    aviso: null,
    avisoTipo: null,
    projetos: null,
    ultimoProjetoSalvo: null,
    destinoInstalar: '',
    biblioteca: null,
    padraoSelecionado: null,
    padraoAberto: null,
    sobre: null,
    atualizacao: { fase: 'ocioso', versao: null, progresso: 0, erro: null },
    tema: null,
    git: null, // dados da aba Git (fila, estado, versão, configuração)
    gitErro: null,
    tarefaSelecionada: null,
    comandoMontado: null, // { texto, passos, tarefaId }
    terminalSaida: '',
    historicoComandos: [],
    historicoIndice: null,
    versaoExpandida: null,
    commitsExpandidos: null,
    configuracao: null, // dados da tela de configurações (projeto + agente)
    configuracaoErro: null,
    trava: { travado: false }, // trava manual do contexto aberto
};

const $ = (seletor) => document.querySelector(seletor);

function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
}

/* ---------- Ponte com o processo principal ---------- */

async function lerPasta(pasta) {
    const resposta = await window.painel.ler(pasta);
    if (!resposta || !resposta.ok) {
        throw new Error((resposta && resposta.erro) || 'Erro ao ler a pasta.');
    }
    return resposta.dados;
}

async function lerCompleto(pasta) {
    const resposta = await window.painel.lerCompleto(pasta);
    if (!resposta || !resposta.ok) {
        throw new Error((resposta && resposta.erro) || 'Erro ao ler o contexto completo.');
    }
    return resposta.dados;
}

function revisaoDe(tipo) {
    if (!estado.dados) {
        return null;
    }
    if (estado.dados.revisoes && estado.dados.revisoes[tipo]) {
        return estado.dados.revisoes[tipo];
    }
    if (tipo === 'pendencias') {
        return estado.dados.revisao || null;
    }
    return null;
}

function pastaAtual() {
    return estado.dados ? estado.dados.raiz : (localStorage.getItem(CHAVE_PASTA) || '');
}

/** Depois de uma gravação: guarda a mensagem e recarrega; o `desenhar`
 * mostra a mensagem como toast (1.6.1: nenhum aviso fixo no topo). */
async function aposGravar(mensagem) {
    estado.aviso = mensagem;
    estado.avisoTipo = 'ok';
    await carregar(pastaAtual(), true);
}

/* ---------- Toast e voltar ao topo (1.5.0) ---------- */

/* Toast: confirmação/negação de uma ação, visível mesmo com a lista rolada
   para baixo (o aviso inline fica no topo da aba e não era visto). */
let temporizadorToast = null;
function mostrarToast(mensagem, tipo) {
    if (typeof document === 'undefined' || !document.querySelector || !document.body) {
        return;
    }
    let caixa = document.querySelector('#toast');
    if (!caixa) {
        caixa = document.createElement('div');
        caixa.id = 'toast';
        caixa.setAttribute('role', 'status');
        document.body.appendChild(caixa);
    }
    caixa.textContent = mensagem;
    caixa.className = 'toast visivel' + (tipo === 'erro' ? ' erro' : ' ok');
    if (temporizadorToast) {
        clearTimeout(temporizadorToast);
    }
    temporizadorToast = setTimeout(() => {
        caixa.classList.remove('visivel');
    }, 4000);
}

/* Botão flutuante "Voltar ao topo": aparece quando a lista está rolada. */
function configurarBotaoTopo() {
    const botao = document.querySelector('#btn-topo');
    if (!botao || typeof window === 'undefined' || !window.addEventListener) {
        return;
    }
    const atualizar = () => {
        botao.hidden = window.scrollY < 400;
    };
    window.addEventListener('scroll', atualizar);
    botao.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    atualizar();
}

/* ---------- Temas: 2 cores por tema (1.6.0) ---------- */

/** '#rrggbb' → [r, g, b] (0–255); entrada inválida vira cinza. */
function hexParaRgb(hex) {
    const limpo = String(hex || '').trim().replace(/^#/, '');
    const valido = /^[0-9a-fA-F]{6}$/.test(limpo) ? limpo : '475569';
    return [
        Number.parseInt(valido.slice(0, 2), 16),
        Number.parseInt(valido.slice(2, 4), 16),
        Number.parseInt(valido.slice(4, 6), 16),
    ];
}

function rgbParaHex(rgb) {
    return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v)))
        .toString(16).padStart(2, '0')).join('');
}

/** Mistura duas cores: peso 0 = cor A, 1 = cor B. */
function misturar(corA, corB, peso) {
    const a = hexParaRgb(corA);
    const b = hexParaRgb(corB);
    return rgbParaHex(a.map((v, i) => v + (b[i] - v) * peso));
}

/** Luminância relativa (0 = preto, 1 = branco) para decidir texto claro/escuro. */
function luminancia(hex) {
    const [r, g, b] = hexParaRgb(hex).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Deriva todas as variáveis do tema a partir das 2 cores (primária + fundo). */
function temaDerivado(primaria, fundo) {
    const claro = luminancia(fundo) > 0.4;
    return {
        '--azul': primaria,
        '--fundo': fundo,
        '--card': claro ? misturar(fundo, '#ffffff', 0.6) : misturar(fundo, '#ffffff', 0.08),
        '--texto': claro ? '#1c2024' : '#f4f4f5',
        '--suave': claro ? '#667085' : '#a1a1aa',
        '--borda': claro ? misturar(fundo, '#000000', 0.12) : misturar(fundo, '#ffffff', 0.16),
        /* Terceira cor (1.6.1): fundo preenchido dos botões secundários. */
        '--sec-fundo': claro ? misturar(fundo, '#000000', 0.1) : misturar(fundo, '#ffffff', 0.12),
    };
}

/** Variação clara/escura de um tema: as 2 cores da variação pedida.
 * Sem variação escura definida (Personalizado), deriva das cores claras. */
function resolverVariante(tema, modo) {
    const base = tema || TEMAS[0];
    if (modo === 'escuro') {
        return {
            primaria: base.primariaEscuro || misturar(base.primaria, '#ffffff', 0.35),
            fundo: base.fundoEscuro || misturar(base.fundo, '#000000', 0.85),
        };
    }
    return { primaria: base.primaria, fundo: base.fundo };
}

/** Aplica o tema (objeto {id, nome, primaria, fundo}) na variação
 * (modo 'claro'|'escuro') e guarda a escolha.
 * Guarda em dois lugares: no `localStorage` (imediato) e no arquivo
 * `dados/preferencias.json` via IPC (1.6.1: sobrevive a reinícios e a
 * atualizações do app, quando o `localStorage` é limpo). */
function aplicarTema(tema, modo) {
    const resolvido = tema && tema.primaria && tema.fundo ? tema : TEMAS[0];
    const modoFinal = modo === 'escuro' ? 'escuro' : 'claro';
    const variante = resolverVariante(resolvido, modoFinal);
    estado.tema = { id: resolvido.id, nome: resolvido.nome, primaria: resolvido.primaria, fundo: resolvido.fundo, modo: modoFinal };
    if (typeof document !== 'undefined' && document.documentElement
        && document.documentElement.style && document.documentElement.style.setProperty) {
        const vars = temaDerivado(variante.primaria, variante.fundo);
        for (const [nome, valor] of Object.entries(vars)) {
            document.documentElement.style.setProperty(nome, valor);
        }
    }
    try {
        localStorage.setItem(CHAVE_TEMA, JSON.stringify(estado.tema));
    } catch {
        // Sem localStorage, o tema vale só nesta sessão.
    }
    if (typeof window !== 'undefined' && window.painel
        && typeof window.painel.salvarPreferencias === 'function') {
        window.painel.salvarPreferencias(estado.tema).catch(() => {
            // Sem o arquivo, o localStorage continua valendo.
        });
    }
    sincronizarControlesTema();
    return estado.tema;
}

function carregarTema() {
    let salvo = null;
    try {
        salvo = JSON.parse(localStorage.getItem(CHAVE_TEMA) || 'null');
    } catch {
        salvo = null;
    }
    if (salvo && typeof salvo === 'object' && salvo.primaria && salvo.fundo) {
        const base = TEMAS.find((t) => t.id === salvo.id) || TEMAS[0];
        aplicarTema({ id: base.id, nome: base.nome, primaria: salvo.primaria, fundo: salvo.fundo }, salvo.modo);
    } else {
        aplicarTema(TEMAS.find((t) => t.id === TEMA_PADRAO) || TEMAS[0], MODO_PADRAO);
    }
    /* O arquivo em `dados/` tem precedência sobre o localStorage (é ele
       que sobrevive a atualizações). Se o arquivo não tem tema mas o
       localStorage tem, migra o localStorage para o arquivo. */
    if (typeof window !== 'undefined' && window.painel
        && typeof window.painel.preferencias === 'function') {
        window.painel.preferencias().then((resposta) => {
            if (resposta && resposta.ok && resposta.dados && resposta.dados.tema) {
                const temaArquivo = resposta.dados.tema;
                const base = TEMAS.find((t) => t.id === temaArquivo.id) || TEMAS[0];
                aplicarTema({
                    id: base.id,
                    nome: base.nome,
                    primaria: temaArquivo.primaria || base.primaria,
                    fundo: temaArquivo.fundo || base.fundo,
                }, temaArquivo.modo);
            } else if (salvo && salvo.primaria && salvo.fundo
                && typeof window.painel.salvarPreferencias === 'function') {
                window.painel.salvarPreferencias(estado.tema).catch(() => {});
            }
        }).catch(() => {
            // Sem o arquivo, o localStorage continua valendo.
        });
    }
}

function sincronizarControlesTema() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const seletor = document.querySelector('#campo-tema');
    const modo = document.querySelector('#campo-tema-modo');
    const cores = document.querySelector('#tema-cores');
    const primaria = document.querySelector('#campo-tema-primaria');
    const fundo = document.querySelector('#campo-tema-fundo');
    if (!seletor || !estado.tema) {
        return;
    }
    seletor.value = estado.tema.id;
    if (modo) {
        modo.value = estado.tema.modo || MODO_PADRAO;
    }
    if (cores) {
        cores.hidden = estado.tema.id !== 'personalizado';
    }
    if (primaria) {
        primaria.value = estado.tema.primaria;
    }
    if (fundo) {
        fundo.value = estado.tema.fundo;
    }
}

/** Tema na barra superior (1.8.0): botão abre o modal com os controles. */
function abrirModalTema(ancora) {
    const caixa = el('div', 'formulario');
    const rotuloTema = el('label', null, 'Tema');
    const seletor = document.createElement('select');
    seletor.id = 'campo-tema';
    seletor.setAttribute('aria-label', 'Tema de cores');
    for (const tema of TEMAS) {
        const opcao = document.createElement('option');
        opcao.value = tema.id;
        opcao.textContent = tema.nome;
        seletor.append(opcao);
    }
    rotuloTema.append(seletor);
    const rotuloModo = el('label', null, 'Modo');
    const modo = document.createElement('select');
    modo.id = 'campo-tema-modo';
    modo.setAttribute('aria-label', 'Modo claro ou escuro');
    for (const [valor, rotulo] of [['claro', 'Claro'], ['escuro', 'Escuro']]) {
        const opcao = document.createElement('option');
        opcao.value = valor;
        opcao.textContent = rotulo;
        modo.append(opcao);
    }
    rotuloModo.append(modo);
    const cores = el('div', 'tema-cores');
    cores.id = 'tema-cores';
    const rotuloPrimaria = el('label', null, 'Cor principal ');
    const primaria = document.createElement('input');
    primaria.type = 'color';
    primaria.id = 'campo-tema-primaria';
    rotuloPrimaria.append(primaria);
    const rotuloFundo = el('label', null, 'Fundo ');
    const fundo = document.createElement('input');
    fundo.type = 'color';
    fundo.id = 'campo-tema-fundo';
    rotuloFundo.append(fundo);
    cores.append(rotuloPrimaria, rotuloFundo);
    caixa.append(rotuloTema, rotuloModo, cores,
        el('span', 'discreto', 'Cada tema tem uma variação clara e uma escura.'));
    seletor.addEventListener('change', () => {
        const escolhido = TEMAS.find((tema) => tema.id === seletor.value) || TEMAS[0];
        aplicarTema(escolhido, estado.tema ? estado.tema.modo : MODO_PADRAO);
        mostrarToast('Tema "' + escolhido.nome + '" aplicado.', 'ok');
    });
    modo.addEventListener('change', () => {
        const base = TEMAS.find((tema) => tema.id === (estado.tema ? estado.tema.id : TEMA_PADRAO)) || TEMAS[0];
        const temaAtual = estado.tema && estado.tema.id === 'personalizado'
            ? { id: 'personalizado', nome: 'Personalizado', primaria: estado.tema.primaria, fundo: estado.tema.fundo }
            : base;
        aplicarTema(temaAtual, modo.value);
        mostrarToast('Modo ' + (modo.value === 'escuro' ? 'escuro' : 'claro') + ' aplicado.', 'ok');
    });
    const aoMudarCor = () => {
        aplicarTema(
            { id: 'personalizado', nome: 'Personalizado', primaria: primaria.value, fundo: fundo.value },
            estado.tema ? estado.tema.modo : MODO_PADRAO,
        );
    };
    primaria.addEventListener('change', aoMudarCor);
    fundo.addEventListener('change', aoMudarCor);
    abrirModal('Tema', caixa, ancora);
    sincronizarControlesTema();
}

function configurarTema() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const botao = document.querySelector('#btn-topo-tema');
    if (botao) {
        botao.addEventListener('click', () => abrirModalTema(botao));
    }
    carregarTema();
}

/* ---------- Modal (1.6.0): toda interação abre aqui ---------- */

let resolverConfirmacao = null;
let fecharAncoraAoRolar = null;

/** Posição de um modal ancorado a um botão: logo abaixo dele, alinhado à
 * esquerda, sem sair da janela (se não couber embaixo, vai para cima).
 * Função pura, para testar sem DOM. */
function calcularPosicaoAncora(ret, larguraCaixa, alturaCaixa, larguraJanela, alturaJanela) {
    const margem = 12;
    const largura = Math.min(larguraCaixa, larguraJanela - margem * 2);
    const esquerda = Math.min(
        Math.max(ret.left, margem),
        Math.max(margem, larguraJanela - largura - margem),
    );
    let topo = ret.bottom + 8;
    if (topo + alturaCaixa > alturaJanela - margem) {
        topo = Math.max(margem, ret.top - alturaCaixa - 8);
    }
    return { esquerda: Math.round(esquerda), topo: Math.round(topo), largura: Math.round(largura) };
}

/** Abre o modal com o título e o conteúdo (elemento). Fecha o anterior.
 * Sem `ancora`, abre centralizado (ponto 4). Com `ancora` (o botão
 * clicado, no meio da tela), abre como uma caixinha discreta perto do
 * botão (ponto 8). */
function abrirModal(titulo, conteudo, ancora) {
    if (typeof document === 'undefined' || !document.querySelector) {
        return null;
    }
    fecharModal(true);
    const modal = document.querySelector('#modal');
    const tituloEl = document.querySelector('#modal-titulo');
    const conteudoEl = document.querySelector('#modal-conteudo');
    if (!modal || !tituloEl || !conteudoEl) {
        return null;
    }
    tituloEl.textContent = titulo;
    conteudoEl.replaceChildren(conteudo);
    modal.hidden = false;
    const caixa = modal.querySelector('.modal-caixa');
    if (ancora && caixa && typeof ancora.getBoundingClientRect === 'function'
        && typeof window !== 'undefined' && window.innerWidth) {
        modal.classList.add('ancorado');
        const ret = ancora.getBoundingClientRect();
        const pos = calcularPosicaoAncora(
            ret, caixa.offsetWidth || 420, caixa.offsetHeight || 300,
            window.innerWidth, window.innerHeight,
        );
        caixa.style.left = pos.esquerda + 'px';
        caixa.style.top = pos.topo + 'px';
        caixa.style.width = pos.largura + 'px';
        // O botão de origem sai do lugar se a página rolar: fecha.
        if (typeof window.addEventListener === 'function') {
            fecharAncoraAoRolar = () => fecharModal();
            window.addEventListener('scroll', fecharAncoraAoRolar, true);
        }
    } else if (caixa) {
        modal.classList.remove('ancorado');
        caixa.style.left = '';
        caixa.style.top = '';
        caixa.style.width = '';
    }
    const primeiro = conteudoEl.querySelector('input, textarea, select, button');
    if (primeiro && typeof primeiro.focus === 'function') {
        primeiro.focus();
    }
    return modal;
}

function fecharModal(silencioso) {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const modal = document.querySelector('#modal');
    if (modal) {
        modal.hidden = true;
        modal.classList.remove('ancorado');
        const caixa = modal.querySelector('.modal-caixa');
        if (caixa) {
            caixa.style.left = '';
            caixa.style.top = '';
            caixa.style.width = '';
        }
        const conteudoEl = document.querySelector('#modal-conteudo');
        if (conteudoEl) {
            conteudoEl.replaceChildren();
        }
    }
    if (fecharAncoraAoRolar && typeof window !== 'undefined'
        && typeof window.removeEventListener === 'function') {
        window.removeEventListener('scroll', fecharAncoraAoRolar, true);
        fecharAncoraAoRolar = null;
    }
    if (!silencioso && resolverConfirmacao) {
        const resolver = resolverConfirmacao;
        resolverConfirmacao = null;
        resolver(false);
    }
}

/** Confirmação em modal (substitui o confirm nativo, que não cabe na UI nova).
 * Resolve true no "Confirmar", false no "Cancelar", no ✕, no Esc ou no clique fora. */function confirmarModal(mensagem, ancora) {
    if (typeof document === 'undefined' || !document.querySelector) {
        return Promise.resolve(false);
    }
    return new Promise((resolver) => {
        resolverConfirmacao = resolver;
        const caixa = el('div');
        caixa.append(el('p', null, mensagem));
        const botoes = el('div', 'modal-acoes');
        const botaoConfirmar = el('button', null, 'Confirmar');
        botaoConfirmar.type = 'button';
        botaoConfirmar.addEventListener('click', () => {
            resolverConfirmacao = null;
            fecharModal(true);
            resolver(true);
        });
        const botaoCancelar = el('button', 'sec', 'Cancelar');
        botaoCancelar.type = 'button';
        botaoCancelar.addEventListener('click', () => fecharModal());
        botoes.append(botaoConfirmar, botaoCancelar);
        caixa.append(botoes);
        abrirModal('Confirmar', caixa, ancora);
    });
}

function configurarModal() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const modal = document.querySelector('#modal');
    const fechar = document.querySelector('#modal-fechar');
    if (fechar) {
        fechar.addEventListener('click', () => fecharModal());
    }
    if (modal) {
        modal.addEventListener('click', (evento) => {
            if (evento.target === modal) {
                fecharModal();
            }
        });
    }
    if (typeof document.addEventListener === 'function') {
        document.addEventListener('keydown', (evento) => {
            if (evento.key === 'Escape') {
                fecharModal();
            }
        });
    }
}

/* ---------- Carregar e desenhar ---------- */

async function carregar(pastaInformada, preservarAviso = false) {
    const pasta = (typeof pastaInformada === 'string' ? pastaInformada : pastaAtual()).trim();
    const conteudo = $('#conteudo');
    if (!pasta) {
        estado.dados = null;
        estado.completo = false;
        estado.erroCompleto = null;
        estado.aviso = null;
        conteudo.replaceChildren(el('p', 'vazio',
            'Escolha um projeto na lista ao lado, ou clique em Adicionar projeto.'));
        return;
    }
    try {
        let dados;
        try {
            dados = await lerCompleto(pasta);
            estado.completo = true;
            estado.erroCompleto = null;
        } catch (erroCompleto) {
            // Núcleo v-h ainda incompleto: a aba Pendências continua com a leitura antiga.
            dados = await lerPasta(pasta);
            estado.completo = false;
            estado.erroCompleto = erroCompleto.message;
        }
        estado.dados = dados;
        estado.trava = dados.trava && typeof dados.trava === 'object'
            ? dados.trava
            : { travado: false };
        if (dados.revisoes && dados.revisoes.pendencias) {
            dados.revisao = dados.revisoes.pendencias;
        }
        if (!preservarAviso) {
            estado.aviso = null;
            estado.avisoTipo = null;
        }
        localStorage.setItem(CHAVE_PASTA, pasta);
        localStorage.removeItem(CHAVE_PASTA_ANTIGA);
        $('#lido-em').textContent = 'Lido em ' + dados.lidoEm + ' — ' + dados.contexto;
        /* A pasta carregada já vira projeto salvo (1.6.1): aparece no
           lista da sidebar sem precisar salvar à mão. Silencioso e só
           uma vez por pasta (o auto-refresh de 10 s não regrava). */
        if (dados.raiz && estado.ultimoProjetoSalvo !== dados.raiz) {
            estado.ultimoProjetoSalvo = dados.raiz;
            salvarProjetoSilencioso(dados.raiz);
            estado.git = null;
            estado.tarefaSelecionada = null;
            estado.comandoMontado = null;
            carregarGit();
        }
        desenhar();
    } catch (erro) {
        estado.dados = null;
        estado.completo = false;
        estado.erroCompleto = null;
        if (estado.aviso) {
            // A gravação deu certo mas o recarregamento falhou: o aviso não
            // passa pelo `desenhar` (que não roda aqui), então avisa direto.
            mostrarToast(estado.aviso, estado.avisoTipo === 'erro' ? 'erro' : 'ok');
        }
        estado.aviso = null;
        estado.avisoTipo = null;
        $('#lido-em').textContent = '';
        conteudo.replaceChildren(el('div', 'erro', erro.message));
    }
}

function desenhar() {
    atualizarAbas();
    atualizarBotaoTrava();
    atualizarSelosAbas();
    desenharBarraAcoes();
    /* 1.6.1: nenhum aviso fixo no topo da página — todo aviso vira toast,
       uma só vez. (Os alertas de estado dos dados — leitura incompleta e
       contagem inconsistente — continuam na tela: descrevem os dados
       atuais, não o resultado de uma ação.) */
    if (estado.aviso) {
        mostrarToast(estado.aviso, estado.avisoTipo === 'erro' ? 'erro' : 'ok');
        estado.aviso = null;
        estado.avisoTipo = null;
    }
    const conteudo = $('#conteudo');
    conteudo.classList.toggle('largo', estado.aba === 'git');
    if (estado.aba === 'biblioteca') {
        conteudo.replaceChildren(...desenharBiblioteca());
        return;
    }
    if (estado.aba === 'instalar') {
        conteudo.replaceChildren(...desenharInstalar());
        return;
    }
    if (estado.aba === 'sobre') {
        conteudo.replaceChildren(...desenharSobre());
        return;
    }
    if (estado.aba === 'configuracoes') {
        conteudo.replaceChildren(...desenharConfiguracoes());
        return;
    }
    if (!estado.dados) {
        conteudo.replaceChildren(el('p', 'vazio',
            'Escolha um projeto na lista ao lado, ou clique em Adicionar projeto. '
            + 'O conteúdo carrega sozinho quando o projeto abre.'));
        return;
    }
    switch (estado.aba) {
        case 'estado': conteudo.replaceChildren(...desenharEstadoLog()); break;
        case 'decisoes': conteudo.replaceChildren(...desenharDecisoes()); break;
        case 'armadilhas': conteudo.replaceChildren(...desenharArmadilhas()); break;
        case 'telas': conteudo.replaceChildren(...desenharTelas()); break;
        case 'padroes': conteudo.replaceChildren(...desenharMapa()); break;
        case 'git': conteudo.replaceChildren(...desenharGit()); break;
        default: conteudo.replaceChildren(...desenharPendencias()); break;
    }
}

/* ---------- Abas ---------- */

function desenharAbas() {
    const nav = $('#abas');
    nav.replaceChildren();
    for (const [valor, rotulo] of ABAS) {
        const botao = el('button', valor === estado.aba ? 'ativo' : '');
        botao.append(criarIcone(ICONES_ABAS[valor]), el('span', null, rotulo));
        botao.type = 'button';
        botao.dataset.aba = valor;
        if (valor === 'git' || valor === 'pendencias') {
            const selo = el('span', 'selo-aba', '');
            selo.id = 'selo-aba-' + valor;
            selo.hidden = true;
            botao.append(selo);
        }
        botao.addEventListener('click', () => trocarAba(valor));
        nav.append(botao);
    }
    atualizarSelosAbas();
}

/**
 * Selos de notificação nas abas (sem toast): tarefas do git esperando
 * na aba Git (1.7.0) e pendências em análise na aba Pendências (1.9.0).
 * Sem notificação, sem selo. As pendências em análise também vão para
 * o selo da barra de tarefas, somadas às tarefas do git.
 */
function atualizarSelosAbas() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const totalGit = estado.git && Array.isArray(estado.git.fila) ? estado.git.fila.length : 0;
    const ativas = estado.dados && estado.dados.pendencias
        && Array.isArray(estado.dados.pendencias.ativas)
        ? estado.dados.pendencias.ativas
        : [];
    const totalAnalise = ativas.filter((p) => p.status === 'analise').length;
    const desenharSelo = (id, total) => {
        const selo = document.querySelector(id);
        if (!selo) {
            return;
        }
        selo.textContent = total > 9 ? '9+' : String(total);
        selo.hidden = total === 0;
    };
    desenharSelo('#selo-aba-git', totalGit);
    desenharSelo('#selo-aba-pendencias', totalAnalise);
    if (window.painel && typeof window.painel.definirSeloAnalise === 'function') {
        window.painel.definirSeloAnalise(totalAnalise);
    }
}

function atualizarAbas() {
    for (const botao of document.querySelectorAll('#abas button')) {
        botao.classList.toggle('ativo', botao.dataset.aba === estado.aba);
    }
    for (const botao of document.querySelectorAll('[data-aba-topo]')) {
        botao.classList.toggle('ativo', botao.dataset.abaTopo === estado.aba);
    }
}

function trocarAba(aba) {
    estado.aba = aba;
    if (aba === 'biblioteca') {
        carregarBiblioteca();
    }
    if (aba === 'sobre') {
        carregarSobre();
    }
    if (aba === 'git') {
        carregarGit();
    }
    if (aba === 'configuracoes') {
        carregarConfiguracoes();
    }
    desenhar();
}

/* ---------- Barra de ações (1.6.0): tudo no topo, nada no fim ---------- */

/** Um botão da barra de ações: rótulo, o que faz e se começa desabilitado. */
function botaoAcao(rotulo, aoClicar, desabilitado) {
    const botao = el('button', null, rotulo);
    botao.type = 'button';
    if (desabilitado) {
        botao.disabled = true;
    }
    botao.addEventListener('click', aoClicar);
    return botao;
}

/** Ações da aba atual: cada uma abre um modal (nunca um formulário no fim da página). */
function acoesDaAba(aba) {
    const anotacoes = (estado.dados && estado.dados.estado && estado.dados.estado.anotacoes) || [];
    const temSemId = anotacoes.some((a) => !a.id);
    switch (aba) {
        case 'pendencias':
            return [{ rotulo: 'Nova pendência', executar: abrirModalNovaPendencia }];
        case 'estado':
            return [
                { rotulo: 'Adicionar anotação', executar: abrirModalNovaAnotacao },
                { rotulo: 'Adicionar entrada no log', executar: abrirModalNovoLog },
                { rotulo: 'Capturar anotações sem ID', executar: capturarAnotacoes, desabilitado: !temSemId },
            ];
        case 'decisoes':
            return [{ rotulo: 'Adicionar decisão', executar: abrirModalNovaDecisao }];
        case 'armadilhas':
            return [{ rotulo: 'Adicionar armadilha', executar: abrirModalNovaArmadilha }];
        case 'biblioteca': {
            const acoes = [{ rotulo: 'Criar padrão', executar: abrirModalNovoPadrao }];
            if (estado.padraoAberto) {
                acoes.push(
                    { rotulo: 'Adicionar item', executar: abrirModalNovoItemPadrao },
                    { rotulo: 'Criar seção', executar: abrirModalNovaSecaoPadrao },
                    { rotulo: 'Aplicar padrão', executar: abrirModalAplicarPadrao },
                );
            }
            return acoes;
        }
        /* 1.6.1: Instalar e Sobre são telas simples — os botões ficam
           dentro da janela da própria tela, não na barra de ações. A aba
           Projetos não existe mais: virou o seletor na sidebar. */
        default:
            return [];
    }
}

function desenharBarraAcoes() {
    const barra = $('#barra-acoes');
    if (!barra) {
        return;
    }
    barra.replaceChildren();
    for (const acao of acoesDaAba(estado.aba)) {
        barra.append(botaoAcao(acao.rotulo, acao.executar, acao.desabilitado));
    }
}

function avisoCompleto() {
    if (estado.completo) {
        return null;
    }
    return el('div', 'alerta',
        'Leitura completa indisponível (' + (estado.erroCompleto || 'sem detalhes')
        + '). Esta aba precisa do núcleo v-h; a aba Pendências continua funcionando.');
}

/* ---------- Aba Pendências (existente, mantida) ---------- */

function desenharPendencias() {
    const { estado: est, pendencias } = estado.dados;
    const partes = [];

    partes.push(desenharEstado(est));

    if (pendencias.ativasDeclaradas !== null && pendencias.ativasDeclaradas !== pendencias.ativasCalculadas) {
        partes.push(el('div', 'alerta',
            'Inconsistência: o resumo de pendencias.md diz "Ativas: ' + pendencias.ativasDeclaradas +
            '", mas a tabela tem ' + pendencias.ativasCalculadas + ' (pendente + parcial + análise).'));
    }

    partes.push(desenharResumo(pendencias));
    partes.push(desenharBuscaRef(pendencias));

    if (est.anotacoes && est.anotacoes.length) {
        partes.push(desenharAnotacoes(est.anotacoes));
    }

    partes.push(desenharLista(pendencias));
    return partes;
}

function desenharEstado(est) {
    const caixa = el('div', 'estado');
    if (!est.existe) {
        caixa.append(el('span', null, 'estado-atual.md não encontrado nessa pasta.'));
        return caixa;
    }
    const y = est.yaml || {};
    const campos = [
        ['Dia de trabalho', y.dia_de_trabalho],
        ['Status do dia', y.status_dia],
        ['Jornada iniciada', y.jornada_iniciada_em],
        ['Último checkpoint', y.ultima_atualizacao],
    ];
    if (estado.dados && estado.dados.padraoEmUso !== undefined) {
        campos.push(['Padrão em uso', estado.dados.padraoEmUso || 'não identificado']);
    }
    for (const [rotulo, valor] of campos) {
        const item = el('span');
        item.append(el('b', null, rotulo + ': '), document.createTextNode(valor || '—'));
        caixa.append(item);
    }
    return caixa;
}

/** Resumo (1.6.1): os painéis de contagem SÃO a navegação entre os tipos
 * de pendência — clicar num painel filtra a lista. Não há mais botões de
 * filtro separados. */
function desenharResumo(p) {
    const grade = el('div', 'resumo');
    const todas = [...p.ativas, ...p.concluidas, ...p.descartadas];
    const contar = (status) => todas.filter((item) => item.status === status).length;
    const itens = [
        ['Ativas', p.ativasCalculadas, 'ativas'],
        ['Pendente', contar('pendente'), 'pendente'],
        ['Parcial', contar('parcial'), 'parcial'],
        ['Em análise', contar('analise'), 'analise'],
        ['Anotação', todas.filter((item) => item.origem.startsWith('anotacao')).length, 'anotacao'],
        ['Concluídas', contar('concluido'), 'concluido'],
        ['Descartadas', contar('descartado'), 'descartado'],
    ];
    for (const [rotulo, valor, filtro] of itens) {
        const caixa = el('button', 'num' + (estado.filtro === filtro ? ' ativo' : ''));
        caixa.type = 'button';
        caixa.setAttribute('aria-pressed', estado.filtro === filtro ? 'true' : 'false');
        caixa.append(el('div', 'valor', String(valor)), el('div', 'rotulo', rotulo));
        caixa.addEventListener('click', () => {
            estado.filtro = filtro;
            desenhar();
        });
        grade.append(caixa);
    }
    return grade;
}

function desenharAnotacoes(anotacoes) {
    const caixa = el('div', 'anotacoes');
    caixa.append(el('h2', null, 'Anotações manuais (estado-atual.md)'));
    const lista = el('ul');
    for (const a of anotacoes) {
        const li = el('li');
        if (a.id) {
            li.append(el('strong', null, a.id + ' '), document.createTextNode(a.texto));
        } else {
            li.append(el('span', 'sem-id', '[sem ID] ' + a.texto));
        }
        lista.append(li);
    }
    caixa.append(lista);
    return caixa;
}

function filtrar(p) {
    const todas = [...p.ativas, ...p.concluidas, ...p.descartadas];
    switch (estado.filtro) {
        case 'ativas': return p.ativas.filter((x) => STATUS_ATIVOS.includes(x.status));
        case 'anotacao': return todas.filter((x) => x.origem.startsWith('anotacao'));
        case 'todas': return todas;
        default: return todas.filter((x) => x.status === estado.filtro);
    }
}

function ordenar(lista) {
    // Origem "anotacao" primeiro (prioridade de análise), depois Pri maior, depois ID.
    return [...lista].sort((a, b) => {
        const aa = a.origem.startsWith('anotacao') ? 1 : 0;
        const bb = b.origem.startsWith('anotacao') ? 1 : 0;
        if (aa !== bb) return bb - aa;
        if (a.pri !== b.pri) return b.pri - a.pri;
        return a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
    });
}

/** Busca pela referência (número do P-###): aceita "16", "016" ou "P-016".
 * Com texto na caixa, procura em TODAS as pendências (ativas, concluídas e
 * descartadas), independente do filtro selecionado nos painéis. Digitar só
 * redesenha a lista, para a caixa não perder o foco. */
function desenharBuscaRef(p) {
    const caixa = el('div', 'busca-ref');
    const rotulo = el('label', null, 'Buscar pela referência');
    rotulo.htmlFor = 'busca-ref-entrada';
    const entrada = el('input');
    entrada.id = 'busca-ref-entrada';
    entrada.type = 'text';
    entrada.inputMode = 'numeric';
    entrada.placeholder = 'Ex.: 16 ou P-016';
    entrada.value = estado.buscaRef;
    const limpar = el('button', 'btn-status sec', 'Limpar');
    limpar.type = 'button';
    limpar.style.display = estado.buscaRef ? '' : 'none';
    entrada.addEventListener('input', () => {
        estado.buscaRef = entrada.value;
        limpar.style.display = estado.buscaRef ? '' : 'none';
        atualizarListaPendencias(p);
    });
    limpar.addEventListener('click', () => {
        estado.buscaRef = '';
        entrada.value = '';
        limpar.style.display = 'none';
        atualizarListaPendencias(p);
        entrada.focus();
    });
    caixa.append(rotulo, entrada, limpar);
    return caixa;
}

function atualizarListaPendencias(p) {
    const antiga = document.getElementById('lista-pendencias');
    if (antiga) antiga.replaceWith(desenharLista(p));
}

function correspondeRef(item, busca) {
    const digitos = busca.replace(/\D/g, '');
    if (!digitos) return true;
    const numero = String(Number.parseInt(item.id.replace(/\D/g, ''), 10));
    return numero.startsWith(digitos)
        || item.id.replace(/\D/g, '').startsWith(digitos.padStart(3, '0'));
}

function desenharLista(p) {
    const buscando = estado.buscaRef.replace(/\D/g, '') !== '';
    const base = buscando
        ? [...p.ativas, ...p.concluidas, ...p.descartadas]
            .filter((item) => correspondeRef(item, estado.buscaRef))
        : filtrar(p);
    const itens = ordenar(base);
    if (!itens.length) {
        const vazio = el('p', 'vazio', buscando
            ? 'Nenhuma pendência com essa referência.'
            : 'Nenhuma pendência nesse filtro.');
        vazio.id = 'lista-pendencias';
        return vazio;
    }
    const lista = el('div', 'lista');
    lista.id = 'lista-pendencias';
    for (const item of itens) lista.append(desenharCard(item));
    return lista;
}

function desenharCard(p) {
    const card = el('article', 'pend s-' + p.status);

    const cab = el('div', 'pend-cab');
    cab.append(el('span', 'pend-id', p.id));
    cab.append(el('span', 'selo ' + p.status, ROTULO_STATUS[p.status] || p.status || 'sem status'));
    cab.append(el('span', 'selo pri', 'Pri ' + p.pri));
    if (p.origem.startsWith('anotacao')) cab.append(el('span', 'selo anotacao', 'anotação'));
    if (estaNasAtivas(p)) {
        const botaoEditar = el('button', 'btn-status sec', 'Editar');
        botaoEditar.type = 'button';
        botaoEditar.addEventListener('click', () => editarPendencia(p, botaoEditar));
        cab.append(botaoEditar);
        const botao = el('button', 'btn-status sec', 'Alterar status');
        botao.type = 'button';
        botao.addEventListener('click', () => abrirModalStatus(p, botao));
        cab.append(botao);
    } else {
        cab.append(el('span', 'discreto', 'status fixado pela seção'));
    }
    card.append(cab);

    card.append(el('div', 'pend-titulo', p.titulo || '(sem título)'));
    if (p.motivo) card.append(el('div', 'pend-motivo', p.motivo));

    const meta = el('div', 'pend-meta');
    if (p.origem) meta.append(el('span', null, 'Origem: ' + p.origem));
    if (p.dono) meta.append(el('span', null, 'Dono: ' + p.dono));
    if (p.evidencia) meta.append(el('span', null, 'Evidência: ' + p.evidencia));
    if (p.atualizado) meta.append(el('span', null, p.atualizado));
    if (meta.children.length) card.append(meta);

    return card;
}

function estaNasAtivas(p) {
    return Boolean(estado.dados && estado.dados.pendencias.ativas.includes(p));
}

/** Status da pendência em modal ancorado ao botão (antes era um painel dentro do cartão). */
function abrirModalStatus(p, ancora) {
    const caixa = el('div');
    caixa.append(el('p', null, 'Novo status para ' + p.id + ':'));
    const botoes = el('div', 'modal-acoes');
    for (const [valor, rotulo] of OPCOES_STATUS) {
        const opcao = el('button', valor === p.status ? 'sec' : '', rotulo);
        opcao.type = 'button';
        if (valor === p.status) {
            opcao.disabled = true;
        }
        opcao.addEventListener('click', () => aplicarStatus(p, valor, botoes));
        botoes.append(opcao);
    }
    caixa.append(botoes);
    abrirModal('Alterar status', caixa, ancora);
}

async function aplicarStatus(p, novoStatus, botoes) {
    if (novoStatus === p.status) {
        return;
    }
    const rotulo = ROTULO_STATUS[novoStatus] || novoStatus;
    if ((novoStatus === 'concluido' || novoStatus === 'descartado')
        && !(await confirmarModal('Marcar ' + p.id + ' como ' + rotulo + '?'))) {
        return;
    }

    const pasta = estado.dados.raiz;
    if (botoes) {
        botoes.querySelectorAll('button').forEach((botao) => {
            botao.disabled = true;
        });
    }

    try {
        const resposta = await window.painel.alterarStatus(
            pasta,
            p.id,
            novoStatus,
            estado.dados.revisao,
        );
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao alterar o status.');
        }
        estado.aviso = resposta.dados && resposta.dados.aviso ? resposta.dados.aviso : null;
        fecharModal(true);
        await carregar(pasta, true);
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/* ---------- Nova pendência e edição (aba Pendências) ---------- */

function campoRotulado(id, rotulo, valorInicial, tipo) {
    const rotuloEl = el('label', null, rotulo);
    rotuloEl.htmlFor = id;
    const campo = document.createElement('input');
    campo.id = id;
    campo.type = tipo || 'text';
    campo.value = valorInicial || '';
    const caixa = el('div', 'campo');
    caixa.append(rotuloEl, campo);
    return caixa;
}

function campoTextareaRotulado(id, rotulo, valorInicial, linhas) {
    const rotuloEl = el('label', null, rotulo);
    rotuloEl.htmlFor = id;
    const campo = document.createElement('textarea');
    campo.id = id;
    campo.rows = linhas || 3;
    campo.value = valorInicial || '';
    const caixa = el('div', 'campo');
    caixa.append(rotuloEl, campo);
    return caixa;
}

/** Rótulo visível de uma seção `##`: "Seção 0 — Título" quando o título
 * começa com número, senão "Seção — Título". "Seção" é o nome do bloco `##`;
 * "sessão" fica reservado para a sessão de trabalho (dia de trabalho). */
function rotuloSecao(titulo) {
    const comNumero = String(titulo || '').match(/^(\d+)\.\s*(.+)$/u);
    if (comNumero) {
        return 'Seção ' + comNumero[1] + ' — ' + comNumero[2];
    }
    return 'Seção — ' + (titulo || '');
}

function campoSelectRotulado(id, rotulo, opcoes, valorSelecionado) {
    const rotuloEl = el('label', null, rotulo);
    rotuloEl.htmlFor = id;
    const campo = document.createElement('select');
    campo.id = id;
    for (const [valor, texto] of opcoes) {
        const opcao = document.createElement('option');
        opcao.value = valor;
        opcao.textContent = texto;
        if (valor === valorSelecionado) opcao.selected = true;
        campo.append(opcao);
    }
    const caixa = el('div', 'campo');
    caixa.append(rotuloEl, campo);
    return caixa;
}

/** Nova pendência em modal, pela barra de ações no topo (1.6.0). */
function abrirModalNovaPendencia() {
    abrirModal('Nova pendência', formNovaPendencia());
}

function formNovaPendencia() {
    const form = document.createElement('form');
    form.id = 'form-nova-pendencia';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(
        campoRotulado('campo-nova-titulo', 'Título', ''),
        campoRotulado('campo-nova-motivo', 'Motivo', ''),
        campoRotulado('campo-nova-pri', 'Pri (0–5)', '3', 'number'),
        campoRotulado('campo-nova-origem', 'Origem', ''),
        campoRotulado('campo-nova-dono', 'Dono', ''),
    );
    const botao = el('button', null, 'Criar pendência');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.criarPendencia(pastaAtual(), {
                titulo: form.querySelector('#campo-nova-titulo').value,
                motivo: form.querySelector('#campo-nova-motivo').value,
                pri: form.querySelector('#campo-nova-pri').value,
                origem: form.querySelector('#campo-nova-origem').value,
                dono: form.querySelector('#campo-nova-dono').value,
            }, revisaoDe('pendencias'));
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao criar a pendência.');
            }
            const id = resposta.dados && resposta.dados.id ? resposta.dados.id : 'nova pendência';
            fecharModal(true);
            await aposGravar('Pendência ' + id + ' criada.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    return form;
}

/* Edição em modal ancorado ao botão (1.6.0; antes era um formulário dentro do cartão). */
function editarPendencia(p, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(
        campoRotulado('campo-editar-titulo', 'Título', p.titulo || ''),
        campoRotulado('campo-editar-motivo', 'Motivo', p.motivo || ''),
        campoRotulado('campo-editar-pri', 'Pri (0–5)', String(p.pri), 'number'),
        campoSelectRotulado('campo-editar-status', 'Status', OPCOES_STATUS, p.status),
    );
    const botaoSalvar = el('button', null, 'Salvar edição');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const titulo = form.querySelector('#campo-editar-titulo').value;
        const motivo = form.querySelector('#campo-editar-motivo').value;
        const pri = form.querySelector('#campo-editar-pri').value;
        const novoStatus = form.querySelector('#campo-editar-status').value;
        if (novoStatus && novoStatus !== p.status
            && (novoStatus === 'concluido' || novoStatus === 'descartado')
            && !(await confirmarModal('Marcar ' + p.id + ' como ' + (ROTULO_STATUS[novoStatus] || novoStatus) + '?'))) {
            return;
        }
        const campos = {};
        if (titulo.trim() !== '') campos.titulo = titulo;
        if (motivo.trim() !== '') campos.motivo = motivo;
        if (pri.trim() !== '') campos.pri = pri;
        if (novoStatus !== '' && novoStatus !== p.status) {
            campos.status = novoStatus;
            if (novoStatus === 'concluido' || novoStatus === 'descartado') {
                campos.confirmacaoHumana = true;
            }
        }
        try {
            const resposta = await window.painel.editarPendencia(
                pastaAtual(), p.id, campos, revisaoDe('pendencias'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao editar a pendência.');
            }
            fecharModal(true);
            await aposGravar('Pendência ' + p.id + ' atualizada.'
                + (resposta.dados && resposta.dados.aviso ? ' ' + resposta.dados.aviso : ''));
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Editar pendência ' + p.id, form, ancora);
}

/* ---------- Aba Estado e Log ---------- */

function desenharEstadoLog() {
    const partes = [];
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    partes.push(desenharEstado(estado.dados.estado));

    const anotacoes = (estado.dados.estado && estado.dados.estado.anotacoes) || [];
    const caixaAnot = el('section', 'secao');
    caixaAnot.append(el('h2', null, 'Anotações manuais'));
    if (anotacoes.length) {
        caixaAnot.append(desenharAnotacoes(anotacoes));
    } else {
        caixaAnot.append(el('p', 'discreto', 'Nenhuma anotação manual em estado-atual.md.'));
    }
    const temSemId = anotacoes.some((a) => !a.id);
    if (!temSemId) {
        caixaAnot.append(el('span', 'discreto', 'Todas as anotações já têm ID.'));
    }
    partes.push(caixaAnot);

    const log = estado.dados.log || { entradas: [], total: 0 };
    const caixaLog = el('section', 'secao');
    caixaLog.append(el('h2', null, 'Log (' + (log.total || 0) + ' entradas)'));
    if (log.entradas && log.entradas.length) {
        const lista = el('ul', 'log-lista');
        for (const entrada of log.entradas) {
            const li = el('li');
            if (entrada.data) {
                li.append(el('strong', null, entrada.data + ' '));
            }
            li.append(document.createTextNode(entrada.texto || entrada.raw || ''));
            lista.append(li);
        }
        caixaLog.append(lista);
    } else {
        caixaLog.append(el('p', 'discreto', 'Nenhuma entrada no log.'));
    }
    partes.push(caixaLog);

    return partes;
}

/** Anotação e entrada de log em modal, pela barra de ações no topo (1.6.0). */
function abrirModalNovaAnotacao() {
    const form = document.createElement('form');
    form.id = 'form-adicionar-anotacao';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-anotacao-texto', 'Anotação', ''));
    const botao = el('button', null, 'Adicionar anotação');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarAnotacao(
                pastaAtual(), form.querySelector('#campo-anotacao-texto').value, revisaoDe('estado'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a anotação.');
            }
            fecharModal(true);
            await aposGravar('Anotação adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Adicionar anotação', form);
}

function abrirModalNovoLog() {
    const form = document.createElement('form');
    form.id = 'form-adicionar-log';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-log-texto', 'Entrada', ''));
    const botao = el('button', null, 'Adicionar entrada no log');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarLog(
                pastaAtual(), form.querySelector('#campo-log-texto').value, revisaoDe('log'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a entrada no log.');
            }
            const total = resposta.dados && resposta.dados.total !== undefined
                ? ' Total: ' + resposta.dados.total + '.'
                : '';
            const rot = resposta.dados && resposta.dados.rotacionado
                ? ' Entradas antigas foram arquivadas.'
                : '';
            fecharModal(true);
            await aposGravar('Entrada adicionada ao log.' + total + rot);
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Adicionar entrada no log', form);
}

async function capturarAnotacoes() {
    try {
        const resposta = await window.painel.capturarAnotacoes(pastaAtual(), revisaoDe('estado'));
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao capturar as anotações.');
        }
        const dados = resposta.dados || {};
        const criadas = (dados.criadas || []).join(', ') || 'nenhuma';
        const analise = (dados.paraAnalise || []).join(', ') || 'nenhuma';
        await aposGravar('Anotações capturadas. Criadas: ' + criadas + '. Para análise: ' + analise + '.'
            + (dados.aviso ? ' ' + dados.aviso : ''));
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/* ---------- Aba Decisões (1.6.0: gerenciar como os padrões) ---------- */

function desenharDecisoes() {
    const partes = [];
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    const decisoes = estado.dados.decisoes || [];
    const aprovadas = decisoes.filter((d) => !d.proposta);
    const propostas = decisoes.filter((d) => d.proposta);

    partes.push(desenharGrupoDecisoes('Decisões', aprovadas, 'Nenhuma decisão registrada.'));
    partes.push(desenharGrupoDecisoes('Propostas não aprovadas', propostas, 'Nenhuma proposta.'));
    return partes;
}

/** Um grupo de decisões (uma seção do arquivo ou as propostas): lista com
 * Editar/Excluir por item e botão "Renomear seção" no cabeçalho. A edição
 * é ponto a ponto (1.6.1): a seção inteira não é mais editada de uma vez. */
function desenharGrupoDecisoes(titulo, lista, vazio) {
    const caixa = el('section', 'secao');
    const cab = el('div', 'secao-cab');
    cab.append(el('h2', null, titulo));
    if (lista.length) {
        const botaoSecao = el('button', 'btn-status sec', 'Renomear seção');
        botaoSecao.type = 'button';
        botaoSecao.addEventListener('click', () => abrirModalRenomearSecaoContexto(
            'decisoes.md',
            titulo === 'Propostas não aprovadas' ? 'Propostas não aprovadas' : (lista[0].secao || titulo),
            lista.map((d) => {
                const id = d.id || d.propostaId;
                if (d.proposta) {
                    return id + ' (proposta, NÃO aprovada, não implementar): ' + (d.texto || '');
                }
                return id ? id + ': ' + (d.texto || '') : (d.texto || '');
            }),
            'decisoes',
            botaoSecao,
        ));
        cab.append(botaoSecao);
    }
    caixa.append(cab);
    caixa.append(desenharListaDecisoes(lista, vazio));
    return caixa;
}

function desenharListaDecisoes(lista, vazio) {
    if (!lista.length) {
        return el('p', 'discreto', vazio);
    }
    const ul = el('ul', 'lista-simples');
    for (const d of lista) {
        const li = el('li');
        const id = d.id || d.propostaId;
        if (id) {
            li.append(el('strong', null, id + ' '));
        }
        li.append(document.createTextNode(d.texto || ''));
        const meta = [];
        if (d.secao) meta.push(d.secao);
        if (d.altera) meta.push('altera: ' + d.altera);
        if (meta.length) {
            li.append(el('span', 'discreto', ' (' + meta.join(' · ') + ')'));
        }
        if (id) {
            const botoes = el('span', 'acoes-linha');
            const botaoEditar = el('button', 'btn-status sec', 'Editar');
            botaoEditar.type = 'button';
            botaoEditar.addEventListener('click', () => abrirModalEditarDecisao(d, botaoEditar));
            const botaoExcluir = el('button', 'btn-status sec', 'Excluir');
            botaoExcluir.type = 'button';
            botaoExcluir.addEventListener('click', () => excluirDecisao(d, botaoExcluir));
            botoes.append(botaoEditar, botaoExcluir);
            li.append(botoes);
        } else {
            li.append(el('span', 'discreto', ' (sem ID — renomeie a seção para corrigir)'));
        }
        ul.append(li);
    }
    return ul;
}

function abrirModalNovaDecisao() {
    const form = document.createElement('form');
    form.id = 'form-adicionar-decisao';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(
        campoRotulado('campo-decisao-texto', 'Decisão', ''),
        campoRotulado('campo-decisao-secao', 'Seção', ''),
    );
    const caixaCheck = el('div', 'campo');
    const check = document.createElement('input');
    check.id = 'campo-decisao-proposta';
    check.type = 'checkbox';
    const rotuloCheck = el('label', null, 'É uma proposta (vai para "Propostas não aprovadas")');
    rotuloCheck.htmlFor = 'campo-decisao-proposta';
    caixaCheck.append(check, rotuloCheck);
    form.append(caixaCheck);
    const botao = el('button', null, 'Adicionar decisão');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarDecisao(
                pastaAtual(),
                form.querySelector('#campo-decisao-texto').value,
                form.querySelector('#campo-decisao-secao').value,
                form.querySelector('#campo-decisao-proposta').checked,
                revisaoDe('decisoes'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a decisão.');
            }
            fecharModal(true);
            await aposGravar('Decisão adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Adicionar decisão', form);
}

function abrirModalEditarDecisao(d, ancora) {
    const id = d.id || d.propostaId;
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoTextareaRotulado('campo-editar-decisao', 'Decisão', d.texto || '', 4));
    const botaoSalvar = el('button', null, 'Salvar decisão');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const novo = form.querySelector('#campo-editar-decisao').value;
        if (novo.trim() === '' || novo.trim() === (d.texto || '')) {
            return;
        }
        try {
            const resposta = await window.painel.editarDecisao(
                pastaAtual(), id, novo.trim(), revisaoDe('decisoes'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao editar a decisão.');
            }
            fecharModal(true);
            await aposGravar('Decisão ' + id + ' atualizada.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Editar decisão ' + id, form, ancora);
}

async function excluirDecisao(d, ancora) {
    const id = d.id || d.propostaId;
    if (!(await confirmarModal('Excluir a decisão ' + id + '?\n\n' + (d.texto || ''), ancora))) {
        return;
    }
    try {
        const resposta = await window.painel.excluirDecisao(
            pastaAtual(), id, revisaoDe('decisoes'),
        );
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao excluir a decisão.');
        }
        await aposGravar('Decisão ' + id + ' excluída.');
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/** Renomear a seção de decisoes.md ou armadilhas.md (1.6.1): só o título
 * muda — as entradas atuais são regravadas como estão. O modal antigo
 * editava a seção inteira (título + uma área de texto por item) e quebrava
 * o layout (campos cortados e sobrepostos, botões espalhados); a edição
 * passa a ser item a item, na tela, e a seção só é renomeada. */
function abrirModalRenomearSecaoContexto(arquivo, secao, entradas, chaveRevisao, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-renomear-secao-titulo', 'Título da seção', secao || ''));
    const botaoSalvar = el('button', null, 'Renomear seção');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tituloNovo = form.querySelector('#campo-renomear-secao-titulo').value;
        if (tituloNovo.trim() === '' || tituloNovo.trim() === secao) {
            return;
        }
        try {
            const resposta = await window.painel.editarSecao(
                pastaAtual(), arquivo, secao,
                { tituloNovo: tituloNovo.trim(), entradas: entradas || [] },
                revisaoDe(chaveRevisao || 'decisoes'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao renomear a seção.');
            }
            fecharModal(true);
            await aposGravar('Seção renomeada para "' + tituloNovo.trim() + '".');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Renomear seção', form, ancora);
}

/* ---------- Aba Armadilhas ---------- */

function desenharArmadilhas() {
    const partes = [];
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    const armadilhas = estado.dados.armadilhas || [];
    const porSecao = new Map();
    for (const a of armadilhas) {
        const secao = a.secao || 'Sem seção';
        if (!porSecao.has(secao)) {
            porSecao.set(secao, []);
        }
        porSecao.get(secao).push(a);
    }
    if (!armadilhas.length) {
        partes.push(el('p', 'discreto', 'Nenhuma armadilha registrada.'));
    }
    for (const [secao, itens] of porSecao) {
        const caixa = el('section', 'secao');
        const cab = el('div', 'secao-cab');
        cab.append(el('h2', null, secao));
        const botaoSecao = el('button', 'btn-status sec', 'Renomear seção');
        botaoSecao.type = 'button';
        botaoSecao.addEventListener('click', () => abrirModalRenomearSecaoContexto(
            'armadilhas.md', secao, itens.map((a) => a.texto || ''), 'armadilhas',
            botaoSecao,
        ));
        cab.append(botaoSecao);
        caixa.append(cab);
        const ul = el('ul', 'lista-simples');
        for (const a of itens) {
            ul.append(el('li', null, a.texto || ''));
        }
        caixa.append(ul);
        partes.push(caixa);
    }

    return partes;
}

/** Armadilha nova em modal, pela barra de ações no topo (1.6.0). */
function abrirModalNovaArmadilha() {
    const form = document.createElement('form');
    form.id = 'form-adicionar-armadilha';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(
        campoRotulado('campo-armadilha-texto', 'Armadilha', ''),
        campoRotulado('campo-armadilha-secao', 'Seção', ''),
    );
    const botao = el('button', null, 'Adicionar armadilha');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarArmadilha(
                pastaAtual(),
                form.querySelector('#campo-armadilha-texto').value,
                form.querySelector('#campo-armadilha-secao').value,
                revisaoDe('armadilhas'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a armadilha.');
            }
            fecharModal(true);
            await aposGravar('Armadilha adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Adicionar armadilha', form);
}

/* ---------- Aba Telas ---------- */

function desenharTelas() {
    const partes = [];
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    const telas = estado.dados.telas || [];
    if (!telas.length) {
        partes.push(el('p', 'discreto', 'Nenhuma tela em contexto/telas/.'));
        return partes;
    }
    const lista = el('div', 'lista');
    for (const tela of telas) {
        const card = el('article', 'pend');
        const y = tela.yaml || {};
        card.append(el('div', 'pend-titulo', tela.nome || tela.arquivo || '(sem nome)'));
        const meta = el('div', 'pend-meta');
        if (y.rota) meta.append(el('span', null, 'Rota: ' + y.rota));
        if (y.status) meta.append(el('span', 'selo', y.status));
        if (y.doc_revisada_em) meta.append(el('span', null, 'Doc revisada em: ' + y.doc_revisada_em));
        if (tela.arquivo) meta.append(el('span', null, tela.arquivo));
        if (meta.children.length) card.append(meta);
        if (tela.corpo) {
            card.append(el('div', 'pend-motivo', String(tela.corpo).slice(0, 400)));
        }
        const botao = el('button', 'btn-status sec', 'Trocar status');
        botao.type = 'button';
        botao.addEventListener('click', () => abrirModalStatusTela(tela, botao));
        card.append(botao);
        lista.append(card);
    }
    partes.push(lista);
    return partes;
}

/* Troca de status da tela em modal ancorado ao botão (1.6.0; antes era um formulário dentro do cartão). */
function abrirModalStatusTela(tela, ancora) {
    const atual = (tela.yaml && tela.yaml.status) || '';
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-novo-status-tela', 'Novo status', atual));
    const botaoSalvar = el('button', null, 'Salvar status');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const novo = form.querySelector('#campo-novo-status-tela').value;
        if (novo.trim() === '' || novo.trim() === atual) {
            return;
        }
        try {
            const resposta = await window.painel.editarStatusTela(
                pastaAtual(), tela.arquivo, novo.trim(), null,
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao trocar o status da tela.');
            }
            fecharModal(true);
            await aposGravar('Status da tela ' + (tela.nome || tela.arquivo) + ' alterado para ' + novo.trim() + '.');
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Trocar status — ' + (tela.nome || tela.arquivo), form, ancora);
}

/* ---------- Aba Mapa (só o mapa do projeto) ---------- */

function desenharMapa() {
    const partes = [];
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    const mapa = estado.dados.mapa || { texto: '', dono: [] };
    const caixaMapa = el('section', 'secao');
    caixaMapa.append(el('h2', null, 'Mapa de donos'));
    if (mapa.dono && mapa.dono.length) {
        const tabela = document.createElement('table');
        tabela.className = 'tabela';
        const cab = document.createElement('tr');
        cab.append(el('th', null, 'Fato'), el('th', null, 'Dono'));
        tabela.append(cab);
        for (const linha of mapa.dono) {
            const tr = document.createElement('tr');
            tr.append(el('td', null, linha.fato || ''), el('td', null, linha.dono || ''));
            tabela.append(tr);
        }
        caixaMapa.append(tabela);
    } else {
        caixaMapa.append(el('p', 'discreto', 'Nenhum dono registrado no mapa.'));
    }
    partes.push(caixaMapa);
    return partes;
}

/* ---------- Aba Padrões (biblioteca em template/contexto/biblioteca-padroes/) ---------- */

async function carregarBiblioteca() {
    try {
        const resposta = await window.painel.listarPadroes();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao listar os padrões.');
        }
        estado.biblioteca = resposta.dados;
    } catch (erro) {
        estado.biblioteca = { erro: erro.message };
    }
    if (!estado.projetos) {
        await carregarProjetos();
    }
    if (estado.aba === 'biblioteca') {
        desenhar();
    }
}

async function abrirPadrao(nome) {
    const resposta = await window.painel.lerPadrao(nome);
    if (!resposta || !resposta.ok) {
        throw new Error((resposta && resposta.erro) || 'Falha ao ler o padrão.');
    }
    estado.padraoSelecionado = nome;
    estado.padraoAberto = resposta.dados;
}

/** Recarrega a lista e, se dado um nome, reabre o padrão. */
async function recarregarBiblioteca(selecionar) {
    try {
        const resposta = await window.painel.listarPadroes();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao listar os padrões.');
        }
        estado.biblioteca = resposta.dados;
        if (selecionar) {
            await abrirPadrao(selecionar);
        } else {
            estado.padraoAberto = null;
            estado.padraoSelecionado = null;
        }
    } catch (erro) {
        estado.aviso = erro.message;
    }
    desenhar();
}

function desenharBiblioteca() {
    const partes = [];

    const caixaUso = el('section', 'secao');
    caixaUso.append(el('h2', null, 'Padrão em uso no projeto aberto'));
    if (!estado.dados) {
        caixaUso.append(el('p', 'discreto', 'Carregue um projeto para ver o padrão em uso.'));
    } else if (estado.dados.padraoEmUso) {
        caixaUso.append(el('p', null, 'Padrão em uso: ' + estado.dados.padraoEmUso));
    } else {
        caixaUso.append(el('p', null, 'Padrão em uso: não identificado'));
    }
    partes.push(caixaUso);

    const caixaLista = el('section', 'secao');
    caixaLista.append(el('h2', null, 'Biblioteca de padrões'));
    caixaLista.append(el('p', 'discreto',
        'Um arquivo .md por padrão em template/contexto/biblioteca-padroes/, no mesmo formato do padroes-projeto.md. '
        + 'O nome do padrão é o nome do arquivo sem .md.'));
    const lista = estado.biblioteca && Array.isArray(estado.biblioteca) ? estado.biblioteca : [];
    if (estado.biblioteca && estado.biblioteca.erro) {
        caixaLista.append(el('div', 'alerta', estado.biblioteca.erro));
    } else if (!estado.biblioteca) {
        caixaLista.append(el('p', 'discreto', 'Carregando…'));
    } else if (!lista.length) {
        caixaLista.append(el('p', 'discreto', 'Nenhum padrão na biblioteca. Crie o primeiro abaixo.'));
    } else {
        const ul = el('ul', 'lista-simples');
        for (const padrao of lista) {
            const li = el('li');
            li.append(el('strong', null, padrao.nome));
            li.append(document.createTextNode(
                ' — ' + padrao.secoes + (padrao.secoes === 1 ? ' seção, ' : ' seções, ')
                + padrao.itens + (padrao.itens === 1 ? ' item' : ' itens')));
            const botoes = el('span', 'acoes-linha');
            const botaoVer = el('button', 'btn-status sec', 'Ver / editar');
            botaoVer.type = 'button';
            botaoVer.addEventListener('click', async () => {
                try {
                    await abrirPadrao(padrao.nome);
                    desenhar();
                } catch (erro) {
                    estado.aviso = erro.message;
                    desenhar();
                }
            });
            const botaoRenomear = el('button', 'btn-status sec', 'Renomear');
            botaoRenomear.type = 'button';
            botaoRenomear.addEventListener('click', () => abrirModalRenomearPadrao(padrao.nome, botaoRenomear));
            const botaoCopiar = el('button', 'btn-status sec', 'Copiar');
            botaoCopiar.type = 'button';
            botaoCopiar.addEventListener('click', () => copiarPadrao(padrao.nome));
            const botaoExcluir = el('button', 'btn-status sec', 'Excluir');
            botaoExcluir.type = 'button';
            botaoExcluir.addEventListener('click', () => excluirPadrao(padrao.nome, botaoExcluir));
            botoes.append(botaoVer, botaoRenomear, botaoCopiar, botaoExcluir);
            li.append(botoes);
            ul.append(li);
        }
        caixaLista.append(ul);
    }
    partes.push(caixaLista);

    if (estado.padraoAberto) {
        partes.push(...desenharPadraoAberto());
    }
    return partes;
}

/** Criar padrão em modal, pela barra de ações no topo (1.6.0). */
function abrirModalNovoPadrao() {
    const form = document.createElement('form');
    form.id = 'form-criar-padrao';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-novo-padrao-nome', 'Nome do padrão', ''));
    const botao = el('button', null, 'Criar padrão');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nome = form.querySelector('#campo-novo-padrao-nome').value;
        if (nome.trim() === '') {
            mostrarToast('Informe o nome do padrão.', 'erro');
            return;
        }
        try {
            const resposta = await window.painel.criarPadrao(nome.trim());
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao criar o padrão.');
            }
            estado.aviso = 'Padrão "' + (resposta.dados && resposta.dados.nome ? resposta.dados.nome : nome.trim()) + '" criado.';
            fecharModal(true);
            await recarregarBiblioteca(nome.trim());
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Criar padrão', form);
}

/* Renomear em modal (1.6.0; antes era um formulário dentro da linha). */
function abrirModalRenomearPadrao(nome, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-renomear-padrao', 'Nome novo', nome));
    const botaoSalvar = el('button', null, 'Salvar nome');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const novo = form.querySelector('#campo-renomear-padrao').value;
        if (novo.trim() === '' || novo.trim() === nome) {
            return;
        }
        try {
            const resposta = await window.painel.renomearPadrao(nome, novo.trim());
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao renomear o padrão.');
            }
            estado.aviso = 'Padrão renomeado para "' + novo.trim() + '" (arquivo e tag atualizados).';
            fecharModal(true);
            await recarregarBiblioteca(novo.trim());
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Renomear padrão', form, ancora);
}

async function copiarPadrao(nome) {
    try {
        const resposta = await window.painel.copiarPadrao(nome);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao copiar o padrão.');
        }
        estado.aviso = 'Padrão "' + nome + '" copiado como "' + resposta.dados.para + '".';
        await recarregarBiblioteca(resposta.dados.para);
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

async function excluirPadrao(nome, ancora) {
    if (!(await confirmarModal('Excluir o padrão "' + nome + '" da biblioteca? O arquivo será apagado.', ancora))) {
        return;
    }
    try {
        const resposta = await window.painel.excluirPadrao(nome);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao excluir o padrão.');
        }
        estado.biblioteca = resposta.dados;
        if (estado.padraoSelecionado === nome) {
            estado.padraoAberto = null;
            estado.padraoSelecionado = null;
        }
        estado.aviso = 'Padrão "' + nome + '" excluído da biblioteca.';
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

function desenharPadraoAberto() {
    const padrao = estado.padraoAberto;
    const partes = [];
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Padrão: ' + padrao.nome));
    if (padrao.tag) {
        caixa.append(el('p', 'discreto', 'Tag: <!-- padrão: ' + padrao.tag + ' -->'));
    }
    if (!padrao.secoes || !padrao.secoes.length) {
        caixa.append(el('p', 'discreto', 'Sem seções. Adicione a primeira abaixo.'));
    }
    for (const secao of padrao.secoes || []) {
        caixa.append(el('h3', null, rotuloSecao(secao.titulo || '')));
        const botaoEditarSecao = el('button', 'btn-status sec', 'Renomear seção');
        botaoEditarSecao.type = 'button';
        botaoEditarSecao.addEventListener('click', () => abrirModalRenomearSecaoPadrao(secao, botaoEditarSecao));
        caixa.append(botaoEditarSecao);
        if (!secao.linhas || !secao.linhas.length) {
            caixa.append(el('p', 'discreto', 'Sem itens.'));
        } else {
            const ul = el('ul', 'lista-simples');
            secao.linhas.forEach((entrada, indice) => {
                const li = el('li');
                li.append(document.createTextNode(entrada.texto));
                const botoes = el('span', 'acoes-linha');
                const botaoEditar = el('button', 'btn-status sec', 'Editar');
                botaoEditar.type = 'button';
                botaoEditar.addEventListener('click', () => abrirModalEditarItemPadrao(secao.titulo, indice, entrada.texto, botaoEditar));
                const botaoExcluir = el('button', 'btn-status sec', 'Excluir');
                botaoExcluir.type = 'button';
                botaoExcluir.addEventListener('click', () => excluirItemPadrao(secao.titulo, indice, entrada.texto, botaoExcluir));
                botoes.append(botaoEditar, botaoExcluir);
                li.append(botoes);
                ul.append(li);
            });
            caixa.append(ul);
        }
    }

    partes.push(caixa);
    return partes;
}

/* Edição de item em modal (1.6.0; antes era um formulário dentro da linha).
   O item é a entrada inteira: a área de texto aceita várias linhas e a
   edição regrava a entrada com as continuações, sem perdê-las. */
function abrirModalEditarItemPadrao(secao, indice, textoAtual, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoTextareaRotulado('campo-editar-item-padrao', 'Item', textoAtual, 4));
    const botaoSalvar = el('button', null, 'Salvar item');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const novo = form.querySelector('#campo-editar-item-padrao').value;
        if (novo.trim() === '' || novo.trim() === textoAtual) {
            return;
        }
        try {
            const resposta = await window.painel.editarItemPadrao(
                estado.padraoAberto.nome, secao, indice, novo.trim(),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao editar o item.');
            }
            mostrarToast('Item salvo.', 'ok');
            fecharModal(true);
            await recarregarBiblioteca(estado.padraoAberto.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Editar item', form, ancora);
}

/* Renomear a seção do padrão (1.6.1): só o título muda — os itens atuais
   são regravados como estão. O modal antigo editava a seção inteira
   (título + uma área de texto por item) e quebrava o layout (campos
   cortados e sobrepostos, botões espalhados — ver as fotos do Dawison);
   a edição passa a ser item a item, na tela, e a seção só é renomeada. */
function abrirModalRenomearSecaoPadrao(secao, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-renomear-secao-titulo', 'Título da seção', secao.titulo || ''));
    const botaoSalvar = el('button', null, 'Renomear seção');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tituloNovo = form.querySelector('#campo-renomear-secao-titulo').value;
        if (tituloNovo.trim() === '' || tituloNovo.trim() === secao.titulo) {
            return;
        }
        try {
            const resposta = await window.painel.editarSecaoPadrao(
                estado.padraoAberto.nome, secao.titulo,
                {
                    tituloNovo: tituloNovo.trim(),
                    entradas: (secao.linhas || []).map((entrada) => entrada.texto),
                },
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao renomear a seção.');
            }
            estado.aviso = 'Seção renomeada para "' + tituloNovo.trim() + '".';
            estado.avisoTipo = 'ok';
            fecharModal(true);
            await recarregarBiblioteca(estado.padraoAberto.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Renomear seção', form, ancora);
}

/** Adicionar item a uma seção do padrão aberto, em modal pela barra de ações. */
function abrirModalNovoItemPadrao() {
    const padrao = estado.padraoAberto;
    if (!padrao) {
        return;
    }
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    const opcoes = (padrao.secoes || []).map((secao) => [secao.titulo, secao.titulo]);
    form.append(
        campoSelectRotulado('campo-novo-item-secao', 'Seção', opcoes, (padrao.secoes[0] || {}).titulo || ''),
        campoRotulado('campo-novo-item-texto', 'Item', ''),
    );
    const botao = el('button', null, 'Adicionar item');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secao = form.querySelector('#campo-novo-item-secao').value;
        const texto = form.querySelector('#campo-novo-item-texto').value;
        if (texto.trim() === '') {
            return;
        }
        try {
            const resposta = await window.painel.adicionarItemPadrao(
                padrao.nome, secao, texto.trim(),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar o item.');
            }
            mostrarToast('Item adicionado à seção "' + secao + '".', 'ok');
            fecharModal(true);
            await recarregarBiblioteca(padrao.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Adicionar item', form);
}

/** Criar seção no padrão aberto, em modal pela barra de ações. */
function abrirModalNovaSecaoPadrao() {
    const padrao = estado.padraoAberto;
    if (!padrao) {
        return;
    }
    const form = document.createElement('form');
    form.id = 'form-nova-secao-padrao';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(
        campoRotulado('campo-nova-secao-padrao', 'Nova seção', ''),
        campoRotulado('campo-nova-secao-item', 'Primeiro item', ''),
    );
    const botao = el('button', null, 'Criar seção');
    botao.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secao = form.querySelector('#campo-nova-secao-padrao').value;
        const item = form.querySelector('#campo-nova-secao-item').value;
        if (secao.trim() === '' || item.trim() === '') {
            mostrarToast('Informe o nome da seção e o primeiro item.', 'erro');
            return;
        }
        try {
            const resposta = await window.painel.adicionarItemPadrao(
                padrao.nome, secao.trim(), item.trim(),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao criar a seção.');
            }
            mostrarToast('Seção "' + secao.trim() + '" criada.', 'ok');
            fecharModal(true);
            await recarregarBiblioteca(padrao.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    abrirModal('Criar seção', form);
}

async function excluirItemPadrao(secao, indice, texto, ancora) {
    if (!(await confirmarModal('Excluir este item do padrão "' + estado.padraoAberto.nome + '"?\n\n' + texto, ancora))) {
        return;
    }
    try {
        const resposta = await window.painel.excluirItemPadrao(
            estado.padraoAberto.nome, secao, indice,
        );
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao excluir o item.');
        }
        await recarregarBiblioteca(estado.padraoAberto.nome);
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/** Aplicar padrão em modal, pela barra de ações no topo (1.6.0). */
function abrirModalAplicarPadrao() {
    const padrao = estado.padraoAberto;
    if (!padrao) {
        return;
    }
    abrirModal('Aplicar padrão "' + padrao.nome + '"', formAplicarPadrao(padrao));
}

function formAplicarPadrao(padrao) {
    const caixa = el('div');
    caixa.append(el('p', null,
        'Copia o arquivo da biblioteca para <projeto>/contexto/padroes-projeto.md, '
        + 'com a tag do padrão na primeira linha. O padroes-projeto.md atual do projeto é substituído.'));

    const form = document.createElement('form');
    form.id = 'form-aplicar-padrao';
    form.className = 'formulario';
    form.autocomplete = 'off';

    const rotuloAlvo = el('label', null, 'Projeto');
    rotuloAlvo.htmlFor = 'campo-aplicar-projeto';
    const alvo = document.createElement('select');
    alvo.id = 'campo-aplicar-projeto';
    const projetosSalvos = estado.projetos && estado.projetos.projetos ? estado.projetos.projetos : [];
    if (estado.dados) {
        const opcao = document.createElement('option');
        opcao.value = estado.dados.raiz;
        opcao.textContent = 'Projeto aberto (' + estado.dados.raiz + ')';
        alvo.append(opcao);
    }
    for (const projeto of projetosSalvos) {
        if (estado.dados && projeto.caminho === estado.dados.raiz) {
            continue;
        }
        const opcao = document.createElement('option');
        opcao.value = projeto.caminho;
        opcao.textContent = projeto.nome + ' — ' + projeto.caminho;
        alvo.append(opcao);
    }
    const caixaCampo = el('div', 'campo');
    caixaCampo.append(rotuloAlvo, alvo);

    const botao = el('button', null, 'Aplicar padrão "' + padrao.nome + '"');
    botao.type = 'submit';
    botao.disabled = alvo.options.length === 0;
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botao, caixaCampo, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        fecharModal(true);
        await aplicarPadraoSelecionado(padrao.nome, alvo.value);
    });
    caixa.append(form);
    if (alvo.options.length === 0) {
        caixa.append(el('span', 'discreto', ' Carregue um projeto ou salve um projeto para aplicar o padrão.'));
    }
    return caixa;
}

async function aplicarPadraoSelecionado(nome, projetoAlvo) {
    if (!projetoAlvo) {
        estado.aviso = 'Escolha o projeto para aplicar o padrão.';
        estado.avisoTipo = 'erro';
        desenhar();
        return;
    }
    let referencias = [];
    try {
        const respostaRefs = await window.painel.referenciasPadroes(projetoAlvo);
        if (respostaRefs && respostaRefs.ok && Array.isArray(respostaRefs.dados)) {
            referencias = respostaRefs.dados;
        }
    } catch {
        // Sem a checagem, a aplicação continua e avisa depois, se houver.
    }
    let mensagem = 'Aplicar o padrão "' + nome + '" ao projeto?\nO padroes-projeto.md atual será substituído.';
    if (referencias.length) {
        mensagem += '\n\nAtenção: o decisoes.md do projeto referencia '
            + referencias.join(', ')
            + ' — a troca pode deixar esses ponteiros apontando para a seção errada.';
    }
    if (!(await confirmarModal(mensagem))) {
        return;
    }
    try {
        const ehAberto = Boolean(estado.dados && estado.dados.raiz === projetoAlvo);
        const resposta = await window.painel.aplicarPadrao(
            nome, projetoAlvo, true, ehAberto ? revisaoDe('padroes') : null,
        );
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao aplicar o padrão.');
        }
        const dados = resposta.dados || {};
        let aviso = 'Padrão "' + nome + '" aplicado ao projeto.'
            + (dados.aviso ? ' ' + dados.aviso : ' Entrada registrada no log.');
        if (dados.avisoDecisoes && dados.referencias && dados.referencias.length) {
            aviso += ' Atenção: o decisoes.md referencia ' + dados.referencias.join(', ')
                + ' — confira os ponteiros para padroes-projeto.md.';
        }
        estado.aviso = aviso;
        estado.avisoTipo = 'ok';
        if (ehAberto) {
            await carregar(projetoAlvo, true);
        } else {
            desenhar();
        }
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/* ---------- Projetos: lista na lateral (1.8.0) ---------- */

/* A antiga aba Projetos virou um menu compacto no topo da sidebar: um
   seletor com os projetos salvos. A pasta carregada já é salva como
   projeto sozinha (ver `salvarProjetoSilencioso`, chamado no `carregar`);
   o seletor só troca o projeto aberto. */

function nomePasta(caminho) {
    const partes = String(caminho || '').split(/[\\/]/).filter(Boolean);
    return partes.length ? partes[partes.length - 1] : String(caminho || '');
}

async function carregarProjetos() {
    try {
        const resposta = await window.painel.projetos();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao listar os projetos.');
        }
        estado.projetos = resposta.dados;
    } catch (erro) {
        estado.projetos = { projetos: [], erro: erro.message };
    }
    desenharListaProjetos();
}

/** Salva a pasta carregada como projeto, sem modal e sem toast: é o que
 * faz o lista da sidebar já trazer a pasta que acabou de ser aberta. */
async function salvarProjetoSilencioso(caminho) {
    try {
        if (typeof window === 'undefined' || !window.painel
            || typeof window.painel.salvarProjeto !== 'function') {
            return;
        }
        const resposta = await window.painel.salvarProjeto(nomePasta(caminho), caminho);
        if (resposta && resposta.ok) {
            estado.projetos = resposta.dados;
            desenharListaProjetos();
        }
    } catch {
        // O projeto continua usável sem estar na lista.
    }
}

/** Lista de projetos na lateral (1.8.0): sem dropdown, item clicável
 * abre o projeto e o conteúdo carrega sozinho; lixeira por projeto. */
function desenharListaProjetos() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const listaEl = document.querySelector('#lista-projetos');
    if (!listaEl) {
        return;
    }
    const lista = estado.projetos && Array.isArray(estado.projetos.projetos)
        ? estado.projetos.projetos
        : [];
    const atual = estado.dados ? estado.dados.raiz : null;
    listaEl.replaceChildren();
    const vistos = new Set();
    const adicionarItem = (projeto) => {
        if (!projeto.caminho || vistos.has(projeto.caminho)) {
            return;
        }
        vistos.add(projeto.caminho);
        const item = el('li', projeto.caminho === atual ? 'projeto ativo' : 'projeto');
        const botao = el('button', 'projeto-nome', projeto.nome || nomePasta(projeto.caminho));
        botao.type = 'button';
        botao.title = projeto.caminho;
        botao.addEventListener('click', async () => {
            estado.aba = 'pendencias';
            await carregar(projeto.caminho);
        });
        const lixeira = el('button', 'sec btn-lixeira');
        lixeira.type = 'button';
        lixeira.title = 'Excluir projeto da lista';
        lixeira.setAttribute('aria-label', 'Excluir projeto da lista');
        lixeira.append(criarIcone(ICONE_LIXEIRA, 14));
        lixeira.addEventListener('click', () => removerProjeto(projeto, lixeira));
        item.append(botao, lixeira);
        listaEl.append(item);
    };
    if (atual && !lista.some((projeto) => projeto.caminho === atual)) {
        adicionarItem({ nome: nomePasta(atual), caminho: atual });
    }
    for (const projeto of lista) {
        adicionarItem(projeto);
    }
    if (!listaEl.children.length) {
        listaEl.append(el('li', 'discreto', 'Nenhum projeto salvo'));
    }
}

function configurarListaProjetos() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const botaoAdicionar = document.querySelector('#btn-adicionar-projeto');
    if (botaoAdicionar) {
        botaoAdicionar.addEventListener('click', () => abrirModalAdicionarProjeto(botaoAdicionar));
    }
    carregarProjetos();
}


/* ---------- Trava manual do contexto (2026-12-18) ---------- */

/* Interruptor simples na barra lateral, junto dos projetos:
   travado, contexto/ e AGENTS.md ficam somente leitura para todo
   mundo (Dawison, agente e o próprio Gerenciador). Destrava para
   o checkpoint ("atualiza o contexto") e trava de volta depois.
   Alteração externa vira notificação do Windows + selo na barra
   de tarefas (processo principal); ação na tela continua toast. */
function atualizarBotaoTrava() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const botao = document.querySelector('#btn-trava-contexto');
    const rotulo = document.querySelector('#trava-estado');
    if (!botao) {
        return;
    }
    const temProjeto = Boolean(estado.dados && estado.dados.raiz);
    const travado = Boolean(estado.trava && estado.trava.travado);
    botao.disabled = !temProjeto;
    botao.classList.toggle('travado', travado);
    botao.textContent = travado ? '🔒 Contexto travado — destravar' : 'Travar contexto';
    botao.setAttribute('aria-pressed', travado ? 'true' : 'false');
    if (rotulo) {
        const semNegacao = travado && estado.trava && Array.isArray(estado.trava.semNegacao)
            ? estado.trava.semNegacao.length
            : 0;
        rotulo.textContent = !temProjeto
            ? ''
            : travado
                ? 'Somente leitura: ninguém grava no contexto. Destrave para o checkpoint.'
                    + (semNegacao > 0
                        ? ' Trava degradada em ' + semNegacao + ' item(ns) sem a camada'
                            + ' de negação (dono é Administradores): valem somente'
                            + ' leitura, segurador e vigia.'
                        : '')
                : 'Escrita liberada no contexto.';
    }
}

async function alternarTravaContexto(botao) {
    const pasta = pastaAtual();
    if (!pasta || !window.painel || typeof window.painel.travaDefinir !== 'function') {
        return;
    }
    const travado = Boolean(estado.trava && estado.trava.travado);
    if (!travado) {
        const confirmou = await confirmarModal(
            'Travar o contexto de "' + nomePasta(pasta) + '"? '
            + 'Todos os arquivos de contexto/ e o AGENTS.md ficam somente leitura: '
            + 'você não edita na mão, o agente não edita e o Gerenciador também não grava. '
            + 'Destrave quando for fazer checkpoint. '
            + 'Avisos: quem entra como administrador pode forçar a trava; '
            + 'git pull/checkout com a trava ligada pode falhar — destravar antes.',
            botao,
        );
        if (!confirmou) {
            return;
        }
    }
    try {
        const resposta = await window.painel.travaDefinir({
            pasta,
            travar: !travado,
            nome: nomePasta(pasta),
        });
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao mudar a trava.');
        }
        estado.trava = {
            travado: resposta.dados.travado,
            semNegacao: Array.isArray(resposta.dados.semNegacao)
                ? resposta.dados.semNegacao
                : [],
        };
        atualizarBotaoTrava();
        const semNegacao = estado.trava.semNegacao.length;
        mostrarToast(
            resposta.dados.travado
                ? 'Contexto travado: somente leitura para todo mundo.'
                    + (semNegacao > 0
                        ? ' Degradado em ' + semNegacao + ' item(ns) sem a camada de'
                            + ' negação (dono é Administradores).'
                        : '')
                : 'Contexto destravado: escrita liberada.',
            'ok',
        );
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
}

function configurarTravaContexto() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const botao = document.querySelector('#btn-trava-contexto');
    if (botao) {
        botao.addEventListener('click', () => alternarTravaContexto(botao));
    }
    atualizarBotaoTrava();
}

async function removerProjeto(projeto, ancora) {
    if (!(await confirmarModal('Remover o projeto "' + (projeto.nome || projeto.caminho) + '" da lista? Os arquivos não são apagados.', ancora))) {
        return;
    }
    try {
        const resposta = await window.painel.removerProjeto(projeto.caminho);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao remover o projeto.');
        }
        estado.projetos = resposta.dados;
        estado.aviso = 'Projeto removido da lista.';
        estado.avisoTipo = 'ok';
        desenharListaProjetos();
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
}

/* ---------- Aba Instalar ---------- */

/** Instalar numa janela pequena e discreta no centro (1.6.1), com os
 * botões dentro da janela — não na barra de ações do topo. */
function desenharInstalar() {
    const partes = [];
    const caixa = el('div', 'janela-simples');
    caixa.append(el('h2', null, 'Instalar em uma pasta'));
    caixa.append(el('p', 'discreto',
        'Escolha a pasta destino (a raiz do projeto). O contexto limpo vai para '
        + '<destino>/contexto/ e o guia para <destino>/Instalacaoambiente.md. '
        + 'O padrão base da biblioteca é copiado para <destino>/contexto/padroes-projeto.md. '
        + 'Nada é sobrescrito: se já existir, a instalação é recusada.'));
    const acoes = el('div', 'janela-acoes');
    acoes.append(botaoAcao('Instalar contexto limpo (v-o)', () => abrirModalInstalar('contexto')));
    acoes.append(botaoAcao('Instalar guia de projeto vazio', () => abrirModalInstalar('guia')));
    caixa.append(acoes);
    partes.push(caixa);
    return partes;
}

/** Instalar em modal, pela barra de ações no topo (1.6.0). */
function abrirModalInstalar(tipo) {
    const form = document.createElement('form');
    form.id = 'form-instalar';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-destino-instalar', 'Pasta destino', estado.destinoInstalar));
    const botaoProcurar = el('button', 'sec', 'Procurar…');
    botaoProcurar.type = 'button';
    botaoProcurar.addEventListener('click', async () => {
        try {
            const escolhida = await window.painel.escolherPasta(form.querySelector('#campo-destino-instalar').value.trim());
            if (!escolhida) return;
            estado.destinoInstalar = escolhida;
            form.querySelector('#campo-destino-instalar').value = escolhida;
        } catch (erro) {
            estado.aviso = erro.message;
            estado.avisoTipo = 'erro';
            desenhar();
        }
    });
    const rotulo = tipo === 'contexto' ? 'Instalar contexto limpo (v-o)' : 'Instalar guia de projeto vazio';
    const botaoInstalar = el('button', null, rotulo);
    botaoInstalar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoProcurar, botaoInstalar, botaoCancelar);
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        instalar(tipo, form.querySelector('#campo-destino-instalar').value.trim());
    });
    abrirModal(rotulo, form);
}

async function instalar(tipo, destinoInformado) {
    const destino = (destinoInformado !== undefined
        ? destinoInformado
        : ($('#campo-destino-instalar') ? $('#campo-destino-instalar').value : estado.destinoInstalar)).trim();
    if (!destino) {
        mostrarToast('Escolha a pasta destino antes de instalar.', 'erro');
        fecharModal(true);
        desenhar();
        return;
    }
    estado.destinoInstalar = destino;
    try {
        const resposta = tipo === 'contexto'
            ? await window.painel.instalarContexto(destino)
            : await window.painel.instalarGuia(destino);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha na instalação.');
        }
        const dados = resposta.dados || {};
        const onde = dados.contexto || dados.caminho || dados || destino;
        let texto = (tipo === 'contexto' ? 'Contexto limpo (v-o) instalado em: ' : 'Guia instalado em: ') + onde;
        if (tipo === 'contexto' && dados.padrao) {
            texto += ' Padrão em uso: ' + dados.padrao + '.';
        } else if (tipo === 'contexto') {
            texto += ' O padroes-projeto.md que já existia foi preservado.';
        }
        mostrarToast(texto, 'ok');
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
    fecharModal(true);
    desenhar();
}

/* ---------- Atualização automática ---------- */

function configurarAuto(ligado) {
    estado.autoAtualizarPagina = Boolean(ligado);
    clearInterval(estado.timer);
    estado.timer = ligado ? setInterval(() => carregar(), 10000) : null;
}

async function mostrarVersao() {
    const alvo = $('#versao');
    const mini = $('#versao-mini');
    try {
        const versao = await window.painel.versao();
        alvo.textContent = 'Gerenciador de Contexto · v' + versao;
        alvo.title = 'Gerenciador de Contexto v' + versao;
        if (mini) {
            mini.textContent = 'v' + versao;
        }
    } catch (erro) {
        alvo.textContent = 'versão indisponível';
        alvo.title = erro.message;
    }
}

/* ---------- Sobre (barra superior) ---------- */

async function carregarSobre() {
    try {
        const resposta = await window.painel.sobre();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao carregar os dados de Sobre.');
        }
        estado.sobre = resposta.dados;
    } catch (erro) {
        estado.sobre = { erro: erro.message };
    }
    if (estado.aba === 'sobre') {
        desenhar();
    }
}

function textoEstadoAtualizacao() {
    const a = estado.atualizacao;
    switch (a.fase) {
        case 'verificando': return 'Verificando atualizações no GitHub…';
        case 'disponivel': return 'Atualização ' + (a.versao || '') + ' encontrada. Baixando…';
        case 'baixando': return 'Baixando atualização ' + (a.versao || '') + '… ' + (a.progresso || 0) + '%';
        case 'pronta': return 'Atualização ' + (a.versao || '') + ' baixada e pronta para instalar.';
        case 'sem-atualizacao': return 'Você já está na versão mais recente.';
        case 'erro': return a.erro || 'Falha ao verificar atualizações.';
        default: return 'Nenhuma verificação feita ainda.';
    }
}

function desenharSobre() {
    const partes = [];
    const sobre = estado.sobre;

    const caixaVersao = el('section', 'secao');
    caixaVersao.append(el('h2', null, 'Gerenciador de Contexto v-h'));
    if (!sobre) {
        caixaVersao.append(el('p', 'discreto', 'Carregando…'));
    } else if (sobre.erro) {
        caixaVersao.append(el('div', 'alerta', sobre.erro));
    } else {
        caixaVersao.append(el('p', null, 'Versão atual: ' + sobre.versao));
        if (!sobre.empacotado) {
            caixaVersao.append(el('p', 'discreto',
                'Rodando em desenvolvimento: a verificação de atualizações só funciona no app instalado.'));
        }
    }
    partes.push(caixaVersao);

    /* 1.8.2: a atualização do Gerenciador fica no Sobre mesmo. */
    partes.push(desenharAtualizacaoApp());
    const caixaLog = el('section', 'secao');
    caixaLog.append(el('h2', null, 'Log de alterações'));
    if (sobre && !sobre.erro && sobre.changelog) {
        caixaLog.append(el('pre', 'texto-md', sobre.changelog));
    } else if (!sobre) {
        caixaLog.append(el('p', 'discreto', 'Carregando…'));
    } else {
        caixaLog.append(el('p', 'discreto', 'Log de alterações indisponível.'));
    }
    partes.push(caixaLog);

    return partes;
}

async function verificarAtualizacao() {
    estado.atualizacao = { fase: 'verificando', versao: null, progresso: 0, erro: null };
    desenhar();
    try {
        const resposta = await window.painel.verificarAtualizacao();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao verificar atualizações.');
        }
        const dados = resposta.dados || {};
        if (!dados.disponivel) {
            estado.atualizacao = { fase: 'sem-atualizacao', versao: null, progresso: 0, erro: null };
        }
        // Se há atualização, o progresso e o estado "pronta" chegam pelo
        // evento atualizacao:estado do processo principal.
    } catch (erro) {
        estado.atualizacao = { fase: 'erro', versao: null, progresso: 0, erro: erro.message };
    }
    desenhar();
}

async function instalarAtualizacao() {
    try {
        const resposta = await window.painel.instalarAtualizacao();
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao instalar a atualização.');
        }
    } catch (erro) {
        estado.atualizacao = { fase: 'erro', versao: null, progresso: 0, erro: erro.message };
        desenhar();
    }
}

/* ---------- Adicionar projeto × Configurações (1.8.0) ---------- */

const ROTULO_OPERACAO_GIT = {
    commit: 'Commit',
    push: 'Git push',
    versao: 'Subir o número de versão',
    tag: 'Criar a tag da versão',
    release: 'Publicar a release',
};

/**
 * Adicionar projeto: modal menor, só nome, pasta e tipo. Ao criar, cai
 * direto na tela de configurações, onde fica o resto. Adicionar NUNCA
 * escreve no AGENTS.md do projeto (1.8.1): só cadastra no Gerenciador.
 */
async function abrirModalAdicionarProjeto(ancora) {
    let dados;
    try {
        const resposta = await window.painel.configuracaoProjeto('');
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao ler os tipos de projeto.');
        }
        dados = resposta.dados;
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
        return;
    }
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-novo-projeto-nome', 'Nome do projeto', ''));
    form.append(campoRotulado('campo-novo-projeto-pasta', 'Pasta do projeto', ''));
    const botaoProcurar = el('button', 'sec', 'Procurar…');
    botaoProcurar.type = 'button';
    botaoProcurar.addEventListener('click', async () => {
        const escolhida = await window.painel.escolherPasta(
            form.querySelector('#campo-novo-projeto-pasta').value.trim(),
        );
        if (escolhida) {
            form.querySelector('#campo-novo-projeto-pasta').value = escolhida;
            const campoNome = form.querySelector('#campo-novo-projeto-nome');
            if (!campoNome.value.trim()) {
                campoNome.value = nomePasta(escolhida);
            }
        }
    });
    form.append(botaoProcurar);
    form.append(campoSelectRotulado('campo-novo-projeto-tipo', 'Tipo de projeto',
        dados.tipos.map((tipo) => [tipo.id, tipo.nome]), 'generico'));
    const acoes = el('div', 'modal-acoes');
    const botaoCriar = el('button', null, 'Adicionar projeto');
    botaoCriar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    acoes.append(botaoCriar, botaoCancelar);
    form.append(acoes);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pasta = form.querySelector('#campo-novo-projeto-pasta').value.trim();
        if (!pasta) {
            mostrarToast('Escolha a pasta do projeto.', 'erro');
            return;
        }
        try {
            const resposta = await window.painel.adicionarProjeto({
                nome: form.querySelector('#campo-novo-projeto-nome').value.trim(),
                caminho: pasta,
                tipo: form.querySelector('#campo-novo-projeto-tipo').value,
            });
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar o projeto.');
            }
            if (resposta.dados && resposta.dados.projetos) {
                estado.projetos = resposta.dados.projetos;
            }
            fecharModal(true);
            estado.ultimoProjetoSalvo = null;
            await carregar(pasta);
            desenharListaProjetos();
            mostrarToast('Projeto adicionado. Configure o resto aqui.', 'ok');
            trocarAba('configuracoes');
        } catch (erro) {
            mostrarToast(erro.message, 'erro');
        }
    });
    abrirModal('Adicionar projeto', form, ancora);
}

async function carregarConfiguracoes(forcar) {
    const caminho = estado.dados ? estado.dados.raiz : '';
    /* Não recarregar por cima de edições em andamento na tela: só busca
       de novo ao trocar de projeto ou quando forçado (após salvar/aplicar). */
    if (!forcar && estado.configuracao && estado.configuracaoRaiz === caminho) {
        return;
    }
    try {
        const resposta = await window.painel.configuracaoProjeto(caminho);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao ler a configuração.');
        }
        let agente = null;
        let agenteErro = null;
        if (caminho && typeof window.painel.agenteConfiguracao === 'function') {
            const respostaAgente = await window.painel.agenteConfiguracao(caminho);
            if (respostaAgente && respostaAgente.ok) {
                agente = respostaAgente.dados;
            } else {
                agenteErro = (respostaAgente && respostaAgente.erro) || 'Falha ao ler o AGENTS.md.';
            }
        }
        estado.configuracao = { projeto: resposta.dados, agente, agenteErro };
        estado.configuracaoRaiz = caminho;
        estado.configuracaoErro = null;
    } catch (erro) {
        estado.configuracao = null;
        estado.configuracaoErro = erro.message;
    }
    if (estado.aba === 'configuracoes') {
        desenhar();
    }
}

/** Atualização do Gerenciador: mora no Sobre (1.8.2). */
function desenharAtualizacaoApp() {
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Atualização do Gerenciador'));
    caixa.append(el('p', null, textoEstadoAtualizacao()));
    const acoes = el('div', 'modal-acoes');
    acoes.append(
        botaoAcao('Verificar atualizações', verificarAtualizacao,
            estado.atualizacao.fase === 'verificando' || estado.atualizacao.fase === 'baixando'),
        botaoAcao('Instalar atualização e reiniciar', instalarAtualizacao,
            estado.atualizacao.fase !== 'pronta'),
    );
    caixa.append(acoes);
    if (estado.atualizacao.fase === 'pronta') {
        caixa.append(el('p', 'discreto', 'Use "Instalar atualização e reiniciar" acima. O app fecha e instala a versão nova.'));
    }
    return caixa;
}

/**
 * Nas Configurações vai só a caixinha de atualizar a página
 * automaticamente a cada 10 s (1.8.2); o botão Atualizar continua lá
 * em cima e a atualização do Gerenciador fica no Sobre.
 */
function desenharAtualizarPagina() {
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Página'));
    const rotulo = el('label', 'campo-checkbox');
    const caixinha = document.createElement('input');
    caixinha.type = 'checkbox';
    caixinha.id = 'campo-auto-atualizar-pagina';
    caixinha.checked = estado.autoAtualizarPagina;
    caixinha.addEventListener('change', () => configurarAuto(caixinha.checked));
    rotulo.append(caixinha, document.createTextNode(' Atualizar automaticamente a cada 10s'));
    caixa.append(rotulo);
    return caixa;
}

/**
 * Tela de configurações, independente (não é modal): projeto em cima;
 * agente e AGENTS.md juntos na parte de baixo (1.8.1), separados do
 * bloco do projeto. A configuração padrão do agente é a de hoje —
 * abrir a tela não altera nada; só muda o que for editado e aplicado.
 */
function desenharConfiguracoes() {
    const partes = [];
    if (estado.configuracaoErro) {
        partes.push(el('div', 'alerta', estado.configuracaoErro));
    }
    if (!estado.dados) {
        const caixa = el('div', 'janela-simples');
        caixa.append(el('h2', null, 'Configurações'));
        caixa.append(el('p', 'discreto',
            'Abra um projeto na lista ao lado para configurar o projeto e o agente.'));
        partes.push(caixa, desenharAtualizarPagina());
        return partes;
    }
    if (!estado.configuracao) {
        partes.push(el('p', 'discreto', 'Carregando configurações…'));
        return partes;
    }
    partes.push(desenharConfiguracaoProjeto());
    partes.push(desenharAtualizarPagina());
    partes.push(desenharConfiguracaoAgente());
    return partes;
}

function desenharConfiguracaoProjeto() {
    const dados = estado.configuracao.projeto;
    const configuracao = dados.configuracao || {
        tipo: 'generico', estagio: 'pre-alfa', granularidade: {}, comandosSalvos: [],
    };
    const caminho = estado.dados.raiz;
    const secao = el('section', 'secao');
    secao.append(el('h2', null, 'Projeto'));
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    // Botão de aplicar formulário no início do formulário (1.9.0).
    const acoes = el('div', 'modal-acoes');
    const botaoSalvar = el('button', null, 'Salvar configuração do projeto');
    botaoSalvar.type = 'submit';
    acoes.append(botaoSalvar);
    form.append(acoes);
    form.append(campoRotulado('campo-config-nome', 'Nome do projeto', nomePasta(caminho)));
    form.append(campoRotulado('campo-config-pasta', 'Pasta do projeto', caminho));
    form.querySelector('#campo-config-pasta').readOnly = true;
    form.append(campoSelectRotulado('campo-config-tipo', 'Tipo de projeto',
        dados.tipos.map((tipo) => [tipo.id, tipo.nome]), configuracao.tipo));
    const descricaoTipo = el('p', 'discreto');
    const atualizarDescricaoTipo = () => {
        const tipo = dados.tipos.find(
            (item) => item.id === form.querySelector('#campo-config-tipo').value,
        );
        descricaoTipo.textContent = tipo
            ? tipo.descricao + ' Publicar: '
                + (tipo.publicar === 'tag-release' ? 'tag + release com instalador.' : 'só tag.')
            : '';
    };
    form.append(descricaoTipo);
    form.append(campoSelectRotulado('campo-config-estagio', 'Estágio do produto',
        dados.estagios.map((estagio) => [estagio.id, estagio.nome]), configuracao.estagio));
    form.append(el('p', 'discreto',
        'Pré-alfa é interno e não público. O modo do agente (Automático ou '
        + 'Manual) fica na configuração do agente, embaixo.'));
    form.querySelector('#campo-config-tipo').addEventListener('change', atualizarDescricaoTipo);
    atualizarDescricaoTipo();
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pedido = {
            nome: form.querySelector('#campo-config-nome').value.trim(),
            caminho,
            tipo: form.querySelector('#campo-config-tipo').value,
            estagio: form.querySelector('#campo-config-estagio').value,
        };
        // Modal de aviso antes de aplicar (1.8.2): a lista completa do
        // que será criado, apagado e editado no contexto inteiro.
        let previa;
        try {
            const resposta = await window.painel.configuracaoPrevia(pedido);
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao montar a prévia.');
            }
            previa = resposta.dados;
        } catch (erro) {
            mostrarToast(erro.message, 'erro');
            return;
        }
        const caixa = el('div');
        if (previa.plano.bloqueado) {
            caixa.append(el('p', null, previa.plano.motivoBloqueio));
        } else {
            caixa.append(el('p', null,
                'Salvar a configuração adapta o contexto inteiro a ela:'));
            const lista = el('ul', 'agente-resumo');
            const itens = previa.plano.mudancas.length
                ? previa.plano.mudancas
                : ['Nenhum arquivo do contexto muda; só a configuração do Gerenciador.'];
            for (const item of itens) {
                lista.append(el('li', null, item));
            }
            caixa.append(lista);
        }
        const botoes = el('div', 'modal-acoes');
        if (!previa.plano.bloqueado) {
            const botaoConfirmar = el('button', null, 'Salvar configuração');
            botaoConfirmar.type = 'button';
            botaoConfirmar.addEventListener('click', async () => {
                try {
                    const resposta = await window.painel.salvarConfiguracaoProjeto(pedido);
                    if (!resposta || !resposta.ok) {
                        throw new Error((resposta && resposta.erro) || 'Falha ao salvar a configuração.');
                    }
                    if (resposta.dados && resposta.dados.projetos) {
                        estado.projetos = resposta.dados.projetos;
                        desenharListaProjetos();
                    }
                    fecharModal(true);
                    const agents = resposta.dados && resposta.dados.agents;
                    if (agents && agents.aplicada === false) {
                        mostrarToast('Configuração salva. As Permissões e o checkpoint conforme '
                            + 'o modo só entram no AGENTS.md depois que o contexto for instalado.', 'ok');
                    } else {
                        mostrarToast('Configuração salva e contexto adaptado a ela.', 'ok');
                    }
                    estado.git = null;
                    await carregarConfiguracoes(true);
                } catch (erro) {
                    mostrarToast(erro.message, 'erro');
                }
            });
            botoes.append(botaoConfirmar);
        }
        const botaoCancelar = el('button', 'sec', previa.plano.bloqueado ? 'Fechar' : 'Cancelar');
        botaoCancelar.type = 'button';
        botaoCancelar.addEventListener('click', () => fecharModal());
        botoes.append(botaoCancelar);
        caixa.append(botoes);
        abrirModal('Aviso: salvar configuração do projeto', caixa);
    });
    secao.append(form);
    return secao;
}

/**
 * Área de configurações do agente (1.8.3): só três seções — Modo do
 * agente, Perfil e Comandos. Permissões e Funcionamento do contexto
 * não aparecem: Permissões só muda pelo modo, Funcionamento o
 * Gerenciador não altera. Perfil e Comandos são editáveis
 * manualmente. Nada é escrito sem "Aplicar mudanças" e o modal de
 * aviso com a prévia do que vai mudar.
 */
function desenharConfiguracaoAgente() {
    const secao = el('section', 'secao');
    secao.append(el('h2', null, 'Agente'));
    // Botão de aplicar formulário no início do formulário (1.9.0).
    const acoes = el('div', 'modal-acoes');
    const botaoAplicar = el('button', null, 'Aplicar mudanças');
    botaoAplicar.type = 'button';
    botaoAplicar.addEventListener('click', () => aplicarMudancasAgente(botaoAplicar));
    acoes.append(botaoAplicar);
    secao.append(acoes);
    const agente = estado.configuracao.agente;
    const dadosProjeto = estado.configuracao.projeto || {};
    const configuracao = dadosProjeto.configuracao || {};

    /* 1. Modo do agente: primeira opção. Só Automático e Manual
       (1.8.3); Automático é o padrão, sem fila do git. */
    secao.append(el('h3', null, 'Modo do agente'));
    const modos = (dadosProjeto.modosAgente && dadosProjeto.modosAgente.length)
        ? dadosProjeto.modosAgente.map((modo) => [modo.id, modo.nome])
        : [['automatico', 'Automático'], ['manual', 'Manual']];
    secao.append(campoSelectRotulado('campo-agente-modo', 'Modo do agente',
        modos, configuracao.modoAgente || 'automatico'));
    secao.append(el('p', 'discreto',
        'Automático: o agente commita e dá push direto, e não existe fila do git. '
        + 'Manual: ele prepara as tarefas na fila e você executa pelo Gerenciador.'));

    if (estado.configuracao.agenteErro) {
        secao.append(el('div', 'alerta', estado.configuracao.agenteErro));
    }
    if (!agente || !agente.existe) {
        secao.append(el('p', 'discreto',
            'Este projeto ainda não tem AGENTS.md. Instale o contexto para '
            + 'configurar Perfil e Comandos; o modo acima já pode ser aplicado.'));
        return secao;
    }
    secao.append(el('p', 'discreto',
        'A configuração padrão é a de hoje: abrir esta tela não altera nada. '
        + 'Edite o que quiser e clique em Aplicar mudanças — antes de gravar, '
        + 'um aviso mostra exatamente o que vai mudar no contexto.'));

    const campoSecao = (parte, rotulo) => {
        const campo = campoTextareaRotulado(
            'campo-agente-secao-' + parte.titulo,
            rotulo,
            parte.texto.replace(/\n$/, ''),
            Math.min(18, Math.max(4, parte.texto.split('\n').length)),
        );
        campo.querySelector('textarea').dataset.secaoTitulo = parte.titulo;
        return campo;
    };

    /* 2. Perfil: editável manualmente. */
    secao.append(el('h3', null, 'Perfil'));
    const perfil = agente.secoes.find((parte) => parte.titulo === 'Perfil');
    if (perfil) {
        secao.append(campoSecao(perfil, 'Perfil'));
    }

    /* 3. Comandos: um espaço só — nomes, comando novo, nova sessão e
       o texto dos comandos (a execução de cada um mora aqui dentro). */
    secao.append(el('h3', null, 'Comandos'));
    for (const comando of agente.comandos) {
        const linha = el('div', 'agente-comando');
        linha.append(el('span', 'discreto', comando.descricao));
        const campo = document.createElement('input');
        campo.type = 'text';
        campo.value = comando.nome;
        campo.dataset.comandoOriginal = comando.nome;
        campo.setAttribute('aria-label', 'Nome do comando ' + comando.nome);
        linha.append(campo);
        secao.append(linha);
    }
    const novoComando = el('div', 'formulario');
    novoComando.append(campoRotulado('campo-agente-novo-comando', 'Comando novo: nome', ''));
    novoComando.append(campoRotulado('campo-agente-novo-comando-descricao',
        'O que ele faz (como o agente executa)', ''));
    secao.append(novoComando);

    if (agente.novaSessao) {
        secao.append(campoTextareaRotulado('campo-agente-nova-sessao',
            'Comportamento de nova sessão', agente.novaSessao, 6));
    }

    for (const parte of agente.secoes) {
        if (parte.area !== 'Comandos' || parte.cabecalho || !parte.editavel) {
            continue;
        }
        secao.append(campoSecao(parte,
            parte.titulo === 'Protocolos' ? 'Execução dos comandos' : 'Texto dos comandos'));
    }

    return secao;
}

/** Coleta só o que o usuário realmente editou na área do agente. */
function coletarAlteracoesAgente() {
    const agente = estado.configuracao && estado.configuracao.agente;
    const alteracoes = { secoes: {}, renomearComandos: [], novosComandos: [] };
    const configuracao = (estado.configuracao && estado.configuracao.projeto
        && estado.configuracao.projeto.configuracao) || {};
    const campoModo = document.querySelector('#campo-agente-modo');
    if (campoModo && campoModo.value !== (configuracao.modoAgente || 'automatico')) {
        alteracoes.modoAgente = campoModo.value;
    }
    if (!agente || !agente.existe) {
        return alteracoes;
    }
    for (const campo of document.querySelectorAll('[data-comando-original]')) {
        const novo = campo.value.trim();
        if (novo && novo.toLowerCase() !== campo.dataset.comandoOriginal.toLowerCase()) {
            alteracoes.renomearComandos.push({ de: campo.dataset.comandoOriginal, para: novo });
        }
    }
    const nomeNovo = document.querySelector('#campo-agente-novo-comando');
    const descricaoNovo = document.querySelector('#campo-agente-novo-comando-descricao');
    if (nomeNovo && nomeNovo.value.trim()) {
        alteracoes.novosComandos.push({
            nome: nomeNovo.value.trim(),
            descricao: descricaoNovo ? descricaoNovo.value.trim() : '',
        });
    }
    const novaSessao = document.querySelector('#campo-agente-nova-sessao');
    if (novaSessao && agente.novaSessao
        && novaSessao.value.trim() !== agente.novaSessao.trim()) {
        alteracoes.novaSessao = novaSessao.value.trim();
    }
    for (const campo of document.querySelectorAll('[data-secao-titulo]')) {
        const original = agente.secoes.find((parte) => parte.titulo === campo.dataset.secaoTitulo);
        if (original && campo.value.replace(/\n+$/, '') !== original.texto.replace(/\n+$/, '')) {
            // Preserva as quebras finais da seção: editar o texto não pode
            // comer a linha em branco que separa uma seção da outra.
            const quebras = (original.texto.match(/\n+$/) || ['\n'])[0];
            alteracoes.secoes[campo.dataset.secaoTitulo] = campo.value.replace(/\n+$/, '') + quebras;
        }
    }
    return alteracoes;
}

function temAlteracoesAgente(alteracoes) {
    return Boolean(alteracoes.modoAgente)
        || Object.keys(alteracoes.secoes).length > 0
        || alteracoes.renomearComandos.length > 0
        || alteracoes.novosComandos.length > 0
        || typeof alteracoes.novaSessao === 'string';
}

/** Aplicar mudanças: prévia no modal de aviso antes de gravar qualquer coisa. */
async function aplicarMudancasAgente(ancora) {
    const alteracoes = coletarAlteracoesAgente();
    if (!temAlteracoesAgente(alteracoes)) {
        mostrarToast('Nenhuma mudança para aplicar. A configuração continua a de hoje.', 'ok');
        return;
    }
    let previa;
    try {
        const resposta = await window.painel.agentePrevia({
            pasta: estado.dados.raiz, alteracoes,
        });
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao montar a prévia.');
        }
        previa = resposta.dados;
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
        return;
    }
    if (!previa.mudou) {
        mostrarToast('Nenhuma mudança para aplicar. A configuração continua a de hoje.', 'ok');
        return;
    }
    const caixa = el('div');
    if (previa.plano && previa.plano.bloqueado) {
        caixa.append(el('p', null, previa.plano.motivoBloqueio));
    } else {
        caixa.append(el('p', null,
            'Estas mudanças vão ser gravadas no contexto do projeto. '
            + 'O agente passa a seguir o texto novo na próxima sessão.'));
    }
    const lista = el('ul', 'agente-resumo');
    for (const item of previa.resumo) {
        lista.append(el('li', null, item));
    }
    caixa.append(lista);
    const diff = el('pre', 'agente-diff');
    for (const linha of previa.diff) {
        const prefixo = linha.tipo === 'remove' ? '- '
            : linha.tipo === 'adiciona' ? '+ ' : '  ';
        const span = el('span', 'diff-' + linha.tipo, prefixo + linha.texto + '\n');
        diff.append(span);
    }
    caixa.append(diff);
    const botoes = el('div', 'modal-acoes');
    const botaoConfirmar = el('button', null, 'Aplicar mudanças');
    botaoConfirmar.type = 'button';
    botaoConfirmar.addEventListener('click', async () => {
        try {
            const resposta = await window.painel.agenteAplicar({
                pasta: estado.dados.raiz, alteracoes,
            });
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao aplicar as mudanças.');
            }
            fecharModal(true);
            mostrarToast('Mudanças aplicadas e contexto adaptado.', 'ok');
            await carregarConfiguracoes(true);
        } catch (erro) {
            mostrarToast(erro.message, 'erro');
        }
    });
    const botaoCancelar = el('button', 'sec',
        previa.plano && previa.plano.bloqueado ? 'Fechar' : 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    if (!previa.plano || !previa.plano.bloqueado) {
        botoes.append(botaoConfirmar);
    }
    botoes.append(botaoCancelar);
    caixa.append(botoes);
    /* Modal de aviso centralizado, não ancorado: é grande (resumo + diff)
       e não pode fechar ao rolar a tela de configurações. */
    abrirModal('Aviso: aplicar mudanças no agente', caixa);
}

/* ---------- Área do git (1.7.0) ---------- */

async function carregarGit() {
    if (!estado.dados || typeof window === 'undefined' || !window.painel
        || typeof window.painel.gitEstado !== 'function') {
        return;
    }
    try {
        const resposta = await window.painel.gitEstado(estado.dados.raiz);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao ler o git.');
        }
        estado.git = resposta.dados;
        estado.gitErro = null;
    } catch (erro) {
        estado.gitErro = erro.message;
    }
    atualizarSelosAbas();
    if (estado.aba === 'git') {
        desenhar();
    }
}

const ROTULO_TIPO_TAREFA = {
    commit: 'Commit',
    'commit+push': 'Commit + push',
    versao: 'Sugestão de versão',
    tag: 'Tag',
    release: 'Release',
};

/** Tela meio a meio: esquerda tarefas + versionamento; direita terminal + comandos. */
function desenharGit() {
    const partes = [];
    if (estado.gitErro) {
        partes.push(el('div', 'alerta', estado.gitErro));
    }
    if (!estado.git) {
        partes.push(el('p', 'vazio', 'Carregando a área do git…'));
        return partes;
    }
    const grade = el('div', 'git-grade');
    const esquerda = el('div', 'git-coluna');
    esquerda.append(desenharFilaGit(), desenharPainelVersao());
    const direita = el('div', 'git-coluna');
    direita.append(desenharTerminalGit(), desenharComandosGit());
    grade.append(esquerda, direita);
    partes.push(grade);
    return partes;
}

function desenharFilaGit() {
    const secao = el('section', 'secao');
    const cab = el('div', 'secao-cab');
    cab.append(el('h2', null, 'Tarefas do git'));
    const botaoAtualizar = el('button', 'sec', 'Atualizar');
    botaoAtualizar.type = 'button';
    botaoAtualizar.addEventListener('click', carregarGit);
    cab.append(botaoAtualizar);
    secao.append(cab);
    const fila = estado.git.fila || [];
    if (!estado.git.filaExiste) {
        secao.append(el('p', 'discreto',
            'Este projeto ainda não tem contexto/fila-git.md. Ele nasce no próximo '
            + 'checkpoint do agente ou ao instalar um contexto novo.'));
    }
    if (!fila.length) {
        secao.append(el('p', 'discreto',
            'Nenhuma tarefa esperando. O agente prepara as tarefas no checkpoint '
            + '"atualize o contexto".'));
        return secao;
    }
    const lista = el('div', 'lista');
    for (const tarefa of fila) {
        lista.append(desenharTarefaGit(tarefa));
    }
    secao.append(lista);
    return secao;
}

function desenharTarefaGit(tarefa) {
    const card = el('article', 'pend tarefa-git'
        + (estado.tarefaSelecionada === tarefa.id ? ' selecionada' : ''));
    const cab = el('div', 'pend-cab');
    cab.append(el('span', 'pend-id', tarefa.id));
    cab.append(el('span', 'selo ' + tarefa.status,
        tarefa.status === 'falhou' ? 'falhou' : 'preparada'));
    cab.append(el('span', 'selo pri', ROTULO_TIPO_TAREFA[tarefa.tipo] || tarefa.tipo));
    const acoes = el('span', 'acoes-linha');
    const botaoExcluir = el('button', 'sec', 'Excluir');
    botaoExcluir.type = 'button';
    botaoExcluir.addEventListener('click', async (evento) => {
        evento.stopPropagation();
        if (!(await confirmarModal('Excluir a tarefa ' + tarefa.id + ' da fila?', botaoExcluir))) {
            return;
        }
        await excluirTarefaGit(tarefa.id);
    });
    acoes.append(botaoExcluir);
    cab.append(acoes);
    card.append(cab);
    if (tarefa.mensagem) {
        card.append(el('p', 'pend-titulo', tarefa.mensagem));
    }
    if (tarefa.tipo === 'versao') {
        card.append(el('p', 'pend-motivo',
            'Versão sugerida: ' + (tarefa.versaoSugerida || '—')
            + (tarefa.motivo ? ' · ' + tarefa.motivo : '')));
    }
    if (tarefa.arquivos && tarefa.arquivos.length) {
        card.append(el('p', 'discreto', 'Arquivos: ' + tarefa.arquivos.join(', ')));
    }
    if (tarefa.erro) {
        card.append(el('p', 'pend-motivo', 'Erro: ' + tarefa.erro));
    }
    card.addEventListener('click', () => selecionarTarefaGit(tarefa));
    return card;
}

/** Clicar na tarefa pré-configura a janela como o agente preparou. */
async function selecionarTarefaGit(tarefa) {
    estado.tarefaSelecionada = tarefa.id;
    if (tarefa.tipo === 'versao') {
        desenhar();
        abrirModalVersaoTarefa(tarefa);
        return;
    }
    const passos = [];
    if (tarefa.tipo === 'commit' || tarefa.tipo === 'commit+push') {
        passos.push(tarefa.arquivos && tarefa.arquivos.length
            ? { argv: ['git', 'add', '--', ...tarefa.arquivos] }
            : { argv: ['git', 'add', '.'] });
        passos.push({ argv: ['git', 'commit', '-m', tarefa.mensagem || ''] });
        if (tarefa.tipo === 'commit+push') {
            passos.push({ argv: ['git', 'push'] });
        }
    } else {
        const versao = (tarefa.versaoSugerida || '').replace(/^v/, '');
        passos.push({ argv: ['git', 'tag', '-a', 'v' + versao, '-m', tarefa.mensagem || ('Versão ' + versao)] });
        passos.push({ argv: ['git', 'push', 'origin', 'v' + versao] });
    }
    estado.comandoMontado = {
        passos,
        texto: passos.map((passo) => passo.argv.join(' ')).join(' && '),
        tarefaId: tarefa.id,
        mensagem: tarefa.mensagem || '',
    };
    desenhar();
    // Diff visível junto da tarefa preparada.
    try {
        const resposta = await window.painel.gitDiff({
            pasta: estado.dados.raiz,
            arquivos: tarefa.arquivos && tarefa.arquivos.length ? tarefa.arquivos : null,
        });
        if (resposta && resposta.ok && resposta.dados.texto.trim()) {
            escreverTerminal('\n--- diff da tarefa ' + tarefa.id + ' ---\n' + resposta.dados.texto);
        }
    } catch {
        // Sem diff, a tarefa continua publicável.
    }
}

async function excluirTarefaGit(id) {
    try {
        const resposta = await window.painel.gitExcluirTarefa({ pasta: estado.dados.raiz, id });
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao excluir a tarefa.');
        }
        if (estado.tarefaSelecionada === id) {
            estado.tarefaSelecionada = null;
            estado.comandoMontado = null;
        }
        mostrarToast('Tarefa ' + id + ' excluída da fila.'
            + (resposta.dados && resposta.dados.aviso ? ' ' + resposta.dados.aviso : ''),
        resposta.dados && resposta.dados.aviso ? 'erro' : 'ok');
        await carregarGit();
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
}

/** Modal da sugestão de versão: aplicar, trocar o número ou cancelar. */
function abrirModalVersaoTarefa(tarefa) {
    const caixa = el('div');
    caixa.append(el('p', null,
        'O agente sugere subir para a versão ' + (tarefa.versaoSugerida || '—') + '.'));
    if (tarefa.motivo) {
        caixa.append(el('p', 'discreto', tarefa.motivo));
    }
    if (tarefa.changelog) {
        caixa.append(el('h3', null, 'Entrada do CHANGELOG preparada'));
        caixa.append(el('pre', 'texto-md', tarefa.changelog));
    }
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-versao-tarefa', 'Versão a aplicar', tarefa.versaoSugerida || ''));
    const acoes = el('div', 'modal-acoes');
    const botaoAplicar = el('button', null, 'Aplicar versão sugerida');
    botaoAplicar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    acoes.append(botaoAplicar, botaoCancelar);
    form.append(acoes);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const versao = form.querySelector('#campo-versao-tarefa').value.trim();
        try {
            const resposta = await window.painel.gitAplicarVersaoTarefa({
                pasta: estado.dados.raiz, id: tarefa.id, versao,
            });
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao aplicar a versão.');
            }
            fecharModal(true);
            estado.tarefaSelecionada = null;
            mostrarToast('Versão ' + versao + ' aplicada nos arquivos. '
                + 'A sequência continua no painel de versionamento.'
                + (resposta.dados && resposta.dados.aviso ? ' ' + resposta.dados.aviso : ''),
            resposta.dados && resposta.dados.aviso ? 'erro' : 'ok');
            await carregarGit();
        } catch (erro) {
            mostrarToast(erro.message, 'erro');
            await carregarGit();
        }
    });
    caixa.append(form);
    abrirModal('Aplicar a versão sugerida?', caixa);
}

function linhaVersao(rotulo, valor) {
    const linha = el('div');
    linha.append(el('b', null, rotulo + ': '));
    linha.append(document.createTextNode(valor));
    return linha;
}

function desenharPainelVersao() {
    const secao = el('section', 'secao');
    secao.append(el('h2', null, 'Versionamento'));
    const dados = estado.git;
    const config = dados.configuracao || {};
    const tipo = dados.preconfiguracao || {};
    const estadoRepo = dados.estado || {};
    const linhas = el('div', 'versao-linhas');
    linhas.append(linhaVersao('Tipo / estágio',
        (tipo.nome || config.tipo || '—') + ' · ' + (config.estagio || '—')));
    if (config.estagio === 'pre-alfa') {
        linhas.append(linhaVersao('Versão', 'pré-alfa: ainda não publicado, sem tag'));
    } else {
        linhas.append(linhaVersao('Versão atual', dados.versao.atual || 'não encontrada nos arquivos'));
    }
    if (!dados.versao.consistente) {
        const divergentes = dados.versao.divergentes
            .map((item) => item.arquivo + ' diz ' + item.versao).join('; ');
        secao.append(el('div', 'alerta',
            'Versão inconsistente entre os arquivos: ' + divergentes + '.'));
    }
    if (!estadoRepo.ehRepositorio) {
        linhas.append(linhaVersao('Git', 'esta pasta ainda não é um repositório git'));
        secao.append(linhas);
        return secao;
    }
    linhas.append(linhaVersao('Branch', estadoRepo.branch || '—'));
    linhas.append(linhaVersao('Última tag', estadoRepo.ultimaTag || 'nenhuma'));
    if (estadoRepo.commitsDesdeTag !== null && estadoRepo.commitsDesdeTag !== undefined) {
        linhas.append(linhaVersao('Commits desde a tag', String(estadoRepo.commitsDesdeTag)));
    }
    linhas.append(linhaVersao('Mudanças não commitadas', String(estadoRepo.naoCommitados)));
    if (estadoRepo.push && estadoRepo.push.temRemoto) {
        linhas.append(linhaVersao('Push',
            estadoRepo.push.aFrente + ' commit(s) local(is) não enviado(s), '
            + estadoRepo.push.atras + ' no remoto sem baixar'));
        if (estadoRepo.push.ultimoEnviado) {
            linhas.append(linhaVersao('Último commit enviado',
                estadoRepo.push.ultimoEnviado.hash + ' · ' + estadoRepo.push.ultimoEnviado.data
                + ' · ' + estadoRepo.push.ultimoEnviado.mensagem));
        }
    } else {
        linhas.append(linhaVersao('Push', 'sem remoto configurado'));
    }
    if (dados.proximaVersao && dados.proximaVersao.versao) {
        linhas.append(linhaVersao('Próxima versão sugerida',
            dados.proximaVersao.versao + (dados.proximaVersao.motivo
                ? ' — ' + dados.proximaVersao.motivo : '')));
    }
    secao.append(linhas);

    // Sequência do passo a passo daquele tipo de projeto.
    const versaoAlvo = (dados.proximaVersao && dados.proximaVersao.versao) || dados.versao.atual || '';
    const sequencia = el('div', 'sequencia-versao');
    const passosSequencia = [
        ['Subir o número', 'versao', () => montarSequenciaVersao(versaoAlvo)],
        ['Commit da versão', 'commit', () => montarPassosTerminal([
            { argv: ['git', 'add', '.'] },
            { argv: ['git', 'commit', '-m', 'chore: versão ' + versaoAlvo] },
        ])],
        ['Tag v' + versaoAlvo, 'tag', () => montarPassosTerminal([
            { argv: ['git', 'tag', '-a', 'v' + versaoAlvo, '-m', 'Versão ' + versaoAlvo] },
        ])],
        ['Push', 'push', () => montarPassosTerminal([{ argv: ['git', 'push'] }])],
        ['Push da tag', 'release', () => montarPassosTerminal([
            { argv: ['git', 'push', 'origin', 'v' + versaoAlvo] },
        ])],
    ];
    for (const [rotulo, operacao, montar] of passosSequencia) {
        const automatico = config.granularidade && config.granularidade[operacao] === 'automatico';
        const botao = el('button', 'sec', rotulo + (automatico ? ' (automático)' : ''));
        botao.type = 'button';
        botao.disabled = !versaoAlvo;
        botao.title = automatico
            ? 'O agente faz esta operação sozinho (modo Automático).'
            : 'Monta o comando no terminal para você revisar e executar.';
        botao.addEventListener('click', montar);
        sequencia.append(botao);
    }
    secao.append(sequencia);
    secao.append(el('p', 'discreto',
        tipo.publicar === 'tag-release'
            ? 'Publicar aqui é tag + push da tag: a release com instalador nasce pelo GitHub Actions.'
            : 'Publicar aqui é só tag + push da tag, sem release com anexo.'));

    // Histórico de versões, abrindo para os commits de cada uma.
    if (estadoRepo.historico && estadoRepo.historico.length) {
        secao.append(el('h3', null, 'Histórico de versões'));
        const lista = el('ul', 'historico-versoes');
        estadoRepo.historico.forEach((item, indice) => {
            const li = el('li');
            const cab = el('div', 'secao-cab');
            cab.append(el('span', null, item.tag + ' · ' + item.data + ' · ' + item.hash));
            const botao = el('button', 'sec',
                estado.versaoExpandida === item.tag ? 'Fechar commits' : 'Ver commits');
            botao.type = 'button';
            botao.addEventListener('click', async () => {
                if (estado.versaoExpandida === item.tag) {
                    estado.versaoExpandida = null;
                    estado.commitsExpandidos = null;
                    desenhar();
                    return;
                }
                const anterior = estadoRepo.historico[indice + 1];
                try {
                    const resposta = await window.painel.gitCommitsVersao({
                        pasta: estado.dados.raiz,
                        tag: item.tag,
                        tagAnterior: anterior ? anterior.tag : null,
                    });
                    estado.versaoExpandida = item.tag;
                    estado.commitsExpandidos = resposta && resposta.ok
                        ? resposta.dados.commits : [];
                } catch {
                    estado.commitsExpandidos = [];
                }
                desenhar();
            });
            cab.append(botao);
            li.append(cab);
            if (estado.versaoExpandida === item.tag && estado.commitsExpandidos) {
                const commits = el('ul', 'commits-versao');
                for (const commit of estado.commitsExpandidos) {
                    const linha = el('li', null,
                        commit.hash + ' · ' + commit.data + ' · ' + commit.mensagem);
                    const botaoDiff = el('button', 'sec', 'Diff');
                    botaoDiff.type = 'button';
                    botaoDiff.addEventListener('click', () => mostrarDiffCommit(commit.hash));
                    linha.append(botaoDiff);
                    commits.append(linha);
                }
                if (!estado.commitsExpandidos.length) {
                    commits.append(el('li', 'discreto', 'Sem commits nesta faixa.'));
                }
                li.append(commits);
            }
            lista.append(li);
        });
        secao.append(lista);
    }
    return secao;
}

async function mostrarDiffCommit(hash) {
    try {
        const resposta = await window.painel.gitDiff({ pasta: estado.dados.raiz, commit: hash });
        const caixa = el('div');
        caixa.append(el('pre', 'texto-md diff-git',
            (resposta && resposta.dados && resposta.dados.texto) || 'Sem diff.'));
        abrirModal('Diff do commit ' + hash, caixa);
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
}

function montarPassosTerminal(passos, tarefaId) {
    estado.comandoMontado = {
        passos,
        texto: passos.map((passo) => (passo.argv ? passo.argv.join(' ') : passo.texto)).join(' && '),
        tarefaId: tarefaId || null,
    };
    desenhar();
}

async function montarSequenciaVersao(versaoAlvo) {
    try {
        const resposta = await window.painel.gitSequenciaVersao({
            pasta: estado.dados.raiz, versao: versaoAlvo,
        });
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao montar a sequência.');
        }
        const passos = resposta.dados.passos.filter((passo) => passo.argv);
        montarPassosTerminal(passos);
        escreverTerminal('\nSequência de versão ' + versaoAlvo + ' montada. '
            + 'Subir o número e a entrada do CHANGELOG vêm da tarefa de versão da fila '
            + '(ou da sugestão do painel); os comandos abaixo são commit, tag e push.\n');
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
}

/* ---------- Terminal fake ---------- */

const CLASSES_ANSI = {
    1: 'ansi-negrito', 31: 'ansi-vermelho', 32: 'ansi-verde', 33: 'ansi-amarelo',
    34: 'ansi-azul', 35: 'ansi-magenta', 36: 'ansi-ciano',
};

/** Converte códigos ANSI em spans, sempre via textContent (nunca innerHTML). */
function nosAnsi(texto) {
    const nos = [];
    const partes = String(texto).split(/(\x1b\[[0-9;]*m)/);
    let classeAtual = '';
    for (const parte of partes) {
        const codigo = parte.match(/^\x1b\[([0-9;]*)m$/);
        if (codigo) {
            const numeros = codigo[1].split(';').map(Number);
            classeAtual = numeros.includes(0) ? ''
                : (numeros.map((numero) => CLASSES_ANSI[numero]).filter(Boolean).join(' ') || classeAtual);
            continue;
        }
        if (parte) {
            nos.push(el('span', classeAtual || null, parte));
        }
    }
    return nos;
}

function escreverTerminal(texto) {
    estado.terminalSaida += texto;
    if (estado.terminalSaida.length > 200000) {
        estado.terminalSaida = estado.terminalSaida.slice(-200000);
    }
    const terminal = document.querySelector('#terminal-git');
    if (terminal) {
        terminal.replaceChildren(...nosAnsi(estado.terminalSaida));
        terminal.scrollTop = terminal.scrollHeight;
    }
}

function desenharTerminalGit() {
    const secao = el('section', 'secao');
    const cab = el('div', 'secao-cab');
    cab.append(el('h2', null, 'Terminal'));
    const botaoExterno = el('button', 'sec', 'Abrir terminal externo');
    botaoExterno.type = 'button';
    botaoExterno.addEventListener('click', async () => {
        const resposta = await window.painel.gitAbrirTerminalExterno(estado.dados.raiz);
        if (!resposta || !resposta.ok) {
            mostrarToast((resposta && resposta.erro) || 'Falha ao abrir o terminal externo.', 'erro');
        }
    });
    const botaoLimpar = el('button', 'sec', 'Limpar');
    botaoLimpar.type = 'button';
    botaoLimpar.addEventListener('click', () => {
        estado.terminalSaida = '';
        desenhar();
    });
    cab.append(botaoExterno, botaoLimpar);
    secao.append(cab);

    const terminal = el('div', 'terminal');
    terminal.id = 'terminal-git';
    terminal.replaceChildren(...nosAnsi(
        estado.terminalSaida
        || 'Terminal do projeto. Monte um comando abaixo ou clique numa tarefa; '
            + 'nada roda sem você clicar em executar/publicar.\n',
    ));
    secao.append(terminal);
    requestAnimationFrame(() => { terminal.scrollTop = terminal.scrollHeight; });

    if (estado.comandoMontado) {
        const montado = el('div', 'terminal-comando-montado',
            '$ ' + estado.comandoMontado.texto);
        secao.append(montado);
        const acoes = el('div', 'terminal-acoes');
        const ehTarefa = Boolean(estado.comandoMontado.tarefaId);
        const botaoExecutar = el('button', null, ehTarefa ? 'Publicar' : 'Executar');
        botaoExecutar.type = 'button';
        botaoExecutar.addEventListener('click', executarComandoMontado);
        const botaoSalvarComando = el('button', 'sec', 'Salvar comando');
        botaoSalvarComando.type = 'button';
        botaoSalvarComando.addEventListener('click', () => abrirModalSalvarComando(botaoSalvarComando));
        const botaoDescartar = el('button', 'sec', 'Descartar');
        botaoDescartar.type = 'button';
        botaoDescartar.addEventListener('click', () => {
            estado.comandoMontado = null;
            desenhar();
        });
        acoes.append(botaoExecutar, botaoSalvarComando, botaoDescartar);
        secao.append(acoes);
    }

    const entrada = el('form', 'terminal-entrada');
    entrada.autocomplete = 'off';
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.id = 'campo-comando-livre';
    campo.placeholder = 'Digite um comando (ex.: git status) e Enter';
    campo.spellcheck = false;
    campo.addEventListener('keydown', (evento) => {
        if (evento.key === 'ArrowUp' && estado.historicoComandos.length) {
            evento.preventDefault();
            estado.historicoIndice = estado.historicoIndice === null
                ? estado.historicoComandos.length - 1
                : Math.max(0, estado.historicoIndice - 1);
            campo.value = estado.historicoComandos[estado.historicoIndice];
        } else if (evento.key === 'ArrowDown' && estado.historicoIndice !== null) {
            evento.preventDefault();
            estado.historicoIndice += 1;
            if (estado.historicoIndice >= estado.historicoComandos.length) {
                estado.historicoIndice = null;
                campo.value = '';
            } else {
                campo.value = estado.historicoComandos[estado.historicoIndice];
            }
        }
    });
    const botaoRodar = el('button', null, 'Rodar');
    botaoRodar.type = 'submit';
    entrada.append(campo, botaoRodar);
    entrada.addEventListener('submit', async (e) => {
        e.preventDefault();
        const texto = campo.value.trim();
        if (!texto) {
            return;
        }
        estado.historicoComandos.push(texto);
        estado.historicoIndice = null;
        campo.value = '';
        await executarTextoTerminal(texto);
    });
    secao.append(entrada);
    return secao;
}

async function confirmarSeDestrutivo(texto) {
    const destrutivo = /push\s+.*(--force|-f(\s|$))|reset\s+--hard|clean\s+-[a-z]*f|branch\s+-D|tag\s+-d/
        .test(texto);
    if (!destrutivo) {
        return true;
    }
    return confirmarModal(
        'Este comando é destrutivo e pode apagar trabalho ou reescrever o histórico:\n\n'
        + texto + '\n\nExecutar mesmo assim?',
    );
}

async function executarTextoTerminal(texto) {
    if (!(await confirmarSeDestrutivo(texto))) {
        return;
    }
    escreverTerminal('$ ' + texto + '\n');
    try {
        const resposta = await window.painel.gitExecutar({
            pasta: estado.dados.raiz, texto, confirmacaoHumana: true,
        });
        if (resposta && !resposta.ok && resposta.erro) {
            escreverTerminal(resposta.erro + '\n');
        }
    } catch (erro) {
        escreverTerminal(erro.message + '\n');
    }
    await carregarGit();
}

async function executarComandoMontado() {
    const montado = estado.comandoMontado;
    if (!montado) {
        return;
    }
    if (!(await confirmarSeDestrutivo(montado.texto))) {
        return;
    }
    try {
        let resposta;
        if (montado.tarefaId) {
            escreverTerminal('$ ' + montado.texto + '\n');
            resposta = await window.painel.gitPublicarTarefa({
                pasta: estado.dados.raiz,
                id: montado.tarefaId,
                mensagem: montado.mensagem || undefined,
            });
        } else {
            resposta = await window.painel.gitExecutar({
                pasta: estado.dados.raiz,
                passos: montado.passos,
                confirmacaoHumana: true,
            });
        }
        if (resposta && resposta.ok) {
            mostrarToast((montado.tarefaId
                ? 'Tarefa ' + montado.tarefaId + ' publicada e apagada da fila.'
                : 'Comando executado.')
                + (resposta.dados && resposta.dados.aviso ? ' ' + resposta.dados.aviso : ''),
            resposta.dados && resposta.dados.aviso ? 'erro' : 'ok');
            estado.comandoMontado = null;
            estado.tarefaSelecionada = null;
        } else {
            mostrarToast((resposta && resposta.erro) || 'O comando falhou.', 'erro');
            if (montado.tarefaId) {
                escreverTerminal('A tarefa ficou na fila marcada como falhou.\n');
            }
        }
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
    await carregarGit();
}

function abrirModalSalvarComando(ancora) {
    if (!estado.comandoMontado) {
        return;
    }
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(el('p', 'discreto', estado.comandoMontado.texto));
    form.append(campoRotulado('campo-nome-comando', 'Nome do comando salvo', ''));
    const acoes = el('div', 'modal-acoes');
    const botaoSalvar = el('button', null, 'Salvar comando');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    acoes.append(botaoSalvar, botaoCancelar);
    form.append(acoes);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nome = form.querySelector('#campo-nome-comando').value.trim();
        if (!nome) {
            mostrarToast('Informe um nome para o comando.', 'erro');
            return;
        }
        try {
            const resposta = await window.painel.gitSalvarComando({
                pasta: estado.dados.raiz, nome, comando: estado.comandoMontado.texto,
            });
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao salvar o comando.');
            }
            fecharModal(true);
            mostrarToast('Comando "' + nome + '" salvo.', 'ok');
            await carregarGit();
        } catch (erro) {
            mostrarToast(erro.message, 'erro');
        }
    });
    abrirModal('Salvar comando', form, ancora);
}

/* ---------- Árvore de comandos + comandos salvos ---------- */

function desenharComandosGit() {
    const secao = el('section', 'secao');
    secao.append(el('h2', null, 'Comandos'));
    const salvos = (estado.git.configuracao && estado.git.configuracao.comandosSalvos) || [];
    if (salvos.length) {
        secao.append(el('h3', null, 'Comandos salvos'));
        const linha = el('div', 'comandos-salvos');
        for (const salvo of salvos) {
            const grupo = el('span', 'salvo');
            const botao = el('button', 'sec', salvo.nome);
            botao.type = 'button';
            botao.title = salvo.comando;
            botao.addEventListener('click', () => montarPassosTerminal([{ texto: salvo.comando }]));
            const botaoExcluir = el('button', 'sec', '✕');
            botaoExcluir.type = 'button';
            botaoExcluir.title = 'Excluir comando salvo';
            botaoExcluir.addEventListener('click', async () => {
                await window.painel.gitExcluirComandoSalvo({
                    pasta: estado.dados.raiz, nome: salvo.nome,
                });
                await carregarGit();
            });
            grupo.append(botao, botaoExcluir);
            linha.append(grupo);
        }
        secao.append(linha);
    }
    const arvore = el('div', 'arvore-comandos');
    for (const categoria of estado.git.arvore || []) {
        const bloco = el('div', 'arvore-categoria');
        bloco.append(el('h3', null, categoria.nome));
        const botoes = el('div', 'arvore-botoes');
        for (const comando of categoria.comandos) {
            for (const variacao of comando.variacoes) {
                const botao = el('button', 'sec',
                    comando.nome.replace(/^git /, '') + ' — ' + variacao.nome);
                botao.type = 'button';
                botao.addEventListener('click', () => {
                    if (!variacao.campos.length) {
                        montarDaArvoreTela(categoria.id, comando.id, variacao.id, {});
                    } else {
                        abrirModalVariacaoComando(categoria, comando, variacao, botao);
                    }
                });
                botoes.append(botao);
            }
        }
        bloco.append(botoes);
        arvore.append(bloco);
    }
    secao.append(arvore);
    return secao;
}

function abrirModalVariacaoComando(categoria, comando, variacao, ancora) {
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    for (const campo of variacao.campos) {
        if (campo.tipo === 'arquivo') {
            const alterados = (estado.git.estado && estado.git.estado.alterados) || [];
            if (alterados.length) {
                form.append(campoSelectRotulado('campo-comando-' + campo.id, campo.rotulo,
                    alterados.map((item) => [item.arquivo, item.arquivo]), alterados[0].arquivo));
            } else {
                form.append(campoRotulado('campo-comando-' + campo.id, campo.rotulo, ''));
            }
        } else {
            form.append(campoRotulado('campo-comando-' + campo.id, campo.rotulo, ''));
        }
    }
    const acoes = el('div', 'modal-acoes');
    const botaoMontar = el('button', null, 'Montar comando');
    botaoMontar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    acoes.append(botaoMontar, botaoCancelar);
    form.append(acoes);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const campos = {};
        for (const campo of variacao.campos) {
            campos[campo.id] = form.querySelector('#campo-comando-' + campo.id).value.trim();
        }
        fecharModal(true);
        await montarDaArvoreTela(categoria.id, comando.id, variacao.id, campos);
    });
    abrirModal(comando.nome + ' — ' + variacao.nome, form, ancora);
}

async function montarDaArvoreTela(categoria, comando, variacao, campos) {
    try {
        const resposta = await window.painel.gitMontarComando({
            categoria, comando, variacao, campos,
        });
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao montar o comando.');
        }
        estado.comandoMontado = {
            passos: resposta.dados.passos,
            texto: resposta.dados.texto,
            tarefaId: null,
        };
        desenhar();
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
}

/* ---------- Início ---------- */

document.addEventListener('DOMContentLoaded', () => {
    desenharAbas();
    configurarBotaoTopo();
    configurarModal();
    configurarTema();
    configurarListaProjetos();
    configurarTravaContexto();
    for (const botao of document.querySelectorAll('[data-aba-topo]')) {
        botao.addEventListener('click', () => trocarAba(botao.dataset.abaTopo));
    }
    $('#btn-atualizar').addEventListener('click', () => carregar());
    if (window.painel && typeof window.painel.onGitSaida === 'function') {
        window.painel.onGitSaida((textoSaida) => escreverTerminal(textoSaida));
    }
    if (window.painel && typeof window.painel.onFilaAlterada === 'function') {
        window.painel.onFilaAlterada(() => carregarGit());
    }
    /* Alteração externa no contexto (IA ou com a trava ligada): a
       notificação do Windows e o selo já avisaram no processo
       principal; aqui a tela só recarrega o projeto aberto, sem
       toast e sem interromper um modal aberto. */
    if (window.painel && typeof window.painel.onContextoAlterado === 'function') {
        window.painel.onContextoAlterado((aviso) => {
            const modal = document.querySelector('#modal');
            if (modal && !modal.hidden) {
                return;
            }
            if (aviso && aviso.raiz && estado.dados && aviso.raiz === estado.dados.raiz) {
                carregar(pastaAtual(), true);
            }
        });
    }

    mostrarVersao();

    if (window.painel && typeof window.painel.onAtualizacao === 'function') {
        window.painel.onAtualizacao((novoEstado) => {
            estado.atualizacao = novoEstado;
            if (estado.aba === 'sobre') {
                desenhar();
            }
        });
    }

    /* O conteúdo carrega sempre que o projeto abre (1.8.0): o último
       projeto aberto reabre sozinho, sem botão de carregar. */
    const salva = localStorage.getItem(CHAVE_PASTA) || localStorage.getItem(CHAVE_PASTA_ANTIGA);
    if (salva) {
        localStorage.setItem(CHAVE_PASTA, salva);
        localStorage.removeItem(CHAVE_PASTA_ANTIGA);
        carregar(salva);
    }
});
