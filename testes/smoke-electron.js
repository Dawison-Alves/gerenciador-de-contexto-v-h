'use strict';

/**
 * Teste de fumaça do app Electron, sem dependências extras.
 * Abre o app com depuração remota, chama o IPC pela própria tela e confere
 * o resultado. O app é fechado no final.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const ALVO = path.join(RAIZ, 'testes', 'fixtures', 'projeto');
const PACOTE = require('../package.json');
const EXE = process.argv[2] ? path.resolve(process.argv[2]) : require('electron');
const EMPACOTADO = Boolean(process.argv[2]);
const PORTA = EMPACOTADO ? 9224 : 9223;
const CWD = EMPACOTADO ? path.dirname(EXE) : RAIZ;

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function alvoDaPagina(processo) {
    const inicio = Date.now();
    while (Date.now() - inicio < 120000) {
        if (processo.exitCode !== null) {
            throw new Error('O Electron encerrou antes de abrir a janela (código ' + processo.exitCode + ').');
        }
        try {
            const resposta = await fetch(`http://127.0.0.1:${PORTA}/json/list`);
            const alvos = await resposta.json();
            const pagina = alvos.find((alvo) => alvo.type === 'page'
                && alvo.webSocketDebuggerUrl
                && /index\.html/i.test(alvo.url));
            if (pagina) return pagina;
        } catch {
            // o app ainda está subindo (o portátil extrai antes de abrir)
        }
        await esperar(500);
    }
    throw new Error('O app não abriu a porta de depuração a tempo.');
}

function conectar(url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        ws.addEventListener('open', () => resolve(ws), { once: true });
        ws.addEventListener('error', () => reject(new Error('Falha ao conectar no app.')), { once: true });
    });
}

let proximoId = 0;

function enviar(ws, metodo, parametros) {
    return new Promise((resolve, reject) => {
        const id = ++proximoId;
        const ouvir = (evento) => {
            const mensagem = JSON.parse(evento.data);
            if (mensagem.id !== id) return;
            ws.removeEventListener('message', ouvir);
            if (mensagem.error) reject(new Error(mensagem.error.message));
            else resolve(mensagem.result);
        };
        ws.addEventListener('message', ouvir);
        ws.send(JSON.stringify({ id, method: metodo, params: parametros }));
    });
}

function encerrarArvore(processo) {
    return new Promise((resolve) => {
        if (process.platform === 'win32') {
            const tarefa = spawn('taskkill', ['/pid', String(processo.pid), '/f', '/t'], { stdio: 'ignore' });
            tarefa.on('exit', resolve);
            tarefa.on('error', resolve);
        } else {
            processo.kill('SIGTERM');
            resolve();
        }
    });
}

async function esperarPonte(ws) {
    const inicio = Date.now();
    while (Date.now() - inicio < 30000) {
        const avaliacao = await enviar(ws, 'Runtime.evaluate', {
            expression: `({
                pronto: typeof window.painel === 'object',
                url: location.href,
                estado: document.readyState,
            })`,
            returnByValue: true,
        });
        const valor = avaliacao.result.value;
        if (valor.pronto && valor.estado === 'complete') {
            return valor;
        }
        await esperar(300);
    }
    throw new Error('A ponte window.painel não apareceu na tela (preload não carregou).');
}

async function principal() {
    const pastaDados = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-smoke-'));
    const pastaProjeto = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-projeto-'));
    fs.cpSync(ALVO, pastaProjeto, { recursive: true });
    const argumentos = EMPACOTADO
        ? [`--remote-debugging-port=${PORTA}`, `--user-data-dir=${pastaDados}`]
        : ['.', `--remote-debugging-port=${PORTA}`, `--user-data-dir=${pastaDados}`];
    const processo = spawn(EXE, argumentos, { cwd: CWD, stdio: ['ignore', 'pipe', 'pipe'] });

    let saida = '';
    processo.stdout.on('data', (dado) => { saida += dado.toString(); });
    processo.stderr.on('data', (dado) => { saida += dado.toString(); });

    let ws = null;
    let falha = null;
    try {
        const pagina = await alvoDaPagina(processo);
        ws = await conectar(pagina.webSocketDebuggerUrl);
        await esperarPonte(ws);

        const expressao = `(async () => {
            await new Promise((pronto) => {
                if (document.readyState === 'complete') pronto();
                else window.addEventListener('load', pronto, { once: true });
            });
            const resposta = await window.painel.ler(${JSON.stringify(ALVO)});
            if (!resposta.ok) return { erro: resposta.erro };
            const versao = await window.painel.versao();
            const temporario = await window.painel.ler(${JSON.stringify(pastaProjeto)});
            if (!temporario.ok) return { erro: temporario.erro };
            const alteracao = await window.painel.alterarStatus(
                ${JSON.stringify(pastaProjeto)},
                'P-001',
                'concluido',
                temporario.dados.revisao
            );
            if (!alteracao.ok) return { erro: alteracao.erro };
            const depois = await window.painel.ler(${JSON.stringify(pastaProjeto)});
            if (!depois.ok) return { erro: depois.erro };
            const p001 = depois.dados.pendencias.ativas.find((item) => item.id === 'P-001')
                // Concluir move a linha para Concluídas (1.4.4): procurar lá também.
                || (depois.dados.pendencias.concluidas || []).find((item) => item.id === 'P-001')
                || (depois.dados.pendencias.descartadas || []).find((item) => item.id === 'P-001');
            return {
                titulo: document.title,
                ponte: typeof window.painel,
                versao,
                temRodape: Boolean(document.getElementById('versao')),
                contexto: resposta.dados.contexto,
                ativas: resposta.dados.pendencias.ativasCalculadas,
                dia: resposta.dados.estado.yaml.dia_de_trabalho,
                primeira: resposta.dados.pendencias.ativas[0] && resposta.dados.pendencias.ativas[0].id,
                alteracao: alteracao.dados.alterado,
                ativasDepois: depois.dados.pendencias.ativasCalculadas,
                statusP001: p001 ? p001.status : null,
                ativasDeclaradasDepois: depois.dados.pendencias.ativasDeclaradas,
            };
        })()`;

        const avaliacao = await enviar(ws, 'Runtime.evaluate', {
            expression: expressao,
            awaitPromise: true,
            returnByValue: true,
        });
        if (avaliacao.exceptionDetails) {
            throw new Error(avaliacao.exceptionDetails.text || 'Erro no renderer.');
        }
        const resultado = avaliacao.result.value;
        if (resultado.erro) {
            throw new Error(resultado.erro);
        }

        const esperado = {
            titulo: 'Gerenciador de Contexto',
            ponte: 'object',
            versao: PACOTE.version,
            temRodape: true,
            ativas: 3,
            dia: '2026-01-07',
            primeira: 'P-001',
            alteracao: true,
            ativasDepois: 2,
            statusP001: 'concluido',
            ativasDeclaradasDepois: 2,
        };
        for (const [chave, valor] of Object.entries(esperado)) {
            if (resultado[chave] !== valor) {
                throw new Error(`Campo "${chave}": esperava ${JSON.stringify(valor)}, veio ${JSON.stringify(resultado[chave])}`);
            }
        }
        const contextoEsperado = fs.realpathSync(path.join(ALVO, 'contexto'));
        if (resultado.contexto !== contextoEsperado) {
            throw new Error('Contexto resolvido diferente do esperado: ' + resultado.contexto);
        }
        if (EMPACOTADO && !fs.existsSync(path.join(path.dirname(EXE), 'dados'))) {
            throw new Error('A pasta "dados" não foi criada ao lado do executável.');
        }

        console.log('SMOKE OK', JSON.stringify(resultado));
    } catch (erro) {
        falha = erro;
    } finally {
        if (ws) ws.close();
        await encerrarArvore(processo);
        await esperar(400);
        fs.rmSync(pastaDados, { recursive: true, force: true });
        fs.rmSync(pastaProjeto, { recursive: true, force: true });
    }

    if (falha) {
        console.error('SMOKE FALHOU:', falha.message);
        if (saida.trim()) {
            console.error('--- saída do Electron ---\n' + saida.trim());
        }
        process.exitCode = 1;
    }
}

principal();
