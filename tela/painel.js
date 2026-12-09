'use strict';

/* Gerenciador de Contexto — leitura + alterações manuais.
   Todo texto vindo dos .md entra via textContent (nunca innerHTML). */

const CHAVE_PASTA = 'gerenciador-contexto.pasta';
const CHAVE_PASTA_ANTIGA = 'painel-contexto.pasta';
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
    ['projetos', 'Projetos'],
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
    projetos: null,
    destinoInstalar: '',
    resultadoInstalar: null,
    biblioteca: null,
    padraoSelecionado: null,
    padraoAberto: null,
    sobre: null,
    atualizacao: { fase: 'ocioso', versao: null, progresso: 0, erro: null },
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

/** Depois de uma gravação: mostra a mensagem e recarrega mantendo o aviso. */
async function aposGravar(mensagem) {
    estado.aviso = mensagem;
    mostrarToast(mensagem, 'ok');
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
        }
        localStorage.setItem(CHAVE_PASTA, pasta);
        localStorage.removeItem(CHAVE_PASTA_ANTIGA);
        $('#lido-em').textContent = 'Lido em ' + dados.lidoEm + ' — ' + dados.contexto;
        $('#btn-abrir-pasta').disabled = false;
        desenhar();
    } catch (erro) {
        estado.dados = null;
        estado.completo = false;
        estado.erroCompleto = null;
        estado.aviso = null;
        $('#lido-em').textContent = '';
        $('#btn-abrir-pasta').disabled = true;
        conteudo.replaceChildren(el('div', 'erro', erro.message));
    }
}

function desenhar() {
    atualizarAbas();
    const conteudo = $('#conteudo');
    if (estado.aba === 'projetos') {
        conteudo.replaceChildren(...desenharProjetos());
        return;
    }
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
    if (aba === 'projetos') {
        carregarProjetos();
    }
    if (aba === 'biblioteca') {
        carregarBiblioteca();
    }
    if (aba === 'sobre') {
        carregarSobre();
    }
    desenhar();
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

    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
    partes.push(desenharEstado(est));

    if (pendencias.ativasDeclaradas !== null && pendencias.ativasDeclaradas !== pendencias.ativasCalculadas) {
        partes.push(el('div', 'alerta',
            'Inconsistência: o resumo de pendencias.md diz "Ativas: ' + pendencias.ativasDeclaradas +
            '", mas a tabela tem ' + pendencias.ativasCalculadas + ' (pendente + parcial + análise).'));
    }

    partes.push(desenharResumo(pendencias));
    partes.push(desenharFiltros(pendencias));

    if (est.anotacoes && est.anotacoes.length) {
        partes.push(desenharAnotacoes(est.anotacoes));
    }

    partes.push(desenharFormNovaPendencia());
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

function desenharResumo(p) {
    const grade = el('div', 'resumo');
    const todas = [...p.ativas, ...p.concluidas, ...p.descartadas];
    const contar = (status) => todas.filter((item) => item.status === status).length;
    const itens = [
        ['Ativas', p.ativasCalculadas],
        ['Pendente', contar('pendente')],
        ['Parcial', contar('parcial')],
        ['Em análise', contar('analise')],
        ['Concluídas', contar('concluido')],
        ['Descartadas', contar('descartado')],
    ];
    for (const [rotulo, valor] of itens) {
        const caixa = el('div', 'num');
        caixa.append(el('div', 'valor', String(valor)), el('div', 'rotulo', rotulo));
        grade.append(caixa);
    }
    return grade;
}

function desenharFiltros(p) {
    const barra = el('div', 'filtros');
    const opcoes = [
        ['ativas', 'Ativas'],
        ['pendente', 'Pendente'],
        ['parcial', 'Parcial'],
        ['analise', 'Em análise'],
        ['anotacao', 'Origem: anotação'],
        ['concluido', 'Concluídas'],
        ['descartado', 'Descartadas'],
        ['todas', 'Todas'],
    ];
    for (const [valor, rotulo] of opcoes) {
        const botao = el('button', valor === estado.filtro ? 'ativo' : '', rotulo);
        botao.type = 'button';
        botao.addEventListener('click', () => {
            estado.filtro = valor;
            desenhar();
        });
        barra.append(botao);
    }
    return barra;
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
        botaoEditar.addEventListener('click', () => editarPendencia(card, p));
        cab.append(botaoEditar);
        const botao = el('button', 'btn-status sec', 'Alterar status');
        botao.type = 'button';
        botao.addEventListener('click', () => alternarPainelStatus(card, p));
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

function alternarPainelStatus(card, p) {
    const aberto = card.querySelector('.status-painel');
    if (aberto) {
        aberto.remove();
        return;
    }
    const painel = el('div', 'status-painel');
    painel.append(el('span', 'discreto', 'Novo status:'));
    for (const [valor, rotulo] of OPCOES_STATUS) {
        const opcao = el('button', 'status-opcao' + (valor === p.status ? ' atual' : ''), rotulo);
        opcao.type = 'button';
        if (valor === p.status) {
            opcao.disabled = true;
        }
        opcao.addEventListener('click', () => aplicarStatus(p, valor, painel));
        painel.append(opcao);
    }
    card.append(painel);
}

async function aplicarStatus(p, novoStatus, painel) {
    if (novoStatus === p.status) {
        return;
    }
    const rotulo = ROTULO_STATUS[novoStatus] || novoStatus;
    if ((novoStatus === 'concluido' || novoStatus === 'descartado')
        && !window.confirm('Marcar ' + p.id + ' como ' + rotulo + '?')) {
        return;
    }

    const pasta = estado.dados.raiz;
    painel.querySelectorAll('button').forEach((botao) => {
        botao.disabled = true;
    });
    painel.append(el('span', 'discreto', 'Salvando…'));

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
        await carregar(pasta, true);
    } catch (erro) {
        estado.aviso = erro.message;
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

function desenharFormNovaPendencia() {
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Nova pendência'));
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
    form.append(botao);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.criarPendencia(pastaAtual(), {
                titulo: $('#campo-nova-titulo').value,
                motivo: $('#campo-nova-motivo').value,
                pri: $('#campo-nova-pri').value,
                origem: $('#campo-nova-origem').value,
                dono: $('#campo-nova-dono').value,
            }, revisaoDe('pendencias'));
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao criar a pendência.');
            }
            const id = resposta.dados && resposta.dados.id ? resposta.dados.id : 'nova pendência';
            await aposGravar('Pendência ' + id + ' criada.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixa.append(form);
    return caixa;
}

/* Edição em formulário dentro do cartão (window.prompt não existe no
   Electron: retorna null e o botão não fazia nada). */
function editarPendencia(card, p) {
    const aberto = card.querySelector('.edicao-painel');
    if (aberto) {
        aberto.remove();
        return;
    }
    const painel = el('div', 'edicao-painel');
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
    const botaoCancelar = el('button', 'btn-status sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => painel.remove());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const titulo = form.querySelector('#campo-editar-titulo').value;
        const motivo = form.querySelector('#campo-editar-motivo').value;
        const pri = form.querySelector('#campo-editar-pri').value;
        const novoStatus = form.querySelector('#campo-editar-status').value;
        if (novoStatus && novoStatus !== p.status
            && (novoStatus === 'concluido' || novoStatus === 'descartado')
            && !window.confirm('Marcar ' + p.id + ' como ' + (ROTULO_STATUS[novoStatus] || novoStatus) + '?')) {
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
            await aposGravar('Pendência ' + p.id + ' atualizada.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    painel.append(form);
    card.append(painel);
}

/* ---------- Aba Estado e Log ---------- */

function desenharEstadoLog() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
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
    const botaoCapturar = el('button', null, 'Capturar anotações sem ID');
    botaoCapturar.type = 'button';
    botaoCapturar.disabled = !temSemId;
    botaoCapturar.addEventListener('click', capturarAnotacoes);
    caixaAnot.append(botaoCapturar);
    if (!temSemId) {
        caixaAnot.append(el('span', 'discreto', ' Todas as anotações já têm ID.'));
    }
    partes.push(caixaAnot);

    const caixaFormAnot = el('section', 'secao');
    caixaFormAnot.append(el('h2', null, 'Adicionar anotação'));
    const formAnot = document.createElement('form');
    formAnot.id = 'form-adicionar-anotacao';
    formAnot.className = 'formulario';
    formAnot.autocomplete = 'off';
    formAnot.append(campoRotulado('campo-anotacao-texto', 'Anotação', ''));
    const botaoAnot = el('button', null, 'Adicionar anotação');
    botaoAnot.type = 'submit';
    formAnot.append(botaoAnot);
    formAnot.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarAnotacao(
                pastaAtual(), $('#campo-anotacao-texto').value, revisaoDe('estado'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a anotação.');
            }
            await aposGravar('Anotação adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixaFormAnot.append(formAnot);
    partes.push(caixaFormAnot);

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

    const caixaFormLog = el('section', 'secao');
    caixaFormLog.append(el('h2', null, 'Adicionar entrada no log'));
    const formLog = document.createElement('form');
    formLog.id = 'form-adicionar-log';
    formLog.className = 'formulario';
    formLog.autocomplete = 'off';
    formLog.append(campoRotulado('campo-log-texto', 'Entrada', ''));
    const botaoLog = el('button', null, 'Adicionar entrada no log');
    botaoLog.type = 'submit';
    formLog.append(botaoLog);
    formLog.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarLog(
                pastaAtual(), $('#campo-log-texto').value, revisaoDe('log'),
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
            await aposGravar('Entrada adicionada ao log.' + total + rot);
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixaFormLog.append(formLog);
    partes.push(caixaFormLog);

    return partes;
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
        desenhar();
    }
}

/* ---------- Aba Decisões ---------- */

function desenharDecisoes() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
    const aviso = avisoCompleto();
    if (aviso) {
        partes.push(aviso);
    }
    const decisoes = estado.dados.decisoes || [];
    const aprovadas = decisoes.filter((d) => !d.proposta);
    const propostas = decisoes.filter((d) => d.proposta);

    const caixaAprovadas = el('section', 'secao');
    caixaAprovadas.append(el('h2', null, 'Decisões'));
    caixaAprovadas.append(desenharListaDecisoes(aprovadas, 'Nenhuma decisão registrada.'));
    partes.push(caixaAprovadas);

    const caixaPropostas = el('section', 'secao');
    caixaPropostas.append(el('h2', null, 'Propostas não aprovadas'));
    caixaPropostas.append(desenharListaDecisoes(propostas, 'Nenhuma proposta.'));
    partes.push(caixaPropostas);

    const caixaForm = el('section', 'secao');
    caixaForm.append(el('h2', null, 'Adicionar decisão'));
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
    form.append(botao);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarDecisao(
                pastaAtual(),
                $('#campo-decisao-texto').value,
                $('#campo-decisao-secao').value,
                $('#campo-decisao-proposta').checked,
                revisaoDe('pendencias'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a decisão.');
            }
            await aposGravar('Decisão adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixaForm.append(form);
    partes.push(caixaForm);
    return partes;
}

function desenharListaDecisoes(lista, vazio) {
    if (!lista.length) {
        return el('p', 'discreto', vazio);
    }
    const ul = el('ul', 'lista-simples');
    for (const d of lista) {
        const li = el('li');
        if (d.id) {
            li.append(el('strong', null, d.id + ' '));
        }
        li.append(document.createTextNode(d.texto || ''));
        const meta = [];
        if (d.secao) meta.push(d.secao);
        if (d.altera) meta.push('altera: ' + d.altera);
        if (meta.length) {
            li.append(el('span', 'discreto', ' (' + meta.join(' · ') + ')'));
        }
        ul.append(li);
    }
    return ul;
}

/* ---------- Aba Armadilhas ---------- */

function desenharArmadilhas() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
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
        caixa.append(el('h2', null, secao));
        const ul = el('ul', 'lista-simples');
        for (const a of itens) {
            ul.append(el('li', null, a.texto || ''));
        }
        caixa.append(ul);
        partes.push(caixa);
    }

    const caixaForm = el('section', 'secao');
    caixaForm.append(el('h2', null, 'Adicionar armadilha'));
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
    form.append(botao);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const resposta = await window.painel.adicionarArmadilha(
                pastaAtual(),
                $('#campo-armadilha-texto').value,
                $('#campo-armadilha-secao').value,
                revisaoDe('pendencias'),
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao adicionar a armadilha.');
            }
            await aposGravar('Armadilha adicionada.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixaForm.append(form);
    partes.push(caixaForm);
    return partes;
}

/* ---------- Aba Telas ---------- */

function desenharTelas() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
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
        botao.addEventListener('click', () => trocarStatusTela(card, tela));
        card.append(botao);
        lista.append(card);
    }
    partes.push(lista);
    return partes;
}

/* Troca de status em painel dentro do cartão (window.prompt não existe
   no Electron: retorna null e o botão não fazia nada). */
function trocarStatusTela(card, tela) {
    const aberto = card.querySelector('.edicao-painel');
    if (aberto) {
        aberto.remove();
        return;
    }
    const atual = (tela.yaml && tela.yaml.status) || '';
    const painel = el('div', 'edicao-painel');
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-novo-status-tela', 'Novo status', atual));
    const botaoSalvar = el('button', null, 'Salvar status');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'btn-status sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => painel.remove());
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
            await aposGravar('Status da tela ' + (tela.nome || tela.arquivo) + ' alterado para ' + novo.trim() + '.');
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    painel.append(form);
    card.append(painel);
}

/* ---------- Aba Mapa (só o mapa do projeto) ---------- */

function desenharMapa() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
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
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }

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
            botaoRenomear.addEventListener('click', () => renomearPadraoInline(li, padrao.nome));
            const botaoCopiar = el('button', 'btn-status sec', 'Copiar');
            botaoCopiar.type = 'button';
            botaoCopiar.addEventListener('click', () => copiarPadrao(padrao.nome));
            const botaoExcluir = el('button', 'btn-status sec', 'Excluir');
            botaoExcluir.type = 'button';
            botaoExcluir.addEventListener('click', () => excluirPadrao(padrao.nome));
            botoes.append(botaoVer, botaoRenomear, botaoCopiar, botaoExcluir);
            li.append(botoes);
            ul.append(li);
        }
        caixaLista.append(ul);
    }
    partes.push(caixaLista);

    const caixaCriar = el('section', 'secao');
    caixaCriar.append(el('h2', null, 'Criar padrão'));
    const formCriar = document.createElement('form');
    formCriar.id = 'form-criar-padrao';
    formCriar.className = 'formulario';
    formCriar.autocomplete = 'off';
    formCriar.append(campoRotulado('campo-novo-padrao-nome', 'Nome do padrão', ''));
    const botaoCriar = el('button', null, 'Criar padrão');
    botaoCriar.type = 'submit';
    formCriar.append(botaoCriar);
    formCriar.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nome = $('#campo-novo-padrao-nome').value;
        if (nome.trim() === '') {
            estado.aviso = 'Informe o nome do padrão.';
            desenhar();
            return;
        }
        try {
            const resposta = await window.painel.criarPadrao(nome.trim());
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao criar o padrão.');
            }
            estado.aviso = 'Padrão "' + (resposta.dados && resposta.dados.nome ? resposta.dados.nome : nome.trim()) + '" criado.';
            mostrarToast(estado.aviso, 'ok');
            await recarregarBiblioteca(nome.trim());
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixaCriar.append(formCriar);
    partes.push(caixaCriar);

    if (estado.padraoAberto) {
        partes.push(...desenharPadraoAberto());
    }
    return partes;
}

/* Renomear em formulário dentro da linha (window.prompt não existe no
   Electron: retorna null e o botão não fazia nada). */
function renomearPadraoInline(li, nome) {
    const aberto = li.querySelector('.edicao-painel');
    if (aberto) {
        aberto.remove();
        return;
    }
    const painel = el('div', 'edicao-painel');
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-renomear-padrao', 'Nome novo', nome));
    const botaoSalvar = el('button', null, 'Salvar nome');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'btn-status sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => painel.remove());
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
            mostrarToast(estado.aviso, 'ok');
            await recarregarBiblioteca(novo.trim());
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    painel.append(form);
    li.append(painel);
}

async function copiarPadrao(nome) {
    try {
        const resposta = await window.painel.copiarPadrao(nome);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao copiar o padrão.');
        }
        estado.aviso = 'Padrão "' + nome + '" copiado como "' + resposta.dados.para + '".';
        mostrarToast(estado.aviso, 'ok');
        await recarregarBiblioteca(resposta.dados.para);
    } catch (erro) {
        estado.aviso = erro.message;
        desenhar();
    }
}

async function excluirPadrao(nome) {
    if (!window.confirm('Excluir o padrão "' + nome + '" da biblioteca? O arquivo será apagado.')) {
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
        mostrarToast(estado.aviso, 'ok');
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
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
        const botaoEditarSecao = el('button', 'btn-status sec', 'Editar seção');
        botaoEditarSecao.type = 'button';
        botaoEditarSecao.addEventListener('click', () => editarSecaoPadraoInline(botaoEditarSecao, secao));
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
                botaoEditar.addEventListener('click', () => editarItemPadraoInline(li, secao.titulo, indice, entrada.texto));
                const botaoExcluir = el('button', 'btn-status sec', 'Excluir');
                botaoExcluir.type = 'button';
                botaoExcluir.addEventListener('click', () => excluirItemPadrao(secao.titulo, indice, entrada.texto));
                botoes.append(botaoEditar, botaoExcluir);
                li.append(botoes);
                ul.append(li);
            });
            caixa.append(ul);
        }
        const formItem = document.createElement('form');
        formItem.className = 'formulario';
        formItem.autocomplete = 'off';
        const campoItem = document.createElement('input');
        campoItem.type = 'text';
        campoItem.placeholder = 'Novo item em "' + secao.titulo + '"';
        campoItem.setAttribute('aria-label', 'Novo item em ' + secao.titulo);
        const botaoItem = el('button', null, 'Adicionar item');
        botaoItem.type = 'submit';
        formItem.append(campoItem, botaoItem);
        formItem.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (campoItem.value.trim() === '') {
                return;
            }
            try {
                const resposta = await window.painel.adicionarItemPadrao(
                    padrao.nome, secao.titulo, campoItem.value.trim(),
                );
                if (!resposta || !resposta.ok) {
                    throw new Error((resposta && resposta.erro) || 'Falha ao adicionar o item.');
                }
                mostrarToast('Item adicionado à seção "' + secao.titulo + '".', 'ok');
                await recarregarBiblioteca(padrao.nome);
            } catch (erro) {
                estado.aviso = erro.message;
                desenhar();
            }
        });
        caixa.append(formItem);
    }

    const formSecao = document.createElement('form');
    formSecao.id = 'form-nova-secao-padrao';
    formSecao.className = 'formulario';
    formSecao.autocomplete = 'off';
    formSecao.append(
        campoRotulado('campo-nova-secao-padrao', 'Nova seção', ''),
        campoRotulado('campo-nova-secao-item', 'Primeiro item', ''),
    );
    const botaoSecao = el('button', null, 'Criar seção');
    botaoSecao.type = 'submit';
    formSecao.append(botaoSecao);
    formSecao.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secao = $('#campo-nova-secao-padrao').value;
        const item = $('#campo-nova-secao-item').value;
        if (secao.trim() === '' || item.trim() === '') {
            estado.aviso = 'Informe o nome da seção e o primeiro item.';
            desenhar();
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
            await recarregarBiblioteca(padrao.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    caixa.append(formSecao);
    partes.push(caixa);

    partes.push(desenharAplicarPadrao(padrao));
    return partes;
}

/* Edição de item em formulário dentro da linha (sem window.prompt).
   O item é a entrada inteira: a área de texto aceita várias linhas e a
   edição regrava a entrada com as continuações, sem perdê-las. */
function editarItemPadraoInline(li, secao, indice, textoAtual) {
    const aberto = li.querySelector('.edicao-painel');
    if (aberto) {
        aberto.remove();
        return;
    }
    const painel = el('div', 'edicao-painel');
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoTextareaRotulado('campo-editar-item-padrao', 'Item', textoAtual, 4));
    const botaoSalvar = el('button', null, 'Salvar item');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'btn-status sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => painel.remove());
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
            await recarregarBiblioteca(estado.padraoAberto.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            mostrarToast(erro.message, 'erro');
            desenhar();
        }
    });
    painel.append(form);
    li.append(painel);
}

/* Edição da seção inteira em formulário dentro da tela (sem window.prompt):
   título + uma área de texto por item; salvar grava a seção de uma vez, com
   as linhas agrupadas dentro de cada item.
   O formulário abre logo abaixo do botão clicado (antes ficava no fim da
   caixa do padrão inteiro, depois de todas as seções, sem rolar a tela —
   parecia que o botão não fazia nada). Trocar de seção abre a nova sem
   precisar de dois cliques. */
function editarSecaoPadraoInline(botaoEditar, secao) {
    const caixa = botaoEditar.parentElement;
    const aberto = caixa.querySelector('.edicao-painel[data-secao]');
    if (aberto) {
        const mesmo = aberto.dataset.secao === secao.titulo;
        aberto.remove();
        if (mesmo) {
            return;
        }
    }
    const painel = el('div', 'edicao-painel');
    painel.dataset.secao = secao.titulo;
    const form = document.createElement('form');
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-editar-secao-titulo', 'Título da seção', secao.titulo || ''));
    const listaItens = el('div', 'campo');
    listaItens.append(el('label', null, 'Itens da seção (um por área de texto; cada item pode ter várias linhas)'));
    const areas = [];
    const adicionarArea = (valor) => {
        const linhaArea = el('div', 'campo');
        const area = document.createElement('textarea');
        area.rows = 3;
        area.value = valor || '';
        const botaoRemover = el('button', 'btn-status sec', 'Remover item');
        botaoRemover.type = 'button';
        botaoRemover.addEventListener('click', () => {
            const i = areas.indexOf(area);
            if (i >= 0) {
                areas.splice(i, 1);
            }
            linhaArea.remove();
        });
        linhaArea.append(area, botaoRemover);
        listaItens.append(linhaArea);
        areas.push(area);
    };
    (secao.linhas || []).forEach((entrada) => adicionarArea(entrada.texto));
    const botaoAdicionar = el('button', 'btn-status sec', 'Adicionar item');
    botaoAdicionar.type = 'button';
    botaoAdicionar.addEventListener('click', () => adicionarArea(''));
    form.append(listaItens, botaoAdicionar);
    const botaoSalvar = el('button', null, 'Salvar seção');
    botaoSalvar.type = 'submit';
    const botaoCancelar = el('button', 'btn-status sec', 'Cancelar');
    botaoCancelar.type = 'button';
    botaoCancelar.addEventListener('click', () => painel.remove());
    form.append(botaoSalvar, botaoCancelar);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tituloNovo = form.querySelector('#campo-editar-secao-titulo').value;
        const entradas = areas.map((area) => area.value).filter((valor) => valor.trim() !== '');
        if (tituloNovo.trim() === '' || entradas.length === 0) {
            mostrarToast('Informe o título da seção e ao menos um item.', 'erro');
            return;
        }
        try {
            const resposta = await window.painel.editarSecaoPadrao(
                estado.padraoAberto.nome, secao.titulo,
                { tituloNovo: tituloNovo.trim(), entradas },
            );
            if (!resposta || !resposta.ok) {
                throw new Error((resposta && resposta.erro) || 'Falha ao editar a seção.');
            }
            mostrarToast('Seção "' + tituloNovo.trim() + '" salva.', 'ok');
            await recarregarBiblioteca(estado.padraoAberto.nome);
        } catch (erro) {
            estado.aviso = erro.message;
            mostrarToast(erro.message, 'erro');
            desenhar();
        }
    });
    painel.append(form);
    botaoEditar.after(painel);
    if (typeof painel.scrollIntoView === 'function') {
        painel.scrollIntoView({ block: 'nearest' });
    }
}

async function excluirItemPadrao(secao, indice, texto) {
    if (!window.confirm('Excluir este item do padrão "' + estado.padraoAberto.nome + '"?\n\n' + texto)) {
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
        desenhar();
    }
}

function desenharAplicarPadrao(padrao) {
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Aplicar o padrão a um projeto'));
    caixa.append(el('p', 'discreto',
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
    // O botão de aplicação fica no topo do formulário (1.5.0): no fim da
    // aba Padrões ele ficava abaixo da dobra e parecia não existir.
    form.append(botao, caixaCampo);
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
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
        mostrarToast(estado.aviso, 'erro');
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
    if (!window.confirm(mensagem)) {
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
        mostrarToast(aviso, 'ok');
        if (ehAberto) {
            await carregar(projetoAlvo, true);
        } else {
            desenhar();
        }
    } catch (erro) {
        estado.aviso = erro.message;
        mostrarToast(erro.message, 'erro');
        desenhar();
    }
}

/* ---------- Aba Projetos ---------- */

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
    if (estado.aba === 'projetos') {
        desenhar();
    }
}

function desenharProjetos() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Projetos salvos'));
    const lista = estado.projetos && estado.projetos.projetos ? estado.projetos.projetos : [];
    if (estado.projetos && estado.projetos.erro) {
        caixa.append(el('div', 'alerta', estado.projetos.erro));
    } else if (!estado.projetos) {
        caixa.append(el('p', 'discreto', 'Carregando…'));
    } else if (!lista.length) {
        caixa.append(el('p', 'discreto', 'Nenhum projeto salvo. Abra um projeto e use "Salvar projeto atual".'));
    } else {
        const ul = el('ul', 'lista-simples');
        for (const projeto of lista) {
            const li = el('li');
            li.append(el('strong', null, projeto.nome || '(sem nome)'));
            li.append(document.createTextNode(' — ' + (projeto.caminho || '')));
            if (projeto.ultimoAcesso) {
                li.append(el('span', 'discreto', ' (último acesso: ' + projeto.ultimoAcesso + ')'));
            }
            const botoes = el('span', 'acoes-linha');
            const botaoAbrir = el('button', 'btn-status sec', 'Abrir');
            botaoAbrir.type = 'button';
            botaoAbrir.addEventListener('click', async () => {
                $('#campo-pasta').value = projeto.caminho;
                estado.aba = 'pendencias';
                await carregar(projeto.caminho);
            });
            const botaoRemover = el('button', 'btn-status sec', 'Remover');
            botaoRemover.type = 'button';
            botaoRemover.addEventListener('click', () => removerProjeto(projeto));
            botoes.append(botaoAbrir, botaoRemover);
            li.append(botoes);
            ul.append(li);
        }
        caixa.append(ul);
    }
    partes.push(caixa);

    const caixaSalvar = el('section', 'secao');
    caixaSalvar.append(el('h2', null, 'Salvar projeto atual'));
    const padrao = estado.dados
        ? (estado.dados.raiz.split(/[\\/]/).filter(Boolean).pop() || '')
        : '';
    const formSalvar = document.createElement('form');
    formSalvar.className = 'formulario';
    formSalvar.autocomplete = 'off';
    formSalvar.append(campoRotulado('campo-nome-projeto', 'Nome do projeto', padrao));
    const botaoSalvar = el('button', null, 'Salvar projeto atual');
    botaoSalvar.type = 'submit';
    botaoSalvar.disabled = !estado.dados;
    formSalvar.append(botaoSalvar);
    formSalvar.addEventListener('submit', (e) => {
        e.preventDefault();
        salvarProjetoAtual();
    });
    caixaSalvar.append(formSalvar);
    if (!estado.dados) {
        caixaSalvar.append(el('span', 'discreto', ' Carregue um projeto primeiro.'));
    }
    partes.push(caixaSalvar);
    return partes;
}

async function salvarProjetoAtual() {
    if (!estado.dados) {
        return;
    }
    const nome = document.querySelector('#campo-nome-projeto').value;
    if (nome.trim() === '') {
        estado.aviso = 'Informe o nome do projeto.';
        desenhar();
        return;
    }
    try {
        const resposta = await window.painel.salvarProjeto(nome.trim(), estado.dados.raiz);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao salvar o projeto.');
        }
        estado.projetos = resposta.dados;
        estado.aviso = 'Projeto "' + nome.trim() + '" salvo.';
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
        desenhar();
    }
}

async function removerProjeto(projeto) {
    if (!window.confirm('Remover o projeto "' + (projeto.nome || projeto.caminho) + '" da lista? Os arquivos não são apagados.')) {
        return;
    }
    try {
        const resposta = await window.painel.removerProjeto(projeto.caminho);
        if (!resposta || !resposta.ok) {
            throw new Error((resposta && resposta.erro) || 'Falha ao remover o projeto.');
        }
        estado.projetos = resposta.dados;
        estado.aviso = 'Projeto removido da lista.';
        desenhar();
    } catch (erro) {
        estado.aviso = erro.message;
        desenhar();
    }
}

/* ---------- Aba Instalar ---------- */

function desenharInstalar() {
    const partes = [];
    if (estado.aviso) {
        partes.push(el('div', 'alerta', estado.aviso));
    }
    if (estado.resultadoInstalar) {
        partes.push(el('div', estado.resultadoInstalar.ok ? 'secao' : 'alerta',
            estado.resultadoInstalar.texto));
    }
    const caixa = el('section', 'secao');
    caixa.append(el('h2', null, 'Instalar em uma pasta'));
    caixa.append(el('p', 'discreto',
        'Escolha a pasta destino (a raiz do projeto). O contexto limpo vai para '
        + '<destino>/contexto/ e o guia para <destino>/Instalacaoambiente.md. '
        + 'O padrão base da biblioteca é copiado para <destino>/contexto/padroes-projeto.md. '
        + 'Nada é sobrescrito: se já existir, a instalação é recusada.'));
    const form = document.createElement('form');
    form.id = 'form-instalar';
    form.className = 'formulario';
    form.autocomplete = 'off';
    form.append(campoRotulado('campo-destino-instalar', 'Pasta destino', estado.destinoInstalar));
    const botaoProcurar = el('button', 'sec', 'Procurar…');
    botaoProcurar.type = 'button';
    botaoProcurar.addEventListener('click', async () => {
        try {
            const escolhida = await window.painel.escolherPasta($('#campo-destino-instalar').value.trim());
            if (!escolhida) return;
            estado.destinoInstalar = escolhida;
            $('#campo-destino-instalar').value = escolhida;
        } catch (erro) {
            estado.aviso = erro.message;
            desenhar();
        }
    });
    const botaoContexto = el('button', null, 'Instalar contexto limpo (vh-2)');
    botaoContexto.type = 'button';
    botaoContexto.addEventListener('click', () => instalar('contexto'));
    const botaoGuia = el('button', null, 'Instalar guia de projeto vazio');
    botaoGuia.type = 'button';
    botaoGuia.addEventListener('click', () => instalar('guia'));
    form.append(botaoProcurar, botaoContexto, botaoGuia);
    form.addEventListener('submit', (e) => e.preventDefault());
    caixa.append(form);
    partes.push(caixa);
    return partes;
}

async function instalar(tipo) {
    const destino = ($('#campo-destino-instalar') ? $('#campo-destino-instalar').value : estado.destinoInstalar).trim();
    if (!destino) {
        estado.resultadoInstalar = { ok: false, texto: 'Escolha a pasta destino antes de instalar.' };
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
        estado.resultadoInstalar = { ok: true, texto };
    } catch (erro) {
        estado.resultadoInstalar = { ok: false, texto: erro.message };
    }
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
    try {
        const versao = await window.painel.versao();
        alvo.textContent = 'Gerenciador de Contexto · v' + versao;
        alvo.title = 'Gerenciador de Contexto v' + versao;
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
    const botaoVerificar = el('button', null, 'Verificar atualizações');
    botaoVerificar.type = 'button';
    botaoVerificar.disabled = estado.atualizacao.fase === 'verificando'
        || estado.atualizacao.fase === 'baixando';
    botaoVerificar.addEventListener('click', verificarAtualizacao);
    caixaAtualizacao.append(botaoVerificar);
    const botaoInstalar = el('button', 'sec', 'Instalar atualização e reiniciar');
    botaoInstalar.type = 'button';
    botaoInstalar.disabled = estado.atualizacao.fase !== 'pronta';
    botaoInstalar.addEventListener('click', instalarAtualizacao);
    caixaAtualizacao.append(botaoInstalar);
    if (estado.atualizacao.fase === 'pronta') {
        caixaAtualizacao.append(el('span', 'discreto', ' O app fecha e instala a versão nova.'));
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
