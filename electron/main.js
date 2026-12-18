'use strict';

const { app, BrowserWindow, dialog, ipcMain, nativeImage, Notification, screen, shell } = require('electron');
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
const preconfiguracoes = carregarModulo('../nucleo/preconfiguracoes');
const configuracaoProjeto = carregarModulo('../nucleo/configuracao-projeto');
const filaGit = carregarModulo('../nucleo/fila-git');
const versionamento = carregarModulo('../nucleo/versionamento');
const git = carregarModulo('../nucleo/git');
const configuracaoAgente = carregarModulo('../nucleo/configuracao-agente');
const coerenciaContexto = carregarModulo('../nucleo/coerencia-contexto');
const travaContexto = carregarModulo('../nucleo/trava-contexto');

app.setName('Gerenciador de Contexto');

/**
 * Nada fora da pasta do projeto (Dawison, 2026-12-15): quando o assunto
 * é o Gerenciador, o mundo é essa pasta — leitura e salvamento, tudo
 * ali dentro. Dados do app em `<projeto>/dados`; biblioteca de padrões
 * em `<projeto>/template/contexto/biblioteca-padroes`, dentro do
 * template completo (ela é a verdade, e é de lá que a instalação
 * puxa tudo). Empacotado, a "pasta do projeto" é a pasta do
 * executável.
 */
function pastaProjeto() {
    return app.isPackaged
        ? path.dirname(process.execPath)
        : path.join(__dirname, '..');
}

function dadosDir() {
    return path.join(pastaProjeto(), 'dados');
}

function pastaBiblioteca() {
    return path.join(pastaProjeto(), 'template', 'contexto', 'biblioteca-padroes');
}

try {
    fs.mkdirSync(dadosDir(), { recursive: true });
    app.setPath('userData', dadosDir());
} catch {
    // Sem permissão de escrita na pasta do projeto: o cache do Electron
    // cai no padrão dele, mas os dados do app continuam na pasta do
    // projeto e o erro aparece na tela.
}

let janela = null;

/**
 * Estado da janela (1.9.0): posição, tamanho, monitor e maximizada
 * sobrevivem ao fechar e reabrir. Guardado em <dados>/janela.json.
 */
function caminhoEstadoJanela() {
    return path.join(dadosDir(), 'janela.json');
}

function lerEstadoJanela() {
    try {
        const estado = JSON.parse(fs.readFileSync(caminhoEstadoJanela(), 'utf8'));
        const numeros = ['x', 'y', 'width', 'height'].every(
            (campo) => Number.isFinite(estado[campo]),
        );
        if (!numeros || estado.width < 320 || estado.height < 240) {
            return null;
        }
        // O monitor guardado pode não existir mais: só restaura se a
        // janela cai (ao menos em parte) numa área de trabalho atual;
        // senão abre no padrão, nunca fora da tela.
        const visivel = screen.getAllDisplays().some((monitor) => {
            const area = monitor.workArea;
            return estado.x < area.x + area.width
                && estado.x + estado.width > area.x
                && estado.y < area.y + area.height
                && estado.y + estado.height > area.y;
        });
        return visivel ? estado : null;
    } catch {
        return null;
    }
}

function salvarEstadoJanela() {
    if (!janela || janela.isDestroyed()) {
        return;
    }
    try {
        const estado = { ...janela.getNormalBounds(), maximizada: janela.isMaximized() };
        fs.mkdirSync(dadosDir(), { recursive: true });
        fs.writeFileSync(caminhoEstadoJanela(), JSON.stringify(estado, null, 2) + '\n', 'utf8');
    } catch {
        // Sem permissão de escrita: a janela só não lembra a posição.
    }
}

function criarJanela() {
    const estadoJanela = lerEstadoJanela();
    janela = new BrowserWindow({
        width: estadoJanela ? estadoJanela.width : 1180,
        height: estadoJanela ? estadoJanela.height : 800,
        ...(estadoJanela ? { x: estadoJanela.x, y: estadoJanela.y } : {}),
        minWidth: 720,
        minHeight: 520,
        title: 'Gerenciador de Contexto',
        backgroundColor: '#292524',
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

    if (estadoJanela && estadoJanela.maximizada) {
        janela.maximize();
    }
    let temporizadorEstado = null;
    const agendarSalvarEstado = () => {
        clearTimeout(temporizadorEstado);
        temporizadorEstado = setTimeout(salvarEstadoJanela, 400);
    };
    janela.on('move', agendarSalvarEstado);
    janela.on('resize', agendarSalvarEstado);
    janela.on('maximize', agendarSalvarEstado);
    janela.on('unmaximize', agendarSalvarEstado);
    janela.on('close', salvarEstadoJanela);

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

    janela.on('focus', () => {
        if (seloAlertas > 0) {
            seloAlertas = 0;
            atualizarSeloBarraTarefas();
        }
        if (vigiaContexto) {
            vigiaContexto.conferirTodos();
        }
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

/* ---------- Selo de notificações (1.7.0; análise na 1.9.0) ---------- */

/**
 * Selo sobre o ícone do app na barra de tarefas do Windows
 * (`setOverlayIcon`); em outros sistemas, `app.setBadgeCount`.
 * Sem toast: o selo avisa sem interromper. Qualquer notificação
 * aparece aqui: tarefas do git esperando + pendências em análise.
 * Sem notificação, sem selo.
 */
let seloGit = 0;
let seloAnalise = 0;
let seloAlertas = 0; // alterações externas / com a trava ligada, até focar a janela

function definirSeloGit(quantidade) {
    seloGit = Number.isFinite(quantidade) ? Math.max(0, Math.floor(quantidade)) : 0;
    return atualizarSeloBarraTarefas();
}

function definirSeloAnalise(quantidade) {
    seloAnalise = Number.isFinite(quantidade) ? Math.max(0, Math.floor(quantidade)) : 0;
    return atualizarSeloBarraTarefas();
}

function atualizarSeloBarraTarefas() {
    const total = seloGit + seloAnalise + seloAlertas;
    try {
        if (typeof app.setBadgeCount === 'function') {
            app.setBadgeCount(total);
        }
    } catch {
        // Plataforma sem selo: segue sem.
    }
    if (!janela || process.platform !== 'win32') {
        return total;
    }
    try {
        if (total === 0) {
            janela.setOverlayIcon(null, '');
        } else {
            const partes = [];
            if (seloGit > 0) {
                partes.push(seloGit + (seloGit === 1
                    ? ' tarefa de git esperando' : ' tarefas de git esperando'));
            }
            if (seloAnalise > 0) {
                partes.push(seloAnalise + (seloAnalise === 1
                    ? ' pendência em análise' : ' pendências em análise'));
            }
            if (seloAlertas > 0) {
                partes.push(seloAlertas + (seloAlertas === 1
                    ? ' alteração de contexto para ver' : ' alterações de contexto para ver'));
            }
            const nome = total > 9 ? 'selo-9mais.png' : 'selo-' + total + '.png';
            const icone = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', nome));
            janela.setOverlayIcon(icone.isEmpty() ? null : icone, partes.join(', '));
        }
    } catch {
        // Selo é aviso, nunca motivo para derrubar o app.
    }
    return total;
}

/* Observação da fila do git do projeto aberto: quando o agente escreve
   no checkpoint, a tela recebe o aviso e o selo atualiza. */
let observadorFila = null;
let pastaObservada = null;

function observarFila(contextoDir) {
    const alvo = contextoDir ? path.resolve(contextoDir) : null;
    if (alvo === pastaObservada) {
        return;
    }
    if (observadorFila) {
        try { observadorFila.close(); } catch { /* já fechado */ }
        observadorFila = null;
    }
    pastaObservada = alvo;
    if (!alvo || !filaGit) {
        return;
    }
    let temporizador = null;
    try {
        observadorFila = fs.watch(alvo, (_evento, nomeArquivo) => {
            if (nomeArquivo && String(nomeArquivo) !== filaGit.NOME_ARQUIVO) {
                return;
            }
            clearTimeout(temporizador);
            temporizador = setTimeout(() => {
                try {
                    const { tarefas } = filaGit.lerFila(alvo);
                    definirSeloGit(filaGit.contarEsperando(tarefas));
                } catch {
                    // Fila ilegível no meio da escrita: a tela relê depois.
                }
                if (janela && !janela.isDestroyed()) {
                    janela.webContents.send('fila:alterada');
                }
            }, 250);
        });
    } catch {
        observadorFila = null;
    }
}

/** Transmissão da saída do terminal fake para a tela, pedaço a pedaço. */
function transmitirSaida(textoSaida) {
    if (janela && !janela.isDestroyed()) {
        janela.webContents.send('git:saida', textoSaida);
    }
}


/* ---------- Trava do contexto + vigia de alterações (2026-12-18) ---------- */

/**
 * Notificação do Windows + marcação na barra de tarefas para
 * alteração que NÃO veio da tela: a IA no checkpoint (abrir dia,
 * fechar dia, novas pendências, qualquer mudança) ou mudança com
 * a trava ligada. O que o Dawison faz na tela continua toast.
 * O selo de alertas limpa quando a janela ganha foco.
 */
function notificarAlteracaoContexto({ raiz, nome, tipo, resumo }) {
    seloAlertas += 1;
    atualizarSeloBarraTarefas();
    const titulo = tipo === 'trava'
        ? 'Contexto alterado com a trava ligada'
        : 'Contexto alterado fora do Gerenciador';
    const corpo = (nome || 'Projeto') + ': ' + (resumo || 'arquivos do contexto mudaram')
        + (tipo === 'trava'
            ? '. A trava estava ligada — confira o que mudou.'
            : '.');
    try {
        if (Notification && Notification.isSupported()) {
            const notificacao = new Notification({ title: titulo, body: corpo });
            notificacao.on('click', () => {
                if (janela && !janela.isDestroyed()) {
                    if (janela.isMinimized()) janela.restore();
                    janela.focus();
                }
            });
            notificacao.show();
        }
    } catch {
        // Notificação é aviso; o selo e o evento para a tela continuam.
    }
    if (janela && !janela.isDestroyed()) {
        janela.webContents.send('contexto:alterado', { raiz, nome, tipo, resumo });
    }
    if (tipo === 'trava') {
        // Arquivo forçado/novo com a trava ligada entra no segurador.
        atualizarSegurador();
    }
}

const vigiaContexto = travaContexto
    ? travaContexto.criarVigia({ dadosDir: dadosDir(), aoNotificar: notificarAlteracaoContexto })
    : null;


/**
 * Segurador da trava: processo PowerShell que mantém cada arquivo
 * travado aberto em FileShare.Read enquanto o Gerenciador está
 * aberto (ler liberado, escrever/apagar barrado para qualquer
 * processo — inclusive ferramenta Node com token de administrador,
 * que fura a ACL via backup semantics). Morre com o app; com o
 * app fechado valem somente leitura + ACL + snapshot.
 */
let processoSegurador = null;

function pararSegurador() {
    if (processoSegurador) {
        try { processoSegurador.kill(); } catch { /* já morreu */ }
        processoSegurador = null;
    }
}

function atualizarSegurador() {
    pararSegurador();
    if (!travaContexto || process.platform !== 'win32') {
        return;
    }
    let arquivos = [];
    try {
        arquivos = travaContexto.arquivosParaSegurar(dadosDir());
    } catch {
        return;
    }
    if (arquivos.length === 0) {
        return;
    }
    try {
        const caminhoScript = path.join(dadosDir(), 'segurador-trava.ps1');
        const caminhoLista = path.join(dadosDir(), 'segurador-trava.json');
        fs.mkdirSync(dadosDir(), { recursive: true });
        fs.writeFileSync(caminhoScript, travaContexto.textoSegurador(), 'utf8');
        fs.writeFileSync(
            caminhoLista,
            JSON.stringify({ pai: process.pid, arquivos }, null, 2) + '\n',
            'utf8',
        );
        const { spawn } = require('node:child_process');
        processoSegurador = spawn(
            'powershell.exe',
            ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', caminhoScript, caminhoLista],
            { windowsHide: true, stdio: 'ignore' },
        );
        processoSegurador.on('error', () => { processoSegurador = null; });
        processoSegurador.on('exit', () => { processoSegurador = null; });
    } catch {
        // Sem segurador valem somente leitura + ACL + vigia.
        processoSegurador = null;
    }
}

/** Vigia todos os projetos salvos e todos os travados. */
function vigiarProjetosConhecidos() {
    if (!vigiaContexto) {
        return;
    }
    try {
        if (projetos && typeof projetos.carregarProjetos === 'function') {
            for (const projeto of projetos.carregarProjetos(dadosDir()).projetos) {
                vigiaContexto.vigiar(projeto.caminho, projeto.nome);
            }
        }
    } catch {
        // Lista ilegível: o projeto aberto entra no vigia ao ler.
    }
    try {
        const estado = travaContexto.carregarTravas(dadosDir());
        for (const registro of Object.values(estado.projetos)) {
            if (registro && registro.travado && registro.raiz) {
                vigiaContexto.vigiar(registro.raiz, registro.nome);
            }
        }
    } catch {
        // Estado da trava ilegível aparece ao abrir o projeto.
    }
}

/**
 * Abertura do Gerenciador: reverifica e reaplica a trava de cada
 * projeto travado (o fechamento físico persiste no disco, mas um
 * arquivo recriado por fora nasce aberto) e notifica o que mudou
 * enquanto o app estava fechado, pelo snapshot guardado ao travar.
 */
function reverificarTravasNaAbertura() {
    if (!travaContexto) {
        return;
    }
    let relatorio = [];
    try {
        relatorio = travaContexto.reaplicarTravas(dadosDir());
    } catch {
        return;
    }
    for (const item of relatorio) {
        if (item.diferencas && item.diferencas.total > 0) {
            notificarAlteracaoContexto({
                raiz: item.raiz,
                nome: item.nome,
                tipo: 'trava',
                resumo: travaContexto.resumirDiferencas(item.diferencas),
            });
        }
    }
    vigiarProjetosConhecidos();
    atualizarSegurador();
}

/* Canais que gravam no contexto do projeto. Com a trava ligada,
   o próprio Gerenciador também não grava: devolve erro claro
   pedindo para destravar. Sem trava, a gravação é marcada como
   própria para o vigia não notificar o que veio da tela. */
const CANAIS_GRAVAM_CONTEXTO = new Set([
    'painel:alterarStatus', 'painel:instalarContexto', 'painel:adicionarLog',
    'painel:criarPendencia', 'painel:editarPendencia', 'painel:adicionarAnotacao',
    'painel:capturarAnotacoes', 'painel:adicionarDecisao', 'painel:editarDecisao',
    'painel:excluirDecisao', 'painel:adicionarArmadilha', 'painel:editarStatusTela',
    'painel:editarSecao', 'painel:abrirDia', 'painel:encerrarDia',
    'painel:editarSessao', 'painel:aplicarPadrao', 'painel:salvarConfiguracaoProjeto',
    'painel:agenteAplicar', 'painel:gitExecutar', 'painel:gitPublicarTarefa',
    'painel:gitAplicarVersaoTarefa', 'painel:gitExcluirTarefa',
]);

function pastaAlvoDoPedido(entrada) {
    if (typeof entrada === 'string') {
        return entrada;
    }
    if (entrada && typeof entrada === 'object') {
        return entrada.pasta || entrada.caminho || entrada.projeto || entrada.destino || '';
    }
    return '';
}

function contextoTravado(pasta) {
    if (!travaContexto || !pasta) {
        return false;
    }
    try {
        return travaContexto.estaTravado(dadosDir(), travaContexto.resolverRaiz(pasta));
    } catch {
        return false; // pasta inválida: o próprio canal devolve o erro dele
    }
}

/** Estado da trava para a tela, incluindo degradação: itens onde
 * a ACE de negação não pôde ser aplicada (dono Administradores). */
function estadoTravaParaTela(pasta) {
    if (!travaContexto || !pasta) {
        return { travado: false, semNegacao: [] };
    }
    try {
        const registro = travaContexto.registroDoProjeto(
            dadosDir(),
            travaContexto.resolverRaiz(pasta),
        );
        if (!registro || !registro.travado) {
            return { travado: false, semNegacao: [] };
        }
        return {
            travado: true,
            semNegacao: Array.isArray(registro.semNegacao) ? registro.semNegacao : [],
        };
    } catch {
        return { travado: false, semNegacao: [] };
    }
}

function registrarIpc() {
    // Envolve todo canal: trava ligada barra gravação do próprio
    // Gerenciador; gravação da tela é marcada como própria para o
    // vigia suprimir a notificação (toast já avisa na tela).
    const handleOriginal = ipcMain.handle.bind(ipcMain);
    ipcMain.handle = (canal, manipulador) => handleOriginal(canal, async (evento, entrada) => {
        const pastaAlvo = pastaAlvoDoPedido(entrada);
        const gravaContexto = CANAIS_GRAVAM_CONTEXTO.has(canal);
        if (gravaContexto && contextoTravado(pastaAlvo)) {
            return {
                ok: false,
                erro: 'O contexto deste projeto está travado (somente leitura). '
                    + 'Destrave no botão da barra lateral para gravar.',
            };
        }
        if (gravaContexto && vigiaContexto && pastaAlvo) {
            vigiaContexto.marcarGravacaoPropria(pastaAlvo);
        }
        try {
            return await manipulador(evento, entrada);
        } finally {
            if (gravaContexto && vigiaContexto && pastaAlvo) {
                vigiaContexto.ressincronizar(pastaAlvo);
            }
            if (canal === 'painel:salvarProjeto' || canal === 'painel:adicionarProjeto'
                || canal === 'painel:removerProjeto') {
                vigiarProjetosConhecidos();
            }
        }
    });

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
            // A raiz do projeto, não a pasta do contexto: lerContextoCompleto
            // resolve de novo e `dados.raiz` precisa ser a raiz (1.7.0: a
            // área do git e a configuração trabalham na raiz).
            const dados = leitor.lerContextoCompleto(resolvida.raiz);
            dados.lidoEm = leitor.agora();
            if (vigiaContexto) {
                vigiaContexto.vigiar(resolvida.raiz);
            }
            dados.trava = estadoTravaParaTela(resolvida.raiz);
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
            // A configuração é lida ANTES de instalar: o modo do agente
            // decide qual AGENTS do template nasce no projeto e se a
            // fila entra. Sem configuração salva, valem os padrões
            // (Automático).
            const configuracao = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), raiz);
            const instalacao = modelo.instalarContexto(raiz, {
                modoAgente: configuracao.modoAgente,
            });
            // Instalação limpa completa (1.9.0): reaplica a configuração
            // salva do projeto logo em seguida (tipo/estágio nos blocos
            // de git, cabeçalho da fila e mapa coerentes).
            let coerencia = null;
            try {
                const preconfiguracao = preconfiguracoes.lerPreconfiguracao(configuracao.tipo);
                coerencia = coerenciaContexto.aplicarCoerencia(raiz, configuracao, preconfiguracao);
            } catch (erroCoerencia) {
                return {
                    ok: false,
                    erro: 'Contexto instalado, mas não consegui aplicar a '
                        + 'configuração do projeto: ' + erroCoerencia.message,
                };
            }
            return { ok: true, dados: { ...instalacao, coerencia } };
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

    /* ---------- Biblioteca de padrões (template/contexto/biblioteca-padroes/) ---------- */

    ipcMain.handle('painel:listarPadroes', () => {
        try {
            const erroFuncao = erroFuncaoAusente(padroes, 'listarPadroes');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            return { ok: true, dados: padroes.listarPadroes(pastaBiblioteca()) };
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
            return { ok: true, dados: padroes.lerPadrao(pastaBiblioteca(), texto(nome)) };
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
                dados: padroes.criarPadrao(pastaBiblioteca(), texto(pedido.nome), texto(pedido.conteudo)),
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
            padroes.excluirPadrao(pastaBiblioteca(), texto(nome));
            return { ok: true, dados: padroes.listarPadroes(pastaBiblioteca()) };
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
                dados: padroes.renomearPadrao(pastaBiblioteca(), texto(pedido.de), texto(pedido.para)),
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
            return { ok: true, dados: padroes.copiarPadrao(pastaBiblioteca(), texto(nome)) };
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
                    pastaBiblioteca(), texto(pedido.padrao), texto(pedido.secao), texto(pedido.texto),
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
                    pastaBiblioteca(), texto(pedido.padrao), texto(pedido.secao), pedido.indice, texto(pedido.texto),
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
                    pastaBiblioteca(), texto(pedido.padrao), texto(pedido.secao), pedido.indice,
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
                    pastaBiblioteca(), texto(pedido.padrao), texto(pedido.secao),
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
                    pastaBiblioteca(), texto(pedido.padrao), texto(pedido.projeto),
                    { confirmacaoHumana: true, revisaoEsperada: revisaoDe(pedido) },
                ),
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    /* ---------- Configuração do projeto e área do git (1.7.0) ---------- */

    ipcMain.handle('painel:configuracaoProjeto', (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoProjeto, 'lerConfiguracaoProjeto')
                || erroFuncaoAusente(preconfiguracoes, 'listarPreconfiguracoes');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const caminho = texto(pasta).trim();
            const { tipos, erros } = preconfiguracoes.listarPreconfiguracoes();
            return {
                ok: true,
                dados: {
                    tipos,
                    errosPreconfiguracao: erros,
                    estagios: preconfiguracoes.ESTAGIOS.map((id) => ({
                        id, nome: preconfiguracoes.ROTULO_ESTAGIO[id],
                    })),
                    operacoes: preconfiguracoes.OPERACOES,
                    modosAgente: preconfiguracoes.MODOS_AGENTE.map((id) => ({
                        id, nome: preconfiguracoes.ROTULO_MODO_AGENTE[id],
                    })),
                    configuracao: caminho
                        ? configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), caminho)
                        : null,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    /**
     * Adicionar projeto (1.8.1): só cadastra nome, pasta e tipo no
     * Gerenciador. NUNCA escreve no AGENTS.md do projeto — o AGENTS
     * entra inteiro na instalação do contexto, e os trechos de git
     * (Permissões e checkpoint) só são aplicados ao salvar a
     * configuração com um AGENTS já existente.
     */
    ipcMain.handle('painel:adicionarProjeto', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoProjeto, 'salvarConfiguracaoProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const caminho = texto(pedido.caminho).trim();
            const nome = texto(pedido.nome).trim();
            if (!caminho) {
                return { ok: false, erro: 'Escolha a pasta do projeto.' };
            }
            const existente = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), caminho);
            const configuracao = configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir(), caminho, {
                ...existente,
                tipo: texto(pedido.tipo) || existente.tipo,
            });
            if (projetos && typeof projetos.adicionarProjeto === 'function') {
                projetos.adicionarProjeto(dadosDir(), nome || path.basename(caminho), caminho);
            }
            return {
                ok: true,
                dados: {
                    configuracao,
                    projetos: projetos ? projetos.carregarProjetos(dadosDir()) : null,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });


    /**
     * Configuração proposta a partir do pedido da tela, sobre a salva:
     * campo ausente mantém o valor atual (salvar o projeto não reseta o
     * modo do agente, e vice-versa).
     */
    function configuracaoProposta(caminho, pedido) {
        const existente = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), caminho);
        const proposta = { ...existente };
        if (texto(pedido.tipo)) proposta.tipo = texto(pedido.tipo);
        if (texto(pedido.estagio)) proposta.estagio = texto(pedido.estagio);
        if (texto(pedido.modoAgente)) proposta.modoAgente = texto(pedido.modoAgente);
        if (Array.isArray(pedido.comandosSalvos)) {
            proposta.comandosSalvos = pedido.comandosSalvos;
        }
        return configuracaoProjeto.normalizarConfiguracao(
            proposta, preconfiguracoes.lerPreconfiguracao(proposta.tipo),
        );
    }

    /**
     * Prévia da coerência (1.8.2): o que salvar/aplicar a configuração
     * criaria, apagaria e editaria no contexto inteiro — para o modal
     * de aviso mostrar a lista completa antes de qualquer escrita.
     */
    ipcMain.handle('painel:configuracaoPrevia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(coerenciaContexto, 'planejarCoerencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const caminho = texto(pedido.caminho).trim();
            if (!caminho) {
                return { ok: false, erro: 'Escolha a pasta do projeto.' };
            }
            const configuracao = configuracaoProposta(caminho, pedido);
            const plano = coerenciaContexto.planejarCoerencia(
                caminho, configuracao, preconfiguracoes.lerPreconfiguracao(configuracao.tipo),
            );
            return { ok: true, dados: { configuracao, plano } };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:salvarConfiguracaoProjeto', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoProjeto, 'salvarConfiguracaoProjeto')
                || erroFuncaoAusente(coerenciaContexto, 'aplicarCoerencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const caminho = texto(pedido.caminho).trim();
            const nome = texto(pedido.nome).trim();
            if (!caminho) {
                return { ok: false, erro: 'Escolha a pasta do projeto.' };
            }
            const proposta = configuracaoProposta(caminho, pedido);
            const preconfiguracao = preconfiguracoes.lerPreconfiguracao(proposta.tipo);
            // Coerência primeiro: com tarefa esperando na fila, voltar
            // para Automático é bloqueado ANTES de salvar qualquer coisa.
            const plano = coerenciaContexto.planejarCoerencia(caminho, proposta, preconfiguracao);
            if (plano.bloqueado) {
                return { ok: false, erro: plano.motivoBloqueio };
            }
            const configuracao = configuracaoProjeto.salvarConfiguracaoProjeto(
                dadosDir(), caminho, proposta,
            );
            // A configuração adapta o contexto inteiro (AGENTS, mapa e
            // fila), sem seção separada. Sem AGENTS, nada é
            // criado para ele: `agents.aplicada` vem false e a tela
            // avisa de forma discreta, sem erro bloqueante.
            let coerencia = null;
            try {
                coerencia = coerenciaContexto.aplicarCoerencia(caminho, configuracao, preconfiguracao);
            } catch (erroCoerencia) {
                return {
                    ok: false,
                    erro: 'Configuração salva, mas não consegui adaptar o contexto: '
                        + erroCoerencia.message,
                };
            }
            if (projetos && typeof projetos.adicionarProjeto === 'function') {
                projetos.adicionarProjeto(dadosDir(), nome || path.basename(caminho), caminho);
            }
            return {
                ok: true,
                dados: {
                    configuracao,
                    agents: coerencia.agents,
                    coerencia,
                    projetos: projetos ? projetos.carregarProjetos(dadosDir()) : null,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    /* ---------- Configuração do agente (1.8.0): editar o AGENTS.md
       seção por seção, com prévia antes de aplicar. A configuração
       padrão é a de hoje; nada muda sem o usuário editar e aplicar. */

    ipcMain.handle('painel:agenteConfiguracao', (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoAgente, 'lerAgents');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const caminho = texto(pasta).trim();
            if (!caminho) {
                return { ok: false, erro: 'Abra um projeto primeiro.' };
            }
            return { ok: true, dados: configuracaoAgente.lerAgents(caminho) };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:agentePrevia', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoAgente, 'lerAgents')
                || erroFuncaoAusente(configuracaoAgente, 'previaAlteracoes')
                || erroFuncaoAusente(coerenciaContexto, 'planejarCoerencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const caminho = texto(pedido.pasta).trim();
            const alteracoes = pedido.alteracoes && typeof pedido.alteracoes === 'object'
                ? pedido.alteracoes : {};
            const atual = configuracaoAgente.lerAgents(caminho);
            const previa = atual.existe
                ? configuracaoAgente.previaAlteracoes(atual.texto, alteracoes)
                : { mudou: false, novoTexto: atual.texto, diff: [], resumo: [] };
            const configuracao = configuracaoProposta(caminho, alteracoes);
            const plano = coerenciaContexto.planejarCoerencia(
                caminho, configuracao,
                preconfiguracoes.lerPreconfiguracao(configuracao.tipo),
                atual.existe ? previa.novoTexto : null,
            );
            const resumo = [...previa.resumo];
            if (alteracoes.modoAgente) {
                resumo.push('Modo de agente: '
                    + (preconfiguracoes.ROTULO_MODO_AGENTE[configuracao.modoAgente]
                        || configuracao.modoAgente) + '.');
            }
            resumo.push(...plano.mudancas);
            return {
                ok: true,
                dados: {
                    mudou: previa.mudou || plano.mudancas.length > 0
                        || Boolean(alteracoes.modoAgente),
                    diff: previa.diff,
                    resumo,
                    plano,
                    configuracao,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:agenteAplicar', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoAgente, 'aplicarAgents')
                || erroFuncaoAusente(coerenciaContexto, 'aplicarCoerencia');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const caminho = texto(pedido.pasta).trim();
            const alteracoes = pedido.alteracoes && typeof pedido.alteracoes === 'object'
                ? pedido.alteracoes : {};
            const configuracao = configuracaoProposta(caminho, alteracoes);
            const preconfiguracao = preconfiguracoes.lerPreconfiguracao(configuracao.tipo);
            // Bloqueio antes de escrever qualquer coisa (AGENTS incluído).
            const plano = coerenciaContexto.planejarCoerencia(caminho, configuracao, preconfiguracao);
            if (plano.bloqueado) {
                return { ok: false, erro: plano.motivoBloqueio };
            }
            const temEdicaoAgents = Boolean(
                (alteracoes.secoes && Object.keys(alteracoes.secoes).length)
                || alteracoes.novaSessao
                || (Array.isArray(alteracoes.renomearComandos) && alteracoes.renomearComandos.length)
                || (Array.isArray(alteracoes.novosComandos) && alteracoes.novosComandos.length),
            );
            let resultado = { mudou: false, resumo: [] };
            if (temEdicaoAgents) {
                resultado = configuracaoAgente.aplicarAgents(caminho, alteracoes);
            }
            if (alteracoes.modoAgente) {
                configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir(), caminho, configuracao);
            }
            const coerencia = coerenciaContexto.aplicarCoerencia(caminho, configuracao, preconfiguracao);
            return {
                ok: true,
                dados: { ...resultado, configuracao, coerencia },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitEstado', async (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'estadoGit')
                || erroFuncaoAusente(filaGit, 'lerFila');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const { resolvida, erro } = resolverContexto(pasta);
            if (erro) {
                return { ok: false, erro };
            }
            observarFila(resolvida.contexto);
            const configuracao = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), resolvida.raiz);
            const preconfiguracao = preconfiguracoes.lerPreconfiguracao(configuracao.tipo)
                || preconfiguracoes.lerPreconfiguracao('generico');
            const fila = filaGit.lerFila(resolvida.contexto);
            definirSeloGit(filaGit.contarEsperando(fila.tarefas));
            const estado = await git.estadoGit(resolvida.raiz);
            const versao = versionamento.lerVersaoProjeto(resolvida.raiz, preconfiguracao);
            const sugestao = estado.ehRepositorio
                ? versionamento.sugerirVersao(
                    versao.atual || '0.0.0', estado.mensagensDesdeTag || [], configuracao.estagio,
                )
                : null;
            const tarefaVersao = fila.tarefas.find((tarefa) => tarefa.tipo === 'versao');
            return {
                ok: true,
                dados: {
                    raiz: resolvida.raiz,
                    contexto: resolvida.contexto,
                    configuracao,
                    preconfiguracao,
                    fila: fila.tarefas,
                    filaExiste: fila.existe,
                    estado,
                    versao,
                    sugestao,
                    proximaVersao: tarefaVersao
                        ? { versao: tarefaVersao.versaoSugerida, motivo: tarefaVersao.motivo, daFila: true }
                        : (sugestao ? { versao: sugestao.versao, motivo: sugestao.motivo, daFila: false } : null),
                    arvore: git.arvoreParaTela(),
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitMontarComando', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'montarDaArvore');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const montado = git.montarDaArvore(
                texto(pedido.categoria), texto(pedido.comando), texto(pedido.variacao),
                pedido.campos && typeof pedido.campos === 'object' ? pedido.campos : {},
            );
            return {
                ok: true,
                dados: { ...montado, destrutivo: git.ehDestrutivo(montado.texto) },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitExecutar', async (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'executarPassos');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            let passos;
            if (Array.isArray(pedido.passos) && pedido.passos.length) {
                passos = pedido.passos
                    .filter((passo) => passo && (Array.isArray(passo.argv) || typeof passo.texto === 'string'))
                    .map((passo) => (Array.isArray(passo.argv)
                        ? { argv: passo.argv.map((item) => String(item)) }
                        : { texto: String(passo.texto) }));
            } else if (texto(pedido.texto).trim()) {
                passos = [{ texto: texto(pedido.texto).trim() }];
            } else {
                return { ok: false, erro: 'Nenhum comando para executar.' };
            }
            const textoComando = git.textoDosPassos(passos);
            if (git.ehDestrutivo(textoComando) && pedido.confirmacaoHumana !== true) {
                return {
                    ok: false,
                    erro: 'Comando destrutivo exige confirmação humana.',
                    destrutivo: true,
                };
            }
            const resultado = await git.executarPassos(resolvida.raiz, passos, {
                aoReceberSaida: transmitirSaida,
            });
            return { ok: resultado.ok, dados: resultado, erro: resultado.erro };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitPublicarTarefa', async (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'publicarTarefa');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const resultado = await git.publicarTarefa(
                resolvida.raiz, resolvida.contexto, texto(pedido.id),
                {
                    mensagem: typeof pedido.mensagem === 'string' ? pedido.mensagem : undefined,
                    aoReceberSaida: transmitirSaida,
                },
            );
            definirSeloGit(filaGit.contarEsperando(filaGit.lerFila(resolvida.contexto).tarefas));
            return { ok: resultado.ok, dados: resultado, erro: resultado.erro };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitAplicarVersaoTarefa', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'aplicarTarefaVersao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const configuracao = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), resolvida.raiz);
            const preconfiguracao = preconfiguracoes.lerPreconfiguracao(configuracao.tipo)
                || preconfiguracoes.lerPreconfiguracao('generico');
            const resultado = git.aplicarTarefaVersao(
                resolvida.raiz, resolvida.contexto, texto(pedido.id),
                preconfiguracao, texto(pedido.versao),
            );
            definirSeloGit(filaGit.contarEsperando(filaGit.lerFila(resolvida.contexto).tarefas));
            return { ok: resultado.ok, dados: resultado, erro: resultado.erro };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitExcluirTarefa', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(filaGit, 'removerTarefa');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const id = texto(pedido.id);
            const removeu = filaGit.removerTarefa(resolvida.contexto, id);
            const aviso = removeu
                ? gravador.registrarRastroUsuarioGerenciador(
                    resolvida.contexto,
                    'Tarefa de git ' + id + ' excluída pelo usuário no Gerenciador.',
                )
                : null;
            definirSeloGit(filaGit.contarEsperando(filaGit.lerFila(resolvida.contexto).tarefas));
            return { ok: true, dados: { removeu, aviso } };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitDiff', async (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'diffGit');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const resultado = await git.diffGit(resolvida.raiz, {
                commit: texto(pedido.commit) || null,
                arquivos: Array.isArray(pedido.arquivos)
                    ? pedido.arquivos.map((item) => String(item))
                    : null,
            });
            return { ok: resultado.ok, dados: resultado, erro: resultado.erro };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitCommitsVersao', async (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'commitsDaVersao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const commits = await git.commitsDaVersao(
                resolvida.raiz, texto(pedido.tag), texto(pedido.tagAnterior) || null,
            );
            return { ok: true, dados: { commits } };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitSequenciaVersao', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(git, 'sequenciaVersao');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const configuracao = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), resolvida.raiz);
            const preconfiguracao = preconfiguracoes.lerPreconfiguracao(configuracao.tipo)
                || preconfiguracoes.lerPreconfiguracao('generico');
            const passos = git.sequenciaVersao(preconfiguracao, texto(pedido.versao));
            return {
                ok: true,
                dados: {
                    passos,
                    texto: git.textoDosPassos(passos.filter((passo) => passo.argv)),
                    configuracao,
                    preconfiguracao,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitSalvarComando', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoProjeto, 'salvarConfiguracaoProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const atual = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), resolvida.raiz);
            const nome = texto(pedido.nome).trim();
            const comando = texto(pedido.comando).trim();
            if (!nome || !comando) {
                return { ok: false, erro: 'Informe o nome e o comando.' };
            }
            atual.comandosSalvos = atual.comandosSalvos.filter((item) => item.nome !== nome);
            atual.comandosSalvos.push({ nome, comando });
            const salva = configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir(), resolvida.raiz, atual);
            return { ok: true, dados: { comandosSalvos: salva.comandosSalvos } };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitExcluirComandoSalvo', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(configuracaoProjeto, 'salvarConfiguracaoProjeto');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const { resolvida, erro } = resolverContexto(pedido.pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const atual = configuracaoProjeto.lerConfiguracaoProjeto(dadosDir(), resolvida.raiz);
            atual.comandosSalvos = atual.comandosSalvos.filter((item) => item.nome !== texto(pedido.nome).trim());
            const salva = configuracaoProjeto.salvarConfiguracaoProjeto(dadosDir(), resolvida.raiz, atual);
            return { ok: true, dados: { comandosSalvos: salva.comandosSalvos } };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:gitAbrirTerminalExterno', async (_evento, pasta) => {
        try {
            const { resolvida, erro } = resolverContexto(pasta);
            if (erro) {
                return { ok: false, erro };
            }
            const { spawn } = require('node:child_process');
            if (process.platform === 'win32') {
                // Git Bash se existir; senão o cmd na pasta do projeto.
                const candidatos = [
                    'C:\\Program Files\\Git\\git-bash.exe',
                    'C:\\Program Files (x86)\\Git\\git-bash.exe',
                ];
                const gitBash = candidatos.find((candidato) => fs.existsSync(candidato));
                if (gitBash) {
                    spawn(gitBash, ['--cd=' + resolvida.raiz], { detached: true, stdio: 'ignore' }).unref();
                } else {
                    spawn('cmd.exe', ['/K'], { cwd: resolvida.raiz, detached: true, stdio: 'ignore' }).unref();
                }
            } else if (process.platform === 'darwin') {
                spawn('open', ['-a', 'Terminal', resolvida.raiz], { detached: true, stdio: 'ignore' }).unref();
            } else {
                spawn('x-terminal-emulator', [], { cwd: resolvida.raiz, detached: true, stdio: 'ignore' }).unref();
            }
            return { ok: true, dados: {} };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });


    /* ---------- Trava manual do contexto (2026-12-18) ---------- */

    ipcMain.handle('painel:travaEstado', (_evento, pasta) => {
        try {
            const erroFuncao = erroFuncaoAusente(travaContexto, 'verificarTravado');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const verificacao = travaContexto.verificarTravado(dadosDir(), texto(pasta));
            return {
                ok: true,
                dados: {
                    raiz: verificacao.raiz,
                    travado: verificacao.travado,
                    travadoEm: verificacao.registro ? verificacao.registro.travadoEm : null,
                    semNegacao: verificacao.semNegacao || [],
                    diferencas: verificacao.diferencas,
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:travaDefinir', (_evento, entrada) => {
        try {
            const erroFuncao = erroFuncaoAusente(travaContexto, 'travar')
                || erroFuncaoAusente(travaContexto, 'destravar');
            if (erroFuncao) {
                return { ok: false, erro: erroFuncao };
            }
            const pedido = pedidoObj(entrada);
            const pasta = texto(pedido.pasta).trim();
            if (!pasta) {
                return { ok: false, erro: 'Abra um projeto primeiro.' };
            }
            if (pedido.travar !== true) {
                // Solta os arquivos antes de abrir a trava, senão o
                // próprio segurador barra a restauração.
                pararSegurador();
            }
            const resultado = pedido.travar === true
                ? travaContexto.travar(dadosDir(), pasta, { nome: texto(pedido.nome) || undefined })
                : travaContexto.destravar(dadosDir(), pasta);
            atualizarSegurador();
            if (vigiaContexto) {
                vigiaContexto.vigiar(resultado.raiz, texto(pedido.nome) || undefined);
                vigiaContexto.ressincronizar(resultado.raiz);
            }
            return {
                ok: true,
                dados: {
                    raiz: resultado.raiz,
                    travado: resultado.travado,
                    semNegacao: resultado.semNegacao || [],
                },
            };
        } catch (erro) {
            return { ok: false, erro: erro.message };
        }
    });

    ipcMain.handle('painel:definirSeloAnalise', (_evento, quantidade) => {
        return { ok: true, dados: { quantidade: definirSeloAnalise(Number(quantidade)) } };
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
        criarJanela();
        reverificarTravasNaAbertura();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                criarJanela();
            }
        });
    });

    app.on('before-quit', () => {
        pararSegurador();
        if (vigiaContexto) {
            vigiaContexto.parar();
        }
    });

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit();
        }
    });
}
