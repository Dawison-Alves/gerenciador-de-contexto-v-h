'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/**
 * Ponte segura entre a tela e o processo principal.
 * A tela não tem acesso a Node, ao sistema de arquivos nem ao shell.
 */
contextBridge.exposeInMainWorld('painel', {
    ler: (pasta) => ipcRenderer.invoke('painel:ler', pasta),
    lerCompleto: (pasta) => ipcRenderer.invoke('painel:lerCompleto', pasta),
    alterarStatus: (pasta, id, status, revisao) => ipcRenderer.invoke(
        'painel:alterarStatus',
        { pasta, id, status, revisao },
    ),
    projetos: () => ipcRenderer.invoke('painel:projetos'),
    preferencias: () => ipcRenderer.invoke('painel:preferencias'),
    salvarPreferencias: (tema) => ipcRenderer.invoke(
        'painel:salvarPreferencias',
        { tema },
    ),
    salvarProjeto: (nome, caminho) => ipcRenderer.invoke(
        'painel:salvarProjeto',
        { nome, caminho },
    ),
    removerProjeto: (caminho) => ipcRenderer.invoke('painel:removerProjeto', caminho),
    instalarContexto: (destino) => ipcRenderer.invoke('painel:instalarContexto', destino),
    instalarGuia: (destino) => ipcRenderer.invoke('painel:instalarGuia', destino),
    adicionarLog: (pasta, texto, revisao) => ipcRenderer.invoke(
        'painel:adicionarLog',
        { pasta, texto, revisao },
    ),
    criarPendencia: (pasta, campos, revisao) => ipcRenderer.invoke(
        'painel:criarPendencia',
        { pasta, ...campos, revisao },
    ),
    editarPendencia: (pasta, id, campos, revisao) => ipcRenderer.invoke(
        'painel:editarPendencia',
        { pasta, id, ...campos, revisao },
    ),
    adicionarAnotacao: (pasta, texto, revisao) => ipcRenderer.invoke(
        'painel:adicionarAnotacao',
        { pasta, texto, revisao },
    ),
    capturarAnotacoes: (pasta, revisao) => ipcRenderer.invoke(
        'painel:capturarAnotacoes',
        { pasta, revisao },
    ),
    adicionarDecisao: (pasta, texto, secao, proposta, revisao) => ipcRenderer.invoke(
        'painel:adicionarDecisao',
        { pasta, texto, secao, proposta, revisao },
    ),
    editarDecisao: (pasta, id, texto, revisao) => ipcRenderer.invoke(
        'painel:editarDecisao',
        { pasta, id, texto, revisao },
    ),
    excluirDecisao: (pasta, id, revisao) => ipcRenderer.invoke(
        'painel:excluirDecisao',
        { pasta, id, revisao },
    ),
    adicionarArmadilha: (pasta, texto, secao, revisao) => ipcRenderer.invoke(
        'painel:adicionarArmadilha',
        { pasta, texto, secao, revisao },
    ),
    editarStatusTela: (pasta, arquivo, status, revisao) => ipcRenderer.invoke(
        'painel:editarStatusTela',
        { pasta, arquivo, status, revisao },
    ),
    editarSecao: (pasta, arquivo, secao, alteracoes, revisao) => ipcRenderer.invoke(
        'painel:editarSecao',
        { pasta, arquivo, secao, ...alteracoes, revisao },
    ),
    abrirDia: (pasta, confirmacaoHumana, revisao) => ipcRenderer.invoke(
        'painel:abrirDia',
        { pasta, confirmacaoHumana, revisao },
    ),
    encerrarDia: (pasta, confirmacaoHumana, revisao, revisaoLog) => ipcRenderer.invoke(
        'painel:encerrarDia',
        { pasta, confirmacaoHumana, revisao, revisaoLog },
    ),
    editarSessao: (pasta, campos, revisao) => ipcRenderer.invoke(
        'painel:editarSessao',
        { pasta, ...campos, revisao },
    ),
    listarPadroes: () => ipcRenderer.invoke('painel:listarPadroes'),
    lerPadrao: (nome) => ipcRenderer.invoke('painel:lerPadrao', nome),
    criarPadrao: (nome, conteudo) => ipcRenderer.invoke(
        'painel:criarPadrao',
        { nome, conteudo },
    ),
    excluirPadrao: (nome) => ipcRenderer.invoke('painel:excluirPadrao', nome),
    renomearPadrao: (de, para) => ipcRenderer.invoke(
        'painel:renomearPadrao',
        { de, para },
    ),
    copiarPadrao: (nome) => ipcRenderer.invoke('painel:copiarPadrao', nome),
    adicionarItemPadrao: (padrao, secao, texto) => ipcRenderer.invoke(
        'painel:adicionarItemPadrao',
        { padrao, secao, texto },
    ),
    editarItemPadrao: (padrao, secao, indice, texto) => ipcRenderer.invoke(
        'painel:editarItemPadrao',
        { padrao, secao, indice, texto },
    ),
    excluirItemPadrao: (padrao, secao, indice) => ipcRenderer.invoke(
        'painel:excluirItemPadrao',
        { padrao, secao, indice },
    ),
    editarSecaoPadrao: (padrao, secao, alteracoes) => ipcRenderer.invoke(
        'painel:editarSecaoPadrao',
        { padrao, secao, ...alteracoes },
    ),
    referenciasPadroes: (pasta) => ipcRenderer.invoke('painel:referenciasPadroes', pasta),
    aplicarPadrao: (padrao, projeto, confirmacaoHumana, revisao) => ipcRenderer.invoke(
        'painel:aplicarPadrao',
        { padrao, projeto, confirmacaoHumana, revisao },
    ),
    versao: () => ipcRenderer.invoke('painel:versao'),
    sobre: () => ipcRenderer.invoke('painel:sobre'),
    verificarAtualizacao: () => ipcRenderer.invoke('painel:verificarAtualizacao'),
    instalarAtualizacao: () => ipcRenderer.invoke('painel:instalarAtualizacao'),
    onAtualizacao: (ouvinte) => ipcRenderer.on(
        'atualizacao:estado',
        (_evento, estado) => ouvinte(estado),
    ),
    listar: (pasta) => ipcRenderer.invoke('painel:listar', pasta),
    escolherPasta: (inicial) => ipcRenderer.invoke('painel:escolherPasta', inicial),
    abrirPasta: (caminho) => ipcRenderer.invoke('painel:abrirPasta', caminho),
    plataforma: process.platform,
});
