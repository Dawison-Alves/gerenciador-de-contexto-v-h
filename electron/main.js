'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const leitor = require('../nucleo/leitor');
const gravador = require('../nucleo/gravador');

/**
 * Módulos do contrato v-h (projetos.js / modelo.js). Podem ainda não existir
 * enquanto outra parte do trabalho os constrói: o require é tolerante e cada
 * IPC devolve erro claro em vez de derrubar o app na abertura.
 */
function carregarModulo(caminhoRelativo) {
    try {
        return require(caminhoRelativo);
    } catch {
        return null;
    }
}
const projetos = carregarModulo('../nucleo/projetos');
const modelo = carregarModulo('../nucleo/modelo');

app.setName('Gerenciador de Contexto');

/**
 * Portátil: guarda os dados ao lado do executável, nunca em AppData.
 * No alvo `portable` do electron-builder, o executável real fica em
 * PORTABLE_EXECUTABLE_DIR (o processo roda de uma pasta temporária).
 * Se a pasta for somente leitura, cai no userData padrão do Electron.
 */
if (app.isPackaged) {
    const base = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
    const dados = path.join(base, 'dados');
    try {
        fs.mkdirSync(dados, { recursive: true });
        fs.accessSync(dados, fs.constants.W_OK);
        app.setPath('userData', dados);
    } catch {
        // Sem permissão de escrita ao lado do executável: usa o padrão.
    }
}

let janela = null;

function criarJanela() {
    janela = new BrowserWindow({
        width: 1180,
        height: 800,
        minWidth: 720,
        minHeight: 520,
        title: 'Gerenciador de Contexto',
        backgroundColor: '#f4f5f7',
        icon: path.join(__dirname, '..', 'favicon.ico'),
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    janela.once('ready-to-show', () => janela.show());
    janela.loadFile(path.join(__dirname, '..', 'tela', 'index.html'));

    // Nada navega para fora do app; links externos abrem no navegador padrão.
    janela.webContents.on('will-navigate', (evento) => evento.preventDefault());
    janela.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/i.test(url)) {
            shell.openExternal(url);
        }
        return { action: 'deny' };
    });

    janela.on('closed', () => {
        janela = null;
    });
}

function texto(valor) {
    return typeof valor === 'string' ? valor.slice(0, 4096) : '';
}

/** Devolve a mensagem de erro quando a função do núcleo ainda não existe. */
function erroFuncaoAusente(modulo, nome) {
    if (!modulo || typeof modulo[nome] !== 'function') {
        return 'A função ' + nome + ' ainda não foi implementada no núcleo.';
    }
    return null;
}

/** Resolve a pasta do contexto ou devolve { erro }. */
function resolverContexto(pasta) {
    const resolvida = leitor.resolverPasta(texto(pasta));
    if (resolvida === null) {
        return { erro: 'Pasta do contexto não encontrada.' };
    }
    return { resolvida };
}

function revisaoDe(pedido) {
    return pedido && pedido.revisao && typeof pedido.revisao === 'object' ? pedido.revisao : null;
}

function pedidoObj(entrada) {
    return entrada && typeof entrada === 'object' ? entrada : {};
}

function dadosDir() {
    return app.getPath('userData');
}

function registrarIpc() {
    ipcMain.handle('painel:ler', (_evento, pasta) => {
        try {
            const resolvida = leitor.resolverPasta(texto(pasta));
            if (resolvida === null) {
                return {
                    ok: false,
                    erro: 'Não encontrei pendencias.md nessa pasta nem em contexto/. '
                        + 'Escolha a raiz do projeto ou a própria pasta do contexto.',
                };
            }
            const caminhoPendencias = path.join(resolvida.contexto, 'pendencias.md');
            return {
                ok: true,
                dados: {
                    raiz: resolvida.raiz,
                    contexto: resolvida.contexto,
                    estado: leitor.lerEstado(path.join(resolvida.contexto, 'estado-atual.md')),
                    pendencias: leitor.lerPendencias(caminhoPendencias),
                    revisao: gravador.revisao(caminhoPendencias),
                    lidoEm: leitor.agora(),
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:alterarStatus', (_evento, entrada) => {
        try {
            const pedido = entrada && typeof entrada === 'object' ? entrada : {};
            const resolvida = leitor.resolverPasta(texto(pedido.pasta));
            if (resolvida === null) {
                return { ok: false, erro: 'Pasta do contexto não encontrada.' };
            }
            return {
                ok: true,
                dados: gravador.alterarStatus(
                    path.join(resolvida.contexto, 'pendencias.md'),
                    texto(pedido.id),
                    texto(pedido.status),
                    pedido.revisao && typeof pedido.revisao === 'object' ? pedido.revisao : null,
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:lerCompleto', (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(leitor, 'lerContextoCompleto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const { resolvida, erro } = resolverContexto(pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const dados = leitor.lerContextoCompleto(resolvida.contexto);
            dados.lidoEm = leitor.agora();
            return { ok: true, dados };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:projetos', () => {
        try {
            const erroFuncao = erroFuncaoAusente(projetos, 'carregarProjetos');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            return { ok: true, dados: projetos.carregarProjetos(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:salvarProjeto', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(projetos, 'adicionarProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const nome = texto(pedido.nome).trim();
            const caminho = texto(pedido.caminho).trim();
            if (!nome || !caminho) {
                return { ok: false, erro: 'Informe o nome e a pasta do projeto.' };
            }
            projetos.adicionarProjeto(dadosDir(), nome, caminho);
            return { ok: true, dados: projetos.carregarProjetos(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:removerProjeto', (_evento, caminho) => {
        try {
            const erroFuncao = erroFuncaoAusente(projetos, 'removerProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            projetos.removerProjeto(dadosDir(), texto(caminho).trim());
            return { ok: true, dados: projetos.carregarProjetos(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:instalarContexto', (_evento, destino) => {
        try {
            const erroFuncao = erroFuncaoAusente(modelo, 'instalarContexto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const raiz = texto(destino).trim();
            if (!raiz) {
                return { ok: false, erro: 'Escolha a pasta destino da instalação.' };
            }
            return { ok: true, dados: modelo.instalarContexto(raiz) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:instalarGuia', (_evento, destino) => {
        try {
            const erroFuncao = erroFuncaoAusente(modelo, 'instalarGuia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const raiz = texto(destino).trim();
            if (!raiz) {
                return { ok: false, erro: 'Escolha a pasta destino da instalação.' };
            }
            return { ok: true, dados: modelo.instalarGuia(raiz) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:adicionarLog', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'adicionarEntradaLog');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.texto).trim()) {
                return { ok: false, erro: 'A entrada do log não pode ficar vazia.' };
            }
            return {
                ok: true,
                dados: gravador.adicionarEntradaLog(
                    resolvida.contexto, texto(pedido.texto), revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:criarPendencia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'criarPendencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.titulo).trim()) {
                return { ok: false, erro: 'A pendência precisa de um título.' };
            }
            const pri = Number.parseInt(pedido.pri, 10);
            return {
                ok: true,
                dados: gravador.criarPendencia(resolvida.contexto, {
                    titulo: texto(pedido.titulo),
                    motivo: texto(pedido.motivo),
                    pri: Number.isFinite(pri) ? pri : 3,
                    origem: texto(pedido.origem),
                    dono: texto(pedido.dono),
                }, revisaoDe(pedido)),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarPendencia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'editarPendencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const campos = {};
            if (typeof pedido.titulo === 'string') campos.titulo = texto(pedido.titulo);
            if (typeof pedido.motivo === 'string') campos.motivo = texto(pedido.motivo);
            if (pedido.pri !== undefined && pedido.pri !== null && pedido.pri !== '') {
                const pri = Number.parseInt(pedido.pri, 10);
                if (Number.isFinite(pri)) campos.pri = pri;
            }
            if (typeof pedido.status === 'string' && pedido.status) {
                // Concluído/descartado só com confirmação humana explícita (a tela
                // só envia confirmacaoHumana:true depois do window.confirm).
                if ((pedido.status === 'concluido' || pedido.status === 'descartado')
                    && pedido.confirmacaoHumana !== true) {
                    return { ok: false, erro: 'Marcar como concluído ou descartado exige confirmação humana.' };
                }
                campos.status = texto(pedido.status);
                if (pedido.confirmacaoHumana === true) campos.confirmacaoHumana = true;
            }
            return {
                ok: true,
                dados: gravador.editarPendencia(
                    resolvida.contexto, texto(pedido.id), campos, revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:adicionarAnotacao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'adicionarAnotacao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.texto).trim()) {
                return { ok: false, erro: 'A anotação não pode ficar vazia.' };
            }
            return {
                ok: true,
                dados: gravador.adicionarAnotacao(
                    resolvida.contexto, texto(pedido.texto), revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:capturarAnotacoes', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'capturarAnotacoes');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            return {
                ok: true,
                dados: gravador.capturarAnotacoes(resolvida.contexto, revisaoDe(pedido)),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:adicionarDecisao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'adicionarDecisao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.texto).trim()) {
                return { ok: false, erro: 'A decisão não pode ficar vazia.' };
            }
            const secao = texto(pedido.secao).trim()
                || (pedido.proposta ? 'Propostas não aprovadas' : '');
            return {
                ok: true,
                dados: gravador.adicionarDecisao(
                    resolvida.contexto, texto(pedido.texto), secao, revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:adicionarArmadilha', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'adicionarArmadilha');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.texto).trim()) {
                return { ok: false, erro: 'A armadilha não pode ficar vazia.' };
            }
            return {
                ok: true,
                dados: gravador.adicionarArmadilha(
                    resolvida.contexto, texto(pedido.texto), texto(pedido.secao).trim(),
                    revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarStatusTela', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'editarStatusTela');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.arquivo).trim() || !texto(pedido.status).trim()) {
                return { ok: false, erro: 'Informe a tela e o novo status.' };
            }
            return {
                ok: true,
                dados: gravador.editarStatusTela(
                    resolvida.contexto, texto(pedido.arquivo), texto(pedido.status),
                    revisaoDe(pedido),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:versao', () => app.getVersion());

    ipcMain.handle('painel:listar', (_evento, pasta) => {
        try {
            return { ok: true, dados: leitor.listarPastas(texto(pasta)) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:escolherPasta', async (_evento, inicial) => {
        const caminhoInicial = texto(inicial).trim();
        const resultado = await dialog.showOpenDialog(janela, {
            title: 'Escolher a pasta do projeto ou do contexto',
            defaultPath: caminhoInicial || undefined,
            properties: ['openDirectory'],
        });
        if (resultado.canceled || resultado.filePaths.length === 0) {
            return null;
        }
        return resultado.filePaths[0];
    });

    ipcMain.handle('painel:abrirPasta', async (_evento, caminho) => {
        const resolvida = leitor.resolverPasta(texto(caminho));
        if (resolvida === null) {
            return { ok: false, erro: 'Pasta do contexto não encontrada.' };
        }
        const erro = await shell.openPath(resolvida.contexto);
        return erro ? { ok: false, erro } : { ok: true };
    });
}

const temInstanciaUnica = app.requestSingleInstanceLock();

if (!temInstanciaUnica) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (!janela) {
            return;
        }
        if (janela.isMinimized()) {
            janela.restore();
        }
        janela.focus();
    });

    app.whenReady().then(() => {
        registrarIpc();
        criarJanela();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                criarJanela();
            }
        });
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
}
