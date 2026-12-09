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
    adicionarArmadilha: (pasta, texto, secao, revisao) => ipcRenderer.invoke(
        'painel:adicionarArmadilha',
        { pasta, texto, secao, revisao },
    ),
    editarStatusTela: (pasta, arquivo, status, revisao) => ipcRenderer.invoke(
        'painel:editarStatusTela',
        { pasta, arquivo, status, revisao },
    ),
    versao: () => ipcRenderer.invoke('painel:versao'),
    listar: (pasta) => ipcRenderer.invoke('painel:listar', pasta),
    escolherPasta: (inicial) => ipcRenderer.invoke('painel:escolherPasta', inicial),
    abrirPasta: (caminho) => ipcRenderer.invoke('painel:abrirPasta', caminho),
    plataforma: process.platform,
});
