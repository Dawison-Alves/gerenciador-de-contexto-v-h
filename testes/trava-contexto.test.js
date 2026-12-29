'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const trava = require('../nucleo/trava-contexto');

function montarProjeto() {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-trava-'));
    const raiz = path.join(base, 'projeto');
    const dadosDir = path.join(base, 'dados');
    fs.mkdirSync(path.join(raiz, 'contexto', 'telas'), { recursive: true });
    fs.mkdirSync(dadosDir, { recursive: true });
    fs.writeFileSync(path.join(raiz, 'AGENTS.md'), '# AGENTS\n');
    fs.writeFileSync(path.join(raiz, 'contexto', 'pendencias.md'), '# Pendências\n');
    fs.writeFileSync(path.join(raiz, 'contexto', 'estado-atual.md'), '# Estado\n');
    fs.writeFileSync(path.join(raiz, 'contexto', 'telas', 'home.md'), '# Home\n');
    fs.writeFileSync(path.join(raiz, 'codigo.js'), '// fora da trava\n');
    return { base, raiz, dadosDir };
}

function limpar(base, dadosDir, raiz) {
    try { trava.destravar(dadosDir, raiz); } catch { /* já destravado */ }
    const abrir = (dir) => {
        try { fs.chmodSync(dir, 0o755); } catch { /* some no rm */ }
        let entradas = [];
        try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const entrada of entradas) {
            const abs = path.join(dir, entrada.name);
            if (entrada.isDirectory()) abrir(abs);
            else try { fs.chmodSync(abs, 0o644); } catch { /* idem */ }
        }
    };
    abrir(base);
    fs.rmSync(base, { recursive: true, force: true });
}

test('trava: inventário cobre contexto/ recursivo + AGENTS.md, nada fora', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const { arquivos, pastas } = trava.listarAlvos(raiz);
        assert.deepEqual(arquivos, [
            'AGENTS.md',
            'contexto/estado-atual.md',
            'contexto/pendencias.md',
            'contexto/telas/home.md',
        ]);
        assert.deepEqual(pastas, ['contexto', 'contexto/telas']);
        // Aceita a própria pasta contexto/ e resolve para a raiz.
        assert.equal(trava.resolverRaiz(path.join(raiz, 'contexto')), fs.realpathSync(raiz));
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: snapshot e comparação acusam alterado, novo e removido', () => {
    const antes = { 'contexto/a.md': '1', 'contexto/b.md': '2', 'AGENTS.md': '3' };
    const depois = { 'contexto/a.md': '9', 'contexto/c.md': '4', 'AGENTS.md': '3' };
    const diferencas = trava.compararSnapshots(antes, depois);
    assert.deepEqual(diferencas.alterados, ['contexto/a.md']);
    assert.deepEqual(diferencas.novos, ['contexto/c.md']);
    assert.deepEqual(diferencas.removidos, ['contexto/b.md']);
    assert.equal(diferencas.total, 3);
    assert.match(trava.resumirDiferencas(diferencas), /contexto\/a\.md \(alterado\)/);
    assert.equal(trava.compararSnapshots(antes, antes).total, 0);
});

test('trava: travar persiste estado + snapshot; destravar limpa o registro', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        assert.equal(trava.estaTravado(dadosDir, raiz), false);
        const resultado = trava.travar(dadosDir, raiz, { nome: 'Projeto Teste' });
        assert.equal(resultado.travado, true);
        assert.equal(trava.estaTravado(dadosDir, raiz), true);
        // Travar de novo é idempotente.
        assert.equal(trava.travar(dadosDir, raiz).jaEstava, true);

        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'travas.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
        const registro = Object.values(bruto.projetos)[0];
        assert.equal(registro.travado, true);
        assert.equal(registro.nome, 'Projeto Teste');
        assert.ok(registro.snapshot['contexto/pendencias.md']);
        assert.ok(registro.snapshot['AGENTS.md']);
        assert.equal(registro.snapshot['codigo.js'], undefined);

        // Sem mudança, a verificação vem limpa.
        assert.equal(trava.verificarTravado(dadosDir, raiz).diferencas.total, 0);

        const aberto = trava.destravar(dadosDir, raiz);
        assert.equal(aberto.travado, false);
        assert.equal(trava.estaTravado(dadosDir, raiz), false);
        assert.equal(trava.destravar(dadosDir, raiz).jaEstava, true);
        assert.deepEqual(trava.carregarTravas(dadosDir).projetos, {});
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: mudança forçada com a trava ligada é detectada pelo snapshot', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        trava.travar(dadosDir, raiz);
        // Força como um administrador faria: abre, mexe, cria arquivo.
        trava.destravar(dadosDir, raiz);
        fs.writeFileSync(path.join(raiz, 'contexto', 'pendencias.md'), '# Mexido\n');
        fs.writeFileSync(path.join(raiz, 'contexto', 'inventado.md'), '# Novo\n');
        // Volta a travar por cima do estado mexido só para o registro
        // antigo não valer: simula o snapshot de antes da mexida.
        const estado = trava.carregarTravas(dadosDir);
        estado.projetos[trava.chaveProjeto(fs.realpathSync(raiz))] = {
            raiz: fs.realpathSync(raiz),
            nome: 'Projeto Teste',
            travado: true,
            travadoEm: new Date().toISOString(),
            snapshot: {
                'AGENTS.md': trava.tirarSnapshot(raiz)['AGENTS.md'],
                'contexto/estado-atual.md': trava.tirarSnapshot(raiz)['contexto/estado-atual.md'],
                'contexto/pendencias.md': 'hash-de-antes',
                'contexto/telas/home.md': trava.tirarSnapshot(raiz)['contexto/telas/home.md'],
            },
            somenteLeituraAnterior: [],
        };
        trava.salvarTravas(dadosDir, estado);
        const { diferencas } = trava.verificarTravado(dadosDir, raiz);
        assert.deepEqual(diferencas.alterados, ['contexto/pendencias.md']);
        assert.deepEqual(diferencas.novos, ['contexto/inventado.md']);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: Windows fecha com somente leitura + ACE de negação e abre removendo só a nossa', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const comandos = [];
        const executar = (comando, args, entrada) => {
            comandos.push([comando, ...args, entrada || '']);
            if (comando === 'powershell') {
                return JSON.parse(entrada).alvos
                    .map((alvo) => JSON.stringify({ caminho: alvo.caminho, resultado: 'ok' }))
                    .join('\n');
            }
            return '';
        };
        const opcoes = { plataforma: 'win32', usuario: 'dawisonpc', executar };

        trava.aplicarFechamento(raiz, opcoes);
        const texto = comandos.map((c) => c.join(' ')).join('\n');
        assert.match(texto, /attrib \+R .*AGENTS\.md/);
        assert.match(texto, /attrib \+R .*pendencias\.md/);
        // Negação via PowerShell em lote, máscara exata de
        // escrita/apagar SEM Synchronize (regressão 2026-12-29:
        // `icacls /deny` somava Synchronize e o app sem elevação
        // não conseguia nem ler o contexto travado). Pasta
        // contexto/ com herança; AGENTS.md sem.
        assert.equal(texto.includes('/deny'), false);
        const lote = comandos.find((c) => c[0] === 'powershell');
        assert.ok(lote, 'negação aplicada via PowerShell');
        const script = lote[5];
        assert.match(script, /WriteData/);
        assert.match(script, /DeleteSubdirectoriesAndFiles/);
        assert.equal(script.includes('Synchronize'), false);
        assert.equal(script.includes('WriteDac'), false);
        assert.equal(script.includes('ReadControl'), false);
        const pedido = JSON.parse(lote[6]);
        assert.equal(pedido.usuario, 'dawisonpc');
        const porCaminho = new Map(pedido.alvos.map((a) => [a.caminho, a.heranca]));
        assert.equal(porCaminho.get(path.join(raiz, 'contexto')), true);
        assert.equal(porCaminho.get(path.join(raiz, 'AGENTS.md')), false);
        assert.equal(porCaminho.get(path.join(raiz, 'contexto', 'pendencias.md')), false);

        comandos.length = 0;
        trava.removerFechamento(raiz, { ...opcoes, somenteLeituraAnterior: ['AGENTS.md'] });
        const abertura = comandos.map((c) => c.join(' ')).join('\n');
        assert.match(abertura, /icacls .*contexto \/remove:d dawisonpc \/T \/C/);
        assert.match(abertura, /icacls .*AGENTS\.md \/remove:d dawisonpc/);
        // AGENTS.md já era somente leitura antes: não ganha -R.
        const attrib = comandos.filter((c) => c[0] === 'attrib').flat().join(' ');
        assert.match(attrib, /-R/);
        assert.equal(attrib.includes('AGENTS.md'), false);
        assert.match(attrib, /pendencias\.md/);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: destravar tira a negação antes de listar (regressão 2026-12-18)', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        // Estado travado: todos somente leitura.
        const rels = [
            'AGENTS.md',
            'contexto/estado-atual.md',
            'contexto/pendencias.md',
            'contexto/telas/home.md',
        ];
        for (const rel of rels) {
            fs.chmodSync(path.join(raiz, ...rel.split('/')), 0o444);
        }
        // Simula o token do app: com a ACE de negação ativa,
        // contexto/ não lista (era a lista parcial só com
        // AGENTS.md); depois do icacls /remove:d, lista normal.
        let negacaoAtiva = true;
        const ordem = [];
        const lerDiretorio = (dirAbs) => {
            ordem.push('listar:' + path.basename(dirAbs) + ':negacao=' + negacaoAtiva);
            if (negacaoAtiva) {
                const erro = new Error('Acesso negado');
                erro.code = 'EPERM';
                throw erro;
            }
            return fs.readdirSync(dirAbs, { withFileTypes: true });
        };
        const executar = (comando, args) => {
            ordem.push(comando + ' ' + args.join(' '));
            if (comando === 'icacls' && args.includes('/remove:d')) {
                negacaoAtiva = false;
            }
            if (comando === 'attrib') {
                fs.chmodSync(args[1], 0o644);
            }
        };
        const resultado = trava.removerFechamento(raiz, {
            plataforma: 'win32',
            usuario: 'dawisonpc',
            executar,
            lerDiretorio,
            somenteLeituraAnterior: [],
        });
        assert.deepEqual(resultado.arquivos, rels);
        // Nenhuma listagem foi tentada com a negação ativa, e o
        // attrib -R chegou em todos os arquivos de contexto/.
        assert.equal(ordem.some((linha) => linha.includes('negacao=true')), false);
        for (const rel of rels) {
            const abs = path.join(raiz, ...rel.split('/'));
            assert.ok(ordem.some((linha) => linha.startsWith('attrib -R') && linha.includes(abs)), rel);
            assert.notEqual(fs.statSync(abs).mode & 0o222, 0, rel + ' continua somente leitura');
        }
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: listagem que falha é erro explícito, nunca lista parcial', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const lerDiretorio = () => {
            const erro = new Error('Acesso negado');
            erro.code = 'EPERM';
            throw erro;
        };
        assert.throws(
            () => trava.listarAlvos(raiz, { lerDiretorio }),
            /Não consegui listar contexto\//,
        );
        assert.throws(
            () => trava.tirarSnapshot(raiz, { lerDiretorio }),
            /Não consegui listar contexto\//,
        );
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: snapshot e segurador usam a lista guardada se contexto/ não listar', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        trava.travar(dadosDir, raiz);
        const registro = Object.values(trava.carregarTravas(dadosDir).projetos)[0];
        assert.deepEqual(registro.arquivos, [
            'AGENTS.md',
            'contexto/estado-atual.md',
            'contexto/pendencias.md',
            'contexto/telas/home.md',
        ]);
        const lerDiretorio = () => {
            const erro = new Error('Acesso negado');
            erro.code = 'EPERM';
            throw erro;
        };
        // Com a lista guardada no registro...
        assert.equal(
            trava.verificarTravado(dadosDir, raiz, { lerDiretorio }).diferencas.total,
            0,
        );
        assert.equal(trava.arquivosParaSegurar(dadosDir, { lerDiretorio }).length, 4);
        // ...e com registro antigo, sem a lista: valem as chaves
        // do snapshot guardado ao travar.
        const estado = trava.carregarTravas(dadosDir);
        const antigo = Object.values(estado.projetos)[0];
        delete antigo.arquivos;
        delete antigo.pastas;
        trava.salvarTravas(dadosDir, estado);
        assert.equal(
            trava.verificarTravado(dadosDir, raiz, { lerDiretorio }).diferencas.total,
            0,
        );
        assert.equal(trava.arquivosParaSegurar(dadosDir, { lerDiretorio }).length, 4);
        trava.destravar(dadosDir, raiz);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: destravar falha alto se arquivo continua somente leitura', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        fs.chmodSync(path.join(raiz, 'contexto', 'pendencias.md'), 0o444);
        // attrib que não faz nada: o destravar não pode declarar
        // sucesso deixando o arquivo somente leitura.
        assert.throws(
            () => trava.removerFechamento(raiz, {
                plataforma: 'win32',
                usuario: 'dawisonpc',
                executar: () => {},
                somenteLeituraAnterior: [],
            }),
            /continuaram somente leitura contexto\/pendencias\.md/,
        );
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: reaplicar na abertura devolve o que mudou com o app fechado', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        trava.travar(dadosDir, raiz, { nome: 'Projeto Teste' });
        const relatorio = trava.reaplicarTravas(dadosDir);
        assert.equal(relatorio.length, 1);
        assert.equal(relatorio[0].erro, null);
        assert.equal(relatorio[0].diferencas.total, 0);
        trava.destravar(dadosDir, raiz);
        assert.deepEqual(trava.reaplicarTravas(dadosDir), []);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('vigia: decisão pura separa externa, trava e gravação própria', () => {
    const base = { 'contexto/a.md': '1' };
    const atual = { 'contexto/a.md': '2' };
    assert.equal(
        trava.avaliarMudanca({ base, atual: base, travado: false }).notificar,
        false,
    );
    const externa = trava.avaliarMudanca({ base, atual, travado: false, agora: 1000 });
    assert.equal(externa.notificar, true);
    assert.equal(externa.tipo, 'externa');
    const comTrava = trava.avaliarMudanca({ base, atual, travado: true, agora: 1000 });
    assert.equal(comTrava.tipo, 'trava');
    // Gravação do próprio Gerenciador: suprime e ressincroniza.
    const propria = trava.avaliarMudanca({
        base, atual, travado: false, gravacaoPropriaAte: 2000, agora: 1000,
    });
    assert.equal(propria.notificar, false);
    assert.equal(propria.tipo, 'propria');
    assert.deepEqual(propria.novaBase, atual);
    // Janela vencida volta a notificar.
    assert.equal(
        trava.avaliarMudanca({ base, atual, travado: false, gravacaoPropriaAte: 500, agora: 1000 }).notificar,
        true,
    );
});

test('vigia: alteração externa notifica; gravação própria não', async () => {
    const { base, raiz, dadosDir } = montarProjeto();
    const avisos = [];
    const vigia = trava.criarVigia({
        dadosDir,
        debounceMs: 30,
        aoNotificar: (aviso) => avisos.push(aviso),
    });
    try {
        vigia.vigiar(raiz, 'Projeto Teste');
        // Gravação própria (tela): marcada e ressincronizada, sem aviso.
        vigia.marcarGravacaoPropria(raiz);
        fs.writeFileSync(path.join(raiz, 'contexto', 'pendencias.md'), '# Pela tela\n');
        vigia.ressincronizar(raiz);
        vigia.conferirTodos();
        assert.equal(avisos.length, 0);

        // Alteração externa (IA): notifica nomeando o arquivo.
        fs.writeFileSync(path.join(raiz, 'contexto', 'estado-atual.md'), '# Pela IA\n');
        vigia.conferirTodos();
        assert.equal(avisos.length, 1);
        assert.equal(avisos[0].tipo, 'externa');
        assert.equal(avisos[0].nome, 'Projeto Teste');
        assert.match(avisos[0].resumo, /contexto\/estado-atual\.md \(alterado\)/);

        // Conferir de novo sem mudança não repete o aviso.
        vigia.conferirTodos();
        assert.equal(avisos.length, 1);
    } finally {
        vigia.parar();
        limpar(base, dadosDir, raiz);
    }
});

test('trava: sem pasta contexto/ recusa com erro claro', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-trava-'));
    const dadosDir = path.join(base, 'dados');
    fs.mkdirSync(dadosDir, { recursive: true });
    try {
        assert.throws(() => trava.travar(dadosDir, base), /contexto\//);
    } finally {
        fs.rmSync(base, { recursive: true, force: true });
    }
});

test('segurador: lista só projeto travado e script segura com FileShare de leitura', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        assert.deepEqual(trava.arquivosParaSegurar(dadosDir), []);
        trava.travar(dadosDir, raiz);
        const arquivos = trava.arquivosParaSegurar(dadosDir);
        assert.equal(arquivos.length, 4);
        assert.ok(arquivos.some((a) => a.endsWith('pendencias.md')));
        const script = trava.textoSegurador();
        assert.match(script, /CreateFile/);
        assert.match(script, /33554432/); // FILE_FLAG_BACKUP_SEMANTICS
        assert.match(script, /Get-Process -Id \$dados\.pai/);
        trava.destravar(dadosDir, raiz);
        assert.deepEqual(trava.arquivosParaSegurar(dadosDir), []);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: fiação na tela, no preload e no processo principal', () => {
    const raizRepo = path.join(__dirname, '..');
    const html = fs.readFileSync(path.join(raizRepo, 'tela', 'index.html'), 'utf8');
    assert.match(html, /id="btn-trava-contexto"/);
    assert.match(html, /id="trava-estado"/);
    const painel = fs.readFileSync(path.join(raizRepo, 'tela', 'painel.js'), 'utf8');
    assert.match(painel, /alternarTravaContexto/);
    assert.match(painel, /onContextoAlterado/);
    assert.match(painel, /administrador pode forçar/);
    const preload = fs.readFileSync(path.join(raizRepo, 'electron', 'preload.js'), 'utf8');
    assert.match(preload, /travaDefinir:/);
    assert.match(preload, /onContextoAlterado:/);
    const main = fs.readFileSync(path.join(raizRepo, 'electron', 'main.js'), 'utf8');
    assert.match(main, /painel:travaDefinir/);
    assert.match(main, /painel:travaEstado/);
    assert.match(main, /new Notification/);
    assert.match(main, /CANAIS_GRAVAM_CONTEXTO/);
    assert.match(main, /reverificarTravasNaAbertura/);
});

/* Executor Windows simulado: attrib mexe no modo de verdade,
   icacls consulta devolve a ACL simulada, o lote PowerShell da
   negação registra/degrada e o remove:d registra. `semDono`
   lista trechos de caminho onde mexer na DACL dá acesso negado
   (dono Administradores, app sem elevação — bug de 2026-12-18). */
function executorWindowsSimulado({ semDono = [], negacaoExistenteEm = [] } = {}) {
    const comandos = [];
    const negados = new Set(negacaoExistenteEm);
    const executar = (comando, args, entrada) => {
        comandos.push([comando, ...args, entrada || '']);
        const alvo = String(args[0] || '');
        if (comando === 'powershell') {
            return JSON.parse(entrada).alvos.map((item) => {
                const semDonoAqui = semDono.some((trecho) => item.caminho.includes(trecho));
                if (!semDonoAqui) negados.add(item.caminho);
                return JSON.stringify({
                    caminho: item.caminho,
                    resultado: semDonoAqui ? 'negado' : 'ok',
                });
            }).join('\n');
        }
        if (comando === 'attrib') {
            fs.chmodSync(args[1], args[0] === '+R' ? 0o444 : 0o644);
            return '';
        }
        if (comando === 'icacls' && args.length === 1) {
            const tem = [...negados].some((trecho) => alvo === trecho
                || alvo.endsWith('/' + trecho)
                || alvo.endsWith('\\' + trecho));
            return tem
                ? alvo + ' PC-BOLADO\\dawisonpc:(DENY)(W,D,DC)\n'
                : alvo + ' AUTORIDADE NT\\SISTEMA:(I)(F)\n';
        }
        if (comando === 'icacls' && semDono.some((trecho) => alvo.includes(trecho))) {
            const erro = new Error(
                'Command failed: icacls ' + args.join(' ') + '\n' + alvo + ': Acesso negado.',
            );
            erro.status = 5;
            throw erro;
        }
        if (comando === 'icacls' && args.includes('/remove:d')) {
            for (const trecho of [...negados]) {
                if (alvo === trecho || alvo.endsWith('/' + trecho)
                    || alvo.endsWith('\\' + trecho)) {
                    negados.delete(trecho);
                }
            }
        }
        return '';
    };
    return { comandos, executar };
}

test('trava: icacls sem dono degrada sem abortar e registra semNegacao (regressão 2026-12-18)', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const { comandos, executar } = executorWindowsSimulado({
            semDono: ['pendencias.md', 'estado-atual.md'],
        });
        const opcoes = { plataforma: 'win32', usuario: 'dawisonpc', executar };
        const resultado = trava.travar(dadosDir, raiz, opcoes);
        assert.equal(resultado.travado, true);
        assert.equal(resultado.degradado, true);
        assert.deepEqual(resultado.semNegacao, [
            'contexto/estado-atual.md',
            'contexto/pendencias.md',
        ]);
        const registro = Object.values(trava.carregarTravas(dadosDir).projetos)[0];
        assert.deepEqual(registro.semNegacao, resultado.semNegacao);
        // Sem negação existente, /remove:d nem é chamado (era ele
        // que derrubava o travar do Imob).
        assert.equal(comandos.some((c) => c.includes('/remove:d')), false);
        // Somente leitura aplicado em todos, inclusive degradados.
        for (const rel of registro.arquivos) {
            const abs = path.join(raiz, ...rel.split('/'));
            assert.equal(fs.statSync(abs).mode & 0o222, 0, rel);
        }

        // Destravar: não tenta remover negação onde nunca aplicou,
        // remove onde aplicou e restaura a escrita de todos.
        comandos.length = 0;
        const aberto = trava.destravar(dadosDir, raiz, opcoes);
        assert.equal(aberto.travado, false);
        const remocoes = comandos
            .filter((c) => c[0] === 'icacls' && c.includes('/remove:d'))
            .map((c) => c[1]);
        assert.equal(remocoes.some((a) => a.includes('pendencias.md')), false);
        assert.equal(remocoes.some((a) => a.includes('estado-atual.md')), false);
        assert.ok(remocoes.some((a) => a.endsWith('AGENTS.md')));
        assert.ok(remocoes.some((a) => a.includes('home.md')));
        for (const rel of registro.arquivos) {
            const abs = path.join(raiz, ...rel.split('/'));
            assert.notEqual(fs.statSync(abs).mode & 0o222, 0, rel);
        }
        assert.deepEqual(trava.carregarTravas(dadosDir).projetos, {});
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: reaplicar remove a negação anterior no próprio script (idempotente)', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const { comandos, executar } = executorWindowsSimulado({
            negacaoExistenteEm: ['pendencias.md'],
        });
        trava.aplicarFechamento(raiz, {
            plataforma: 'win32',
            usuario: 'dawisonpc',
            executar,
        });
        // Nada de /remove:d solto ao fechar: quem tira a negação
        // anterior (inclusive a máscara antiga com Synchronize) é
        // o script do lote, no mesmo Set-Acl que grava a nova.
        assert.equal(comandos.some((c) => c.includes('/remove:d')), false);
        assert.match(trava.textoScriptNegacao(), /RemoveAccessRule/);
        // Negação herdada não conta como explícita.
        assert.equal(
            trava.temNegacaoExplicita('x', 'dawisonpc', () => 'x PC\\dawisonpc:(I)(DENY)(W)\n'),
            false,
        );
        assert.equal(
            trava.temNegacaoExplicita('x', 'dawisonpc', () => 'x PC\\dawisonpc:(DENY)(W)\n'),
            true,
        );
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: destravar falha alto se negação aplicada não sai, mantendo o registro', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const ok = executorWindowsSimulado({});
        trava.travar(dadosDir, raiz, {
            plataforma: 'win32',
            usuario: 'dawisonpc',
            executar: ok.executar,
        });
        // Na abertura, pendencias.md virou sem dono: a negação que
        // foi aplicada não sai. Falha alto, trava continua
        // registrada, mas o somente leitura dos outros é restaurado.
        const semDono = executorWindowsSimulado({
            semDono: ['pendencias.md'],
            negacaoExistenteEm: ['pendencias.md', 'AGENTS.md', 'home.md', 'estado-atual.md'],
        });
        assert.throws(
            () => trava.destravar(dadosDir, raiz, {
                plataforma: 'win32',
                usuario: 'dawisonpc',
                executar: semDono.executar,
            }),
            /não consegui remover a negação da trava em contexto\/pendencias\.md/,
        );
        assert.equal(trava.estaTravado(dadosDir, raiz), true);
        const agents = path.join(raiz, 'AGENTS.md');
        assert.notEqual(fs.statSync(agents).mode & 0o222, 0);
    } finally {
        limpar(base, dadosDir, raiz);
    }
});

test('trava: reaplicar degradado não erra e atualiza semNegacao no registro', () => {
    const { base, raiz, dadosDir } = montarProjeto();
    try {
        const ok = executorWindowsSimulado({});
        trava.travar(dadosDir, raiz, {
            plataforma: 'win32',
            usuario: 'dawisonpc',
            executar: ok.executar,
        });
        const semDono = executorWindowsSimulado({ semDono: ['home.md'] });
        const relatorio = trava.reaplicarTravas(dadosDir, {
            plataforma: 'win32',
            usuario: 'dawisonpc',
            executar: semDono.executar,
        });
        assert.equal(relatorio.length, 1);
        assert.equal(relatorio[0].erro, null);
        assert.deepEqual(relatorio[0].semNegacao, ['contexto/telas/home.md']);
        const registro = Object.values(trava.carregarTravas(dadosDir).projetos)[0];
        assert.deepEqual(registro.semNegacao, ['contexto/telas/home.md']);
        assert.deepEqual(
            trava.verificarTravado(dadosDir, raiz).semNegacao,
            ['contexto/telas/home.md'],
        );
    } finally {
        limpar(base, dadosDir, raiz);
    }
});
