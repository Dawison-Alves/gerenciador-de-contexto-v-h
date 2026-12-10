'use strict';

/* Gerenciador de Contexto — leitura + alterações manuais.
   Todo texto vindo dos .md entra via textContent (nunca innerHTML). */

const CHAVE_PASTA = 'gerenciador-contexto.pasta';
const CHAVE_PASTA_ANTIGA = 'painel-contexto.pasta';
const CHAVE_TEMA = 'gerenciador-contexto.tema';
/* Temas (1.6.0/1.6.1): cada tema tem só 2 cores — principal e fundo — e
   duas variações, clara e escura (`primariaEscuro`/`fundoEscuro`). O resto
   (card, texto, borda) é derivado do fundo em `temaDerivado`. O padrão é
   Neutro, claro e sem roxo: a estrutura é a do Filament, as cores não.
   O Personalizado não define a variação escura: ela é derivada das cores
   que o usuário escolheu (escurece o fundo, clareia a principal). */
const TEMAS = [
    { id: 'neutro', nome: 'Neutro', primaria: '#475569', fundo: '#f4f4f5', primariaEscuro: '#94a3b8', fundoEscuro: '#1c1c1f' },
    { id: 'azul', nome: 'Azul', primaria: '#2563eb', fundo: '#eff6ff', primariaEscuro: '#60a5fa', fundoEscuro: '#0f172a' },
    { id: 'verde', nome: 'Verde', primaria: '#15803d', fundo: '#f0fdf4', primariaEscuro: '#4ade80', fundoEscuro: '#052e16' },
    { id: 'ambar', nome: 'Âmbar', primaria: '#b45309', fundo: '#fffbeb', primariaEscuro: '#fbbf24', fundoEscuro: '#292524' },
    { id: 'personalizado', nome: 'Personalizado', primaria: '#475569', fundo: '#f4f4f5', primariaEscuro: null, fundoEscuro: null },
];
const TEMA_PADRAO = 'neutro';
const MODO_PADRAO = 'claro';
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
const ABAS = [
    ['pendencias', 'Pendências'],
    ['estado', 'Estado e Log'],
    ['decisoes', 'Decisões'],
    ['armadilhas', 'Armadilhas'],
    ['telas', 'Telas'],
    ['biblioteca', 'Padrões'],
    ['instalar', 'Instalar'],
    ['padroes', 'Mapa'],
    ['sobre', 'Sobre'],
];

const estado = {
    dados: null,
    completo: false,
    erroCompleto: null,
    filtro: 'ativas',
    aba: 'pendencias',
    timer: null,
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
    return estado.dados ? estado.dados.raiz : $('#campo-pasta').value.trim();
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

function configurarTema() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const seletor = document.querySelector('#campo-tema');
    if (!seletor) {
        return;
    }
    for (const tema of TEMAS) {
        const opcao = document.createElement('option');
        opcao.value = tema.id;
        opcao.textContent = tema.nome;
        seletor.append(opcao);
    }
    seletor.addEventListener('change', () => {
        const escolhido = TEMAS.find((t) => t.id === seletor.value) || TEMAS[0];
        aplicarTema(escolhido, estado.tema ? estado.tema.modo : MODO_PADRAO);
        mostrarToast('Tema "' + escolhido.nome + '" aplicado.', 'ok');
    });
    const modo = document.querySelector('#campo-tema-modo');
    if (modo) {
        modo.addEventListener('change', () => {
            const base = TEMAS.find((t) => t.id === (estado.tema ? estado.tema.id : TEMA_PADRAO)) || TEMAS[0];
            const temaAtual = estado.tema && estado.tema.id === 'personalizado'
                ? { id: 'personalizado', nome: 'Personalizado', primaria: estado.tema.primaria, fundo: estado.tema.fundo }
                : base;
            aplicarTema(temaAtual, modo.value);
            mostrarToast('Modo ' + (modo.value === 'escuro' ? 'escuro' : 'claro') + ' aplicado.', 'ok');
        });
    }
    const primaria = document.querySelector('#campo-tema-primaria');
    const fundo = document.querySelector('#campo-tema-fundo');
    const aoMudarCor = () => {
        if (!primaria || !fundo) {
            return;
        }
        aplicarTema({ id: 'personalizado', nome: 'Personalizado', primaria: primaria.value, fundo: fundo.value }, estado.tema ? estado.tema.modo : MODO_PADRAO);
    };
    if (primaria) {
        primaria.addEventListener('change', aoMudarCor);
    }
    if (fundo) {
        fundo.addEventListener('change', aoMudarCor);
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
    const pasta = (typeof pastaInformada === 'string' ? pastaInformada : $('#campo-pasta').value).trim();
    const conteudo = $('#conteudo');
    if (!pasta) {
        estado.dados = null;
        estado.completo = false;
        estado.erroCompleto = null;
        estado.aviso = null;
        $('#btn-abrir-pasta').disabled = true;
        conteudo.replaceChildren(el('p', 'vazio', 'Informe a pasta do projeto ou do contexto.'));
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
        $('#btn-abrir-pasta').disabled = false;
        /* A pasta carregada já vira projeto salvo (1.6.1): aparece no
           seletor da sidebar sem precisar salvar à mão. Silencioso e só
           uma vez por pasta (o auto-refresh de 10 s não regrava). */
        if (dados.raiz && estado.ultimoProjetoSalvo !== dados.raiz) {
            estado.ultimoProjetoSalvo = dados.raiz;
            salvarProjetoSilencioso(dados.raiz);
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
        $('#btn-abrir-pasta').disabled = true;
        conteudo.replaceChildren(el('div', 'erro', erro.message));
    }
}

function desenhar() {
    atualizarAbas();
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
    if (!estado.dados) {
        conteudo.replaceChildren(el('p', 'vazio', 'Informe a pasta e clique em Carregar.'));
        return;
    }
    switch (estado.aba) {
        case 'estado': conteudo.replaceChildren(...desenharEstadoLog()); break;
        case 'decisoes': conteudo.replaceChildren(...desenharDecisoes()); break;
        case 'armadilhas': conteudo.replaceChildren(...desenharArmadilhas()); break;
        case 'telas': conteudo.replaceChildren(...desenharTelas()); break;
        case 'padroes': conteudo.replaceChildren(...desenharMapa()); break;
        default: conteudo.replaceChildren(...desenharPendencias()); break;
    }
}

/* ---------- Abas ---------- */

function desenharAbas() {
    const nav = $('#abas');
    nav.replaceChildren();
    for (const [valor, rotulo] of ABAS) {
        const botao = el('button', valor === estado.aba ? 'ativo' : '', rotulo);
        botao.type = 'button';
        botao.dataset.aba = valor;
        botao.addEventListener('click', () => trocarAba(valor));
        nav.append(botao);
    }
}

function atualizarAbas() {
    for (const botao of document.querySelectorAll('#abas button')) {
        botao.classList.toggle('ativo', botao.dataset.aba === estado.aba);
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
        ['Todas', todas.length, 'todas'],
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

function desenharLista(p) {
    const itens = ordenar(filtrar(p));
    if (!itens.length) {
        return el('p', 'vazio', 'Nenhuma pendência nesse filtro.');
    }
    const lista = el('div', 'lista');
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
            await aposGravar('Pendência ' + p.id + ' atualizada.');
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
        await aposGravar('Anotações capturadas. Criadas: ' + criadas + '. Para análise: ' + analise + '.');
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

/* ---------- Aba Padrões (biblioteca em dados/padroes/) ---------- */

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
        'Um arquivo .md por padrão em dados/padroes/, no mesmo formato do padroes-projeto.md. '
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
        let aviso = 'Padrão "' + nome + '" aplicado ao projeto. Entrada registrada no log.';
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

/* ---------- Projetos: seletor na sidebar (1.6.1) ---------- */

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
    desenharSeletorProjetos();
}

/** Salva a pasta carregada como projeto, sem modal e sem toast: é o que
 * faz o seletor da sidebar já trazer a pasta que acabou de ser aberta. */
async function salvarProjetoSilencioso(caminho) {
    try {
        if (typeof window === 'undefined' || !window.painel
            || typeof window.painel.salvarProjeto !== 'function') {
            return;
        }
        const resposta = await window.painel.salvarProjeto(nomePasta(caminho), caminho);
        if (resposta && resposta.ok) {
            estado.projetos = resposta.dados;
            desenharSeletorProjetos();
        }
    } catch {
        // O projeto continua usável sem estar na lista.
    }
}

function desenharSeletorProjetos() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const seletor = document.querySelector('#campo-projeto');
    if (!seletor) {
        return;
    }
    const lista = estado.projetos && Array.isArray(estado.projetos.projetos)
        ? estado.projetos.projetos
        : [];
    const atual = estado.dados ? estado.dados.raiz : null;
    seletor.replaceChildren();
    const vistos = new Set();
    const adicionarOpcao = (valor, rotulo) => {
        if (!valor || vistos.has(valor)) {
            return;
        }
        vistos.add(valor);
        const opcao = document.createElement('option');
        opcao.value = valor;
        opcao.textContent = rotulo;
        if (valor === atual) {
            opcao.selected = true;
        }
        seletor.append(opcao);
    };
    if (atual) {
        const salvo = lista.find((projeto) => projeto.caminho === atual);
        adicionarOpcao(atual, (salvo ? salvo.nome : nomePasta(atual)) + ' (aberto)');
    }
    for (const projeto of lista) {
        adicionarOpcao(projeto.caminho, projeto.nome || projeto.caminho);
    }
    if (!seletor.options.length) {
        const opcao = document.createElement('option');
        opcao.value = '';
        opcao.textContent = 'Nenhum projeto salvo';
        seletor.append(opcao);
    }
}

function configurarSeletorProjetos() {
    if (typeof document === 'undefined' || !document.querySelector) {
        return;
    }
    const seletor = document.querySelector('#campo-projeto');
    if (seletor) {
        seletor.addEventListener('change', async () => {
            const caminho = seletor.value;
            if (!caminho) {
                return;
            }
            $('#campo-pasta').value = caminho;
            estado.aba = 'pendencias';
            await carregar(caminho);
        });
    }
    const botaoSalvar = document.querySelector('#btn-salvar-projeto');
    if (botaoSalvar) {
        botaoSalvar.addEventListener('click', () => abrirModalSalvarProjeto(botaoSalvar));
    }
    const botaoRemover = document.querySelector('#btn-remover-projeto');
    if (botaoRemover) {
        botaoRemover.addEventListener('click', async () => {
            const caminho = seletor ? seletor.value : '';
            const projeto = (estado.projetos && estado.projetos.projetos
                ? estado.projetos.projetos : []).find((item) => item.caminho === caminho);
            if (projeto) {
                await removerProjeto(projeto, botaoRemover);
            }
        });
    }
    carregarProjetos();
}

/** Salvar projeto atual em modal ancorado ao botão da sidebar (1.6.0: era
 * pela barra de ações da antiga aba Projetos). Também serve para renomear
 * o projeto aberto: o nome novo sobrescreve o salvo. */
function abrirModalSalvarProjeto(ancora) {
    if (!estado.dados) {
        mostrarToast('Carregue um projeto primeiro.', 'erro');
        return;
    }
    const padrao = nomePasta(estado.dados.raiz);
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-nome-projeto', 'Nome do projeto', padrao));
    const botaoSalvar = el('button', null, 'Salvar projeto atual');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => fecharModal());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await salvarProjetoAtual(form.querySelector('#campo-nome-projeto').value);
    });
    abrirModal('Salvar projeto atual', form, ancora);
}

async function salvarProjetoAtual(nome) {
    if (!estado.dados) {
        return;
    }
    if (!nome || nome.trim() === '') {
        mostrarToast('Informe o nome do projeto.', 'erro');
        return;
    }
    try {
        const resposta = await window.painel.salvarProjeto(nome.trim(), estado.dados.raiz);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao salvar o projeto.');
        }
        estado.projetos = resposta.dados;
        estado.aviso = 'Projeto "' + nome.trim() + '" salvo.';
        estado.avisoTipo = 'ok';
        fecharModal(true);
        desenharSeletorProjetos();
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
        estado.avisoTipo = 'erro';
        desenhar();
    }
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
        desenharSeletorProjetos();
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
    acoes.append(botaoAcao('Instalar contexto limpo (vh-2)', () => abrirModalInstalar('contexto')));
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
    const rotulo = tipo === 'contexto' ? 'Instalar contexto limpo (vh-2)' : 'Instalar guia de projeto vazio';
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
        let texto = (tipo === 'contexto' ? 'Contexto limpo (vh-2) instalado em: ' : 'Guia instalado em: ') + onde;
        if (tipo === 'contexto' && dados.padrao) {
            texto += ' Padrão em uso: ' + dados.padrao + '.';
        } else if (tipo === 'contexto') {
            texto += ' Sem padrão base (biblioteca e semente ausentes): o projeto mostra "não identificado" até receber um padrão.';
        }
        mostrarToast(texto, 'ok');
    } catch (erro) {
        mostrarToast(erro.message, 'erro');
    }
    fecharModal(true);
    desenhar();
}

/* ---------- Escolher e abrir pasta ---------- */

async function abrirDialogo() {
    try {
        const escolhida = await window.painel.escolherPasta($('#campo-pasta').value.trim());
        if (!escolhida) return;
        $('#campo-pasta').value = escolhida;
        await carregar();
    } catch (erro) {
        $('#conteudo').replaceChildren(el('div', 'erro', erro.message));
    }
}

async function abrirPastaAtual() {
    if (!estado.dados) return;
    const resposta = await window.painel.abrirPasta(estado.dados.raiz);
    if (!resposta.ok) {
        $('#lido-em').textContent = resposta.erro;
    }
}

/* ---------- Atualização automática ---------- */

function configurarAuto(ligado) {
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

/* ---------- Aba Sobre e atualização automática ---------- */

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

    const caixaAtualizacao = el('section', 'secao');
    caixaAtualizacao.append(el('h2', null, 'Atualização'));
    caixaAtualizacao.append(el('p', null, textoEstadoAtualizacao()));
    /* 1.6.1: os botões ficam dentro da janela da tela, não na barra de ações. */
    const acoesAtualizacao = el('div', 'modal-acoes');
    acoesAtualizacao.append(
        botaoAcao('Verificar atualizações', verificarAtualizacao, estado.atualizacao.fase === 'verificando' || estado.atualizacao.fase === 'baixando'),
        botaoAcao('Instalar atualização e reiniciar', instalarAtualizacao, estado.atualizacao.fase !== 'pronta'),
    );
    caixaAtualizacao.append(acoesAtualizacao);
    if (estado.atualizacao.fase === 'pronta') {
        caixaAtualizacao.append(el('p', 'discreto', 'Use "Instalar atualização e reiniciar" acima. O app fecha e instala a versão nova.'));
    }
    partes.push(caixaAtualizacao);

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

/* ---------- Início ---------- */

document.addEventListener('DOMContentLoaded', () => {
    desenharAbas();
    configurarBotaoTopo();
    configurarModal();
    configurarTema();
    configurarSeletorProjetos();
    $('#form-pasta').addEventListener('submit', (e) => {
        e.preventDefault();
        carregar();
    });
    $('#btn-procurar').addEventListener('click', abrirDialogo);
    $('#btn-atualizar').addEventListener('click', () => carregar());
    $('#btn-abrir-pasta').addEventListener('click', abrirPastaAtual);
    $('#auto').addEventListener('change', (e) => configurarAuto(e.target.checked));

    mostrarVersao();

    if (window.painel && typeof window.painel.onAtualizacao === 'function') {
        window.painel.onAtualizacao((novoEstado) => {
            estado.atualizacao = novoEstado;
            if (estado.aba === 'sobre') {
                desenhar();
            }
        });
    }

    const salva = localStorage.getItem(CHAVE_PASTA) || localStorage.getItem(CHAVE_PASTA_ANTIGA);
    if (salva) {
        $('#campo-pasta').value = salva;
        localStorage.setItem(CHAVE_PASTA, salva);
        localStorage.removeItem(CHAVE_PASTA_ANTIGA);
        carregar();
    }
});
