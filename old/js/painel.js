'use strict';

/* Painel de contexto — somente leitura. Todo texto vindo dos .md entra via textContent (nunca innerHTML). */

const CHAVE_PASTA = 'painel-contexto.pasta';
const STATUS_ATIVOS = ['pendente', 'parcial', 'analise'];
const ROTULO_STATUS = {
    pendente: 'pendente',
    parcial: 'parcial',
    analise: 'análise',
    concluido: 'concluído',
    descartado: 'descartado',
};

const estado = { dados: null, filtro: 'ativas', timer: null };

const $ = (seletor) => document.querySelector(seletor);

function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined && texto !== null) e.textContent = texto;
    return e;
}

async function api(params) {
    const resposta = await fetch('api.php?' + new URLSearchParams(params));
    const json = await resposta.json();
    if (!resposta.ok) throw new Error(json.erro || 'Erro ao consultar o servidor.');
    return json;
}

/* ---------- Carregar e desenhar ---------- */

async function carregar() {
    const pasta = $('#campo-pasta').value.trim();
    const conteudo = $('#conteudo');
    if (!pasta) {
        conteudo.replaceChildren(el('p', 'vazio', 'Informe a pasta do projeto ou do contexto.'));
        return;
    }
    try {
        const dados = await api({ acao: 'ler', pasta });
        estado.dados = dados;
        localStorage.setItem(CHAVE_PASTA, pasta);
        $('#lido-em').textContent = 'Lido em ' + dados.lidoEm + ' — ' + dados.contexto;
        desenhar();
    } catch (erro) {
        estado.dados = null;
        $('#lido-em').textContent = '';
        conteudo.replaceChildren(el('div', 'erro', erro.message));
    }
}

function desenhar() {
    const { estado: est, pendencias } = estado.dados;
    const conteudo = $('#conteudo');
    const partes = [];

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

    partes.push(desenharLista(pendencias));
    conteudo.replaceChildren(...partes);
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
    for (const [rotulo, valor] of campos) {
        const item = el('span');
        item.append(el('b', null, rotulo + ': '), document.createTextNode(valor || '—'));
        caixa.append(item);
    }
    return caixa;
}

function desenharResumo(p) {
    const grade = el('div', 'resumo');
    const itens = [
        ['Ativas', p.ativasCalculadas],
        ['Pendente', p.contagem.pendente],
        ['Parcial', p.contagem.parcial],
        ['Em análise', p.contagem.analise],
        ['Concluídas', p.concluidas.length],
        ['Descartadas', p.descartadas.length],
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

/* ---------- Escolher pasta ---------- */

const dlg = { atual: '', temContexto: false };

async function abrirDialogo() {
    const inicial = $('#campo-pasta').value.trim();
    $('#dlg-pastas').showModal();
    await listar(inicial);
}

async function listar(caminho) {
    try {
        const r = await api({ acao: 'listar', pasta: caminho });
        dlg.atual = r.caminho;
        dlg.pai = r.pai;
        dlg.temContexto = r.temContexto;
        $('#dlg-atual').textContent = r.caminho || '(raízes do sistema)';
        $('#dlg-aviso').textContent = r.temContexto ? 'Contexto encontrado aqui.' : '';
        $('#dlg-usar').disabled = r.caminho === '';
        $('#dlg-subir').disabled = r.pai === null && r.caminho === '';

        const lista = $('#dlg-lista');
        lista.replaceChildren();
        if (!r.pastas.length) lista.append(el('li', 'discreto', 'Sem subpastas.'));
        for (const pasta of r.pastas) {
            const li = el('li');
            li.append(el('span', null, '📁 ' + pasta.nome));
            if (pasta.temContexto) li.append(el('span', 'tem', 'tem contexto'));
            li.addEventListener('click', () => listar(pasta.caminho));
            lista.append(li);
        }
    } catch (erro) {
        $('#dlg-aviso').textContent = erro.message;
        if (caminho) await listar('');
    }
}

function usarPasta() {
    if (!dlg.atual) return;
    $('#campo-pasta').value = dlg.atual;
    $('#dlg-pastas').close();
    carregar();
}

/* ---------- Atualização automática ---------- */

function configurarAuto(ligado) {
    clearInterval(estado.timer);
    estado.timer = ligado ? setInterval(carregar, 10000) : null;
}

/* ---------- Encerrar servidor ---------- */

async function encerrarServidor() {
    if (!confirm('Encerrar o servidor do painel? Para voltar, abra iniciar-painel.bat de novo.')) return;
    configurarAuto(false);
    $('#auto').checked = false;
    try {
        const resposta = await fetch('api.php?acao=encerrar', { method: 'POST' });
        if (!resposta.ok) {
            const json = await resposta.json();
            throw new Error(json.erro || 'Não foi possível encerrar.');
        }
    } catch (erro) {
        // Erro de rede logo após o pedido também significa que o servidor já caiu.
        if (!(erro instanceof TypeError)) {
            $('#conteudo').replaceChildren(el('div', 'erro', erro.message));
            return;
        }
    }
    $('.topo').remove();
    $('#conteudo').replaceChildren(el('p', 'vazio', 'Servidor encerrado. Pode fechar esta aba.'));
}

/* ---------- Início ---------- */

document.addEventListener('DOMContentLoaded', () => {
    $('#form-pasta').addEventListener('submit', (e) => {
        e.preventDefault();
        carregar();
    });
    $('#btn-procurar').addEventListener('click', abrirDialogo);
    $('#btn-atualizar').addEventListener('click', carregar);
    $('#btn-encerrar').addEventListener('click', encerrarServidor);
    $('#auto').addEventListener('change', (e) => configurarAuto(e.target.checked));
    $('#dlg-fechar').addEventListener('click', () => $('#dlg-pastas').close());
    $('#dlg-usar').addEventListener('click', usarPasta);
    $('#dlg-subir').addEventListener('click', () => listar(dlg.pai === null ? '' : dlg.pai));

    const salva = localStorage.getItem(CHAVE_PASTA);
    if (salva) {
        $('#campo-pasta').value = salva;
        carregar();
    }
});
