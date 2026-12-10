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
const preferencias = carregarModulo('../nucleo/preferencias');
const modelo = carregarModulo('../nucleo/modelo');
const padroes = carregarModulo('../nucleo/padroes');
const atualizacao = carregarModulo('../nucleo/atualizacao');
const atualizador = carregarModulo('../electron/atualizador');

app.setName('Gerenciador de Contexto');

/**
 * Instalado: guarda os dados ao lado do executável, nunca em AppData.
 * Se a pasta for somente leitura, cai no userData padrão do Electron.
 */
if (app.isPackaged) {
    const base = path.dirname(process.execPath);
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

    if (atualizador && typeof atualizador.configurarAtualizador === 'function') {
        atualizador.configurarAtualizador(janela);
    }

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

    ipcMain.handle('painel:preferencias', () => {
        try {
            const erroFuncao = erroFuncaoAusente(preferencias, 'lerPreferencias');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            return { ok: true, dados: preferencias.lerPreferencias(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:salvarPreferencias', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(preferencias, 'salvarTema');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!pedido.tema || typeof pedido.tema !== 'object') {
                return { ok: false, erro: 'Informe o tema.' };
            }
            return { ok: true, dados: preferencias.salvarTema(dadosDir(), pedido.tema) };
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
            // dadosDir() vai junto: a instalação semeia e copia o padrão base
            // da biblioteca para o padroes-projeto.md do projeto novo.
            return { ok: true, dados: modelo.instalarContexto(raiz, dadosDir()) };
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
                // só envia confirmacaoHumana:true depois da confirmação em modal).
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
                    resolvida.contexto, texto(pedido.texto), secao,
                    {
                        revisaoEsperada: revisaoDe(pedido),
                        proposta: pedido.proposta === true,
                    },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarDecisao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'editarDecisao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.id).trim() || !texto(pedido.texto).trim()) {
                return { ok: false, erro: 'Informe o ID e o texto da decisão.' };
            }
            return {
                ok: true,
                dados: gravador.editarDecisao(
                    resolvida.contexto, texto(pedido.id), texto(pedido.texto),
                    { revisaoEsperada: revisaoDe(pedido) },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:excluirDecisao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'excluirDecisao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.id).trim()) {
                return { ok: false, erro: 'Informe o ID da decisão.' };
            }
            return {
                ok: true,
                dados: gravador.excluirDecisao(
                    resolvida.contexto, texto(pedido.id),
                    { revisaoEsperada: revisaoDe(pedido) },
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

    ipcMain.handle('painel:editarSecao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'editarSecao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            if (!texto(pedido.arquivo).trim() || !texto(pedido.secao).trim()
                || !Array.isArray(pedido.entradas)) {
                return { ok: false, erro: 'Informe o arquivo, a seção e as entradas.' };
            }
            return {
                ok: true,
                dados: gravador.editarSecao(
                    resolvida.contexto, texto(pedido.arquivo), texto(pedido.secao),
                    {
                        tituloNovo: pedido.tituloNovo === undefined ? undefined : texto(pedido.tituloNovo),
                        entradas: pedido.entradas.map((item) => texto(item)),
                    },
                    { revisaoEsperada: revisaoDe(pedido) },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:abrirDia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'abrirDia');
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
                dados: gravador.abrirDia(
                    resolvida.contexto,
                    {
                        confirmacaoHumana: pedido.confirmacaoHumana === true,
                        revisaoEsperada: revisaoDe(pedido),
                    },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:encerrarDia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'encerrarDia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            // A tela só envia confirmacaoHumana:true depois da confirmação em modal.
            if (pedido.confirmacaoHumana !== true) {
                return { ok: false, erro: 'Encerrar o dia exige confirmação humana.' };
            }
            return {
                ok: true,
                dados: gravador.encerrarDia(
                    resolvida.contexto,
                    {
                        confirmacaoHumana: true,
                        revisaoEsperada: revisaoDe(pedido),
                        revisaoLog: pedido.revisaoLog && typeof pedido.revisaoLog === 'object'
                            ? pedido.revisaoLog
                            : null,
                    },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarSessao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(gravador, 'editarSessao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const campos = {};
            for (const chave of ['ultima_atualizacao', 'dia_de_trabalho', 'jornada_iniciada_em', 'status_dia']) {
                if (pedido[chave] !== undefined) {
                    campos[chave] = pedido[chave] === null ? null : texto(pedido[chave]);
                }
            }
            if (Object.keys(campos).length === 0) {
                return { ok: false, erro: 'Informe ao menos um campo da sessão.' };
            }
            return {
                ok: true,
                dados: gravador.editarSessao(resolvida.contexto, campos, revisaoDe(pedido)),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:versao', () => app.getVersion());

    /* ---------- Sobre e atualização automática (GitHub) ---------- */

    ipcMain.handle('painel:sobre', () => {
        try {
            const erroFuncao = erroFuncaoAusente(atualizacao, 'lerChangelog');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            return {
                ok: true,
                dados: {
                    versao: app.getVersion(),
                    changelog: atualizacao.lerChangelog(),
                    empacotado: app.isPackaged,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:verificarAtualizacao', async () => {
        try {
            const erroFuncao = erroFuncaoAusente(atualizador, 'verificarAtualizacao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            return { ok: true, dados: await atualizador.verificarAtualizacao() };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:instalarAtualizacao', () => {
        try {
            const erroFuncao = erroFuncaoAusente(atualizador, 'instalarAtualizacao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            atualizador.instalarAtualizacao();
            return { ok: true, dados: {} };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    /* ---------- Biblioteca de padrões (dados/padroes/) ---------- */

    ipcMain.handle('painel:listarPadroes', () => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'listarPadroes');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            // Instalação limpa começa com a biblioteca vazia: semeia o padrão
            // base antes de listar, para a aba nunca abrir vazia. Nunca
            // sobrescreve o arquivo do padrão base existente; falha de semeadura não
            // impede a listagem.
            if (padroes && typeof padroes.semearPadraoBase === 'function') {
                try {
                    padroes.semearPadraoBase(dadosDir());
                } catch {
                    // Segue listando mesmo sem a semente.
                }
            }
            return { ok: true, dados: padroes.listarPadroes(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:lerPadrao', (_evento, nome) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'lerPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            if (!texto(nome).trim()) {
                return { ok: false, erro: 'Informe o nome do padrão.' };
            }
            return { ok: true, dados: padroes.lerPadrao(dadosDir(), texto(nome)) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:criarPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'criarPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.nome).trim()) {
                return { ok: false, erro: 'Informe o nome do padrão.' };
            }
            return {
                ok: true,
                dados: padroes.criarPadrao(dadosDir(), texto(pedido.nome), texto(pedido.conteudo)),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:excluirPadrao', (_evento, nome) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'excluirPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            if (!texto(nome).trim()) {
                return { ok: false, erro: 'Informe o nome do padrão.' };
            }
            padroes.excluirPadrao(dadosDir(), texto(nome));
            return { ok: true, dados: padroes.listarPadroes(dadosDir()) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:renomearPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'renomearPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.de).trim() || !texto(pedido.para).trim()) {
                return { ok: false, erro: 'Informe o nome atual e o nome novo do padrão.' };
            }
            return {
                ok: true,
                dados: padroes.renomearPadrao(dadosDir(), texto(pedido.de), texto(pedido.para)),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:copiarPadrao', (_evento, nome) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'copiarPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            if (!texto(nome).trim()) {
                return { ok: false, erro: 'Informe o nome do padrão.' };
            }
            return { ok: true, dados: padroes.copiarPadrao(dadosDir(), texto(nome)) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:adicionarItemPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'adicionarItemPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.padrao).trim() || !texto(pedido.secao).trim() || !texto(pedido.texto).trim()) {
                return { ok: false, erro: 'Informe o padrão, a seção e o item.' };
            }
            return {
                ok: true,
                dados: padroes.adicionarItemPadrao(
                    dadosDir(), texto(pedido.padrao), texto(pedido.secao), texto(pedido.texto),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarItemPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'editarItemPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.padrao).trim() || !texto(pedido.secao).trim() || !texto(pedido.texto).trim()) {
                return { ok: false, erro: 'Informe o padrão, a seção e o item.' };
            }
            return {
                ok: true,
                dados: padroes.editarItemPadrao(
                    dadosDir(), texto(pedido.padrao), texto(pedido.secao), pedido.indice, texto(pedido.texto),
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:excluirItemPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'excluirItemPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.padrao).trim() || !texto(pedido.secao).trim()) {
                return { ok: false, erro: 'Informe o padrão e a seção.' };
            }
            return {
                ok: true,
                dados: padroes.excluirItemPadrao(
                    dadosDir(), texto(pedido.padrao), texto(pedido.secao), pedido.indice,
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:editarSecaoPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'editarSecaoPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.padrao).trim() || !texto(pedido.secao).trim()
                || !Array.isArray(pedido.entradas)) {
                return { ok: false, erro: 'Informe o padrão, a seção e as entradas.' };
            }
            return {
                ok: true,
                dados: padroes.editarSecaoPadrao(
                    dadosDir(), texto(pedido.padrao), texto(pedido.secao),
                    {
                        tituloNovo: pedido.tituloNovo === undefined ? undefined : texto(pedido.tituloNovo),
                        entradas: pedido.entradas.map((entrada) => texto(entrada)),
                    },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:referenciasPadroes', (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'referenciasPadroesProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const { resolvida, erro } = resolverContexto(pasta);
            if (erro) {
                return { ok: false, erro };
            }
            return { ok: true, dados: padroes.referenciasPadroesProjeto(resolvida.contexto) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:aplicarPadrao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'aplicarPadrao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            if (!texto(pedido.padrao).trim() || !texto(pedido.projeto).trim()) {
                return { ok: false, erro: 'Informe o padrão e o projeto.' };
            }
            // A tela só envia confirmacaoHumana:true depois da confirmação em modal.
            if (pedido.confirmacaoHumana !== true) {
                return { ok: false, erro: 'Aplicar um padrão ao projeto exige confirmação humana.' };
            }
            return {
                ok: true,
                dados: padroes.aplicarPadrao(
                    dadosDir(), texto(pedido.padrao), texto(pedido.projeto),
                    { confirmacaoHumana: true, revisaoEsperada: revisaoDe(pedido) },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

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
        // Primeira execução (ou biblioteca apagada): semeia o padrão base em
        // dados/padroes/ sem sobrescrever nada. Falha aqui nunca impede o app
        // de abrir.
        if (padroes && typeof padroes.semearPadraoBase === 'function') {
            try {
                padroes.semearPadraoBase(dadosDir());
            } catch {
                // Segue sem a semente; a aba Padrões lista o que houver.
            }
        }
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
