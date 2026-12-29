'use strict';

/**
 * Trava manual do contexto + vigia de alterações externas.
 *
 * Desenho fechado com o Dawison (2026-12-18), simples de propósito:
 * sem rascunho, sem solicitação, sem pop-up de aprovação. Um
 * interruptor por projeto no Gerenciador, ativado/desativado à mão.
 *
 * Travado: TODOS os arquivos do contexto (pasta `contexto/`
 * recursiva + `AGENTS.md` da raiz) ficam somente leitura, sempre.
 * Nem o Dawison manualmente, nem o agente (Byte), nem o próprio
 * Gerenciador gravam ali. A pasta inteira fecha: não edita, não
 * cria arquivo novo, não apaga, não renomeia.
 *
 * Como fecha no Windows: atributo somente leitura em cada arquivo
 * + ACE de negação identificável na ACL para o usuário atual, com
 * herança na pasta `contexto/`, aplicada via PowerShell com a
 * máscara EXATA de escrita/apagar (WriteData, AppendData,
 * WriteExtendedAttributes, WriteAttributes, Delete,
 * DeleteSubdirectoriesAndFiles). NUNCA `icacls /deny ...:(W,...)`:
 * o icacls soma Synchronize à negação e toda abertura de arquivo
 * pede Synchronize, inclusive para ler — o Gerenciador sem
 * elevação ficava cego para o próprio contexto travado (bug real
 * de 2026-12-29; processo elevado fura e mascarava o defeito).
 * Destravar remove exatamente essa ACE
 * (`icacls /remove:d`) e restaura o atributo somente leitura só
 * onde ele já existia antes de travar — o estado anterior volta
 * como era, sem quebrar permissões existentes. WDAC/RC nunca são
 * negados, então o dono sempre consegue destravar.
 *
 * Limite honesto: quem entra como administrador pode forçar
 * (tirar o somente leitura, mudar a ACL, tomar posse). A trava
 * barra acidente e proatividade, não teimosia deliberada. E
 * `git pull`/`checkout` com a trava ligada pode falhar ao tentar
 * gravar nos arquivos travados — destravar antes.
 *
 * Reforço enquanto o Gerenciador está aberto: ferramenta Node com
 * token de administrador abre arquivo com backup semantics e fura
 * a ACL (verificado no PC do Dawison em 2026-12-18) — o somente
 * leitura barra a escrita, mas apagar e criar arquivo novo
 * passavam. Por isso o processo principal mantém um "segurador"
 * (PowerShell) com cada arquivo travado aberto em
 * FileShare.Read: ler continua liberado, escrever/apagar barra
 * para qualquer processo. Com o Gerenciador fechado valem o
 * somente leitura + ACL, e o snapshot acusa o que for forçado.
 * Criar arquivo novo com a trava ligada não dá para barrar contra
 * backup semantics; o vigia detecta e notifica na hora.
 *
 * Vigia: snapshot de hashes ao travar (persistido em
 * `dados/travas.json`) e linha de base por projeto vigiado.
 * Mudança externa (agente/IA ou edição fora do Gerenciador) vira
 * notificação; gravação do próprio Gerenciador é suprimida
 * (janela de supressão + ressincronização da linha de base).
 * Tentativa barrada pelo somente leitura não muda arquivo nenhum
 * e não é detectável sem auditoria do Windows — nível simples
 * aceito pelo Dawison: detectar mudança real.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const VERSAO_TRAVAS = 1;
const NOME_ARQUIVO_TRAVAS = 'travas.json';
/* Janela em que uma mudança detectada é tratada como gravação do
   próprio Gerenciador (a gravação em si ressincroniza a base). */
const JANELA_SUPRESSAO_MS = 3000;

/* ---------- Caminhos do projeto ---------- */

/**
 * Raiz do projeto a partir da raiz ou da própria pasta `contexto/`.
 * (O leitor aceita as duas; para a trava, `AGENTS.md` mora na raiz.)
 */
function resolverRaiz(pasta) {
    const limpa = String(pasta ?? '').trim();
    if (limpa === '') {
        throw new Error('Pasta do projeto não informada.');
    }
    let real;
    try {
        real = fs.realpathSync(limpa);
    } catch {
        throw new Error('Pasta do projeto não encontrada: ' + limpa);
    }
    if (path.basename(real).toLowerCase() === 'contexto') {
        const pai = path.dirname(real);
        if (fs.existsSync(path.join(pai, 'contexto', 'pendencias.md'))
            || fs.existsSync(path.join(pai, 'AGENTS.md'))) {
            return pai;
        }
    }
    return real;
}

function pastaContexto(raiz) {
    return path.join(raiz, 'contexto');
}

function exigirContexto(raiz) {
    const contexto = pastaContexto(raiz);
    let stat = null;
    try {
        stat = fs.statSync(contexto);
    } catch {
        stat = null;
    }
    if (!stat || !stat.isDirectory()) {
        throw new Error(
            'Não encontrei a pasta contexto/ em ' + raiz
            + '. A trava fecha a pasta contexto/ e o AGENTS.md; sem contexto/ não há o que travar.',
        );
    }
    return contexto;
}

/** Chave estável do projeto no arquivo de estado (Windows não
 * diferencia maiúsculas; barra final não muda o projeto). */
function chaveProjeto(raiz) {
    const resolvida = path.resolve(String(raiz ?? ''));
    return process.platform === 'win32' ? resolvida.toLowerCase() : resolvida;
}

/* ---------- Inventário e snapshot ---------- */

/**
 * Todos os arquivos sob a trava, relativos à raiz com `/`:
 * `AGENTS.md` (se existir) + `contexto/**` recursivo. Pastas de
 * `contexto/` também entram (para fechar criação/apagar dentro).
 */
function listarAlvos(raiz, opcoes = {}) {
    const contexto = exigirContexto(raiz);
    const lerDiretorio = opcoes.lerDiretorio
        || ((dirAbs) => fs.readdirSync(dirAbs, { withFileTypes: true }));
    const arquivos = [];
    const pastas = ['contexto'];
    const agents = path.join(raiz, 'AGENTS.md');
    if (fs.existsSync(agents)) {
        arquivos.push('AGENTS.md');
    }
    const andar = (dirAbs, dirRel) => {
        let entradas;
        try {
            entradas = lerDiretorio(dirAbs);
        } catch (erro) {
            // Lista parcial em silêncio foi o bug do teste real de
            // 2026-12-18: no processo do Electron, com a ACE de
            // negação ativa, contexto/ não listava, listarAlvos
            // devolvia só AGENTS.md e o destravar declarava sucesso
            // deixando contexto/ somente leitura. Contexto que
            // existe mas não pôde ser lido é erro explícito; quem
            // chama decide o fallback (lista guardada na trava).
            throw new Error(
                'Não consegui listar ' + dirRel + '/ do contexto ('
                + (erro && erro.code ? erro.code + ': ' : '')
                + (erro && erro.message ? erro.message : erro) + ').',
            );
        }
        entradas.sort((a, b) => a.name.localeCompare(b.name));
        for (const entrada of entradas) {
            const rel = dirRel + '/' + entrada.name;
            if (entrada.isDirectory()) {
                pastas.push(rel);
                andar(path.join(dirAbs, entrada.name), rel);
            } else if (entrada.isFile()) {
                arquivos.push(rel);
            }
        }
    };
    andar(contexto, 'contexto');
    arquivos.sort();
    pastas.sort();
    return { arquivos, pastas };
}

function hashArquivo(caminhoAbs) {
    return crypto.createHash('sha256').update(fs.readFileSync(caminhoAbs)).digest('hex');
}

/**
 * Lista de arquivos guardada no registro da trava. Registro antigo
 * (anterior a esta lista) cai para as chaves do snapshot, que são
 * exatamente os arquivos que existiam ao travar.
 */
function arquivosDoRegistro(registro) {
    if (!registro) {
        return [];
    }
    if (Array.isArray(registro.arquivos) && registro.arquivos.length > 0) {
        return normalizarRelativos(registro.arquivos);
    }
    return normalizarRelativos(Object.keys(registro.snapshot || {}));
}

function pastasDoRegistro(registro) {
    if (registro && Array.isArray(registro.pastas) && registro.pastas.length > 0) {
        return normalizarRelativos(registro.pastas);
    }
    return pastasDosArquivos(arquivosDoRegistro(registro));
}

/** Só caminhos relativos sob a trava, sem `..` nem caminho absoluto. */
function normalizarRelativos(lista) {
    const limpos = [];
    for (const item of Array.isArray(lista) ? lista : []) {
        const rel = String(item ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
        if (rel === 'AGENTS.md' || rel === 'contexto' || rel.startsWith('contexto/')) {
            if (!rel.split('/').includes('..') && !limpos.includes(rel)) {
                limpos.push(rel);
            }
        }
    }
    return limpos.sort();
}

function pastasDosArquivos(arquivos) {
    const pastas = new Set(['contexto']);
    for (const rel of arquivos) {
        const partes = rel.split('/');
        for (let i = 2; i < partes.length; i += 1) {
            pastas.add(partes.slice(0, i).join('/'));
        }
    }
    return [...pastas].sort();
}

/**
 * Alvos atuais; se contexto/ não puder ser listada (ACE de negação
 * ativa no token do app) e houver lista conhecida guardada, usa a
 * lista guardada em vez de uma lista parcial inventada. Sem lista
 * conhecida, o erro de listagem sobe — nunca vira sucesso parcial.
 */
function alvosComFallback(raiz, opcoes = {}) {
    try {
        return listarAlvos(raiz, opcoes);
    } catch (erro) {
        const arquivos = normalizarRelativos(opcoes.arquivosConhecidos);
        if (arquivos.length === 0) {
            throw erro;
        }
        const pastas = normalizarRelativos(opcoes.pastasConhecidas);
        return {
            arquivos,
            pastas: pastas.length > 0 ? pastas : pastasDosArquivos(arquivos),
        };
    }
}

/** Snapshot { 'contexto/pendencias.md': '<sha256>', ... } dos alvos. */
function tirarSnapshot(raiz, opcoes = {}) {
    const { arquivos } = alvosComFallback(raiz, opcoes);
    const snapshot = {};
    for (const rel of arquivos) {
        try {
            snapshot[rel] = hashArquivo(path.join(raiz, ...rel.split('/')));
        } catch (erro) {
            if (erro && erro.code === 'ENOENT') {
                // Sumiu: fica fora; a comparação acusa como removido.
                continue;
            }
            // Arquivo existe mas não pôde ser lido: snapshot parcial
            // em silêncio acusaria remoção que não houve. Erro alto;
            // o vigia mantém a linha de base e tenta de novo.
            throw new Error('Não consegui ler ' + rel + ' para o snapshot: ' + erro.message);
        }
    }
    return snapshot;
}

/** Diferenças entre dois snapshots: alterados, novos e removidos. */
function compararSnapshots(antes, depois) {
    const a = antes && typeof antes === 'object' ? antes : {};
    const d = depois && typeof depois === 'object' ? depois : {};
    const alterados = [];
    const novos = [];
    const removidos = [];
    for (const rel of Object.keys(d)) {
        if (!(rel in a)) {
            novos.push(rel);
        } else if (a[rel] !== d[rel]) {
            alterados.push(rel);
        }
    }
    for (const rel of Object.keys(a)) {
        if (!(rel in d)) {
            removidos.push(rel);
        }
    }
    alterados.sort();
    novos.sort();
    removidos.sort();
    return {
        alterados,
        novos,
        removidos,
        total: alterados.length + novos.length + removidos.length,
    };
}

/** Lista plana e legível das diferenças, para a notificação. */
function resumirDiferencas(diferencas, limite = 6) {
    const partes = [];
    for (const rel of diferencas.alterados || []) partes.push(rel + ' (alterado)');
    for (const rel of diferencas.novos || []) partes.push(rel + ' (novo)');
    for (const rel of diferencas.removidos || []) partes.push(rel + ' (removido)');
    if (partes.length > limite) {
        return partes.slice(0, limite).join(', ') + ' e mais ' + (partes.length - limite);
    }
    return partes.join(', ');
}

/* ---------- Estado persistido (dados/travas.json) ---------- */

function caminhoArquivoTravas(dadosDir) {
    const limpo = String(dadosDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta de dados não informada.');
    }
    return path.join(path.resolve(limpo), NOME_ARQUIVO_TRAVAS);
}

function escreverAtomico(caminho, texto) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, texto, { encoding: 'utf8' });
        fs.renameSync(temporario, caminho);
    } catch (erro) {
        try { fs.unlinkSync(temporario); } catch { /* pode nem existir */ }
        throw erro;
    }
}

function carregarTravas(dadosDir) {
    const caminho = caminhoArquivoTravas(dadosDir);
    let bruto;
    try {
        bruto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { versao: VERSAO_TRAVAS, projetos: {} };
        }
        throw erro;
    }
    let dados;
    try {
        dados = JSON.parse(bruto);
    } catch {
        throw new Error('O arquivo travas.json está com JSON inválido.');
    }
    const projetos = dados && typeof dados === 'object'
        && dados.projetos && typeof dados.projetos === 'object'
        ? dados.projetos
        : {};
    return { versao: VERSAO_TRAVAS, projetos };
}

function salvarTravas(dadosDir, estado) {
    const caminho = caminhoArquivoTravas(dadosDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const normalizado = {
        versao: VERSAO_TRAVAS,
        projetos: estado && estado.projetos ? estado.projetos : {},
    };
    escreverAtomico(caminho, JSON.stringify(normalizado, null, 2) + '\n');
    return normalizado;
}

/** Registro da trava de um projeto, ou null se nunca foi travado. */
function registroDoProjeto(dadosDir, raiz) {
    const estado = carregarTravas(dadosDir);
    return estado.projetos[chaveProjeto(raiz)] || null;
}

function estaTravado(dadosDir, raiz) {
    const registro = registroDoProjeto(dadosDir, raiz);
    return Boolean(registro && registro.travado);
}

/* ---------- Fechar/abrir no sistema de arquivos ---------- */

/**
 * Executor padrão dos comandos do Windows. Injetável nos testes
 * (opcoes.executar) para provar os comandos sem tocar em ACL real.
 */
function executarPadrao(comando, args, entrada) {
    return execFileSync(comando, args, {
        windowsHide: true,
        stdio: 'pipe',
        encoding: 'utf8',
        ...(entrada !== undefined ? { input: entrada } : {}),
    });
}

/** Erro de acesso negado do icacls (exit 5, "Acesso negado"). */
function ehAcessoNegado(erro) {
    if (!erro) {
        return false;
    }
    const texto = [erro.message, erro.stdout, erro.stderr]
        .filter(Boolean)
        .map((parte) => String(parte))
        .join('\n');
    return /acesso negado|access is denied|access denied/i.test(texto)
        || erro.status === 5;
}

/**
 * O alvo já tem ACE de negação EXPLÍCITA do usuário? Lê a ACL com
 * `icacls <alvo>` (saída: `PC\\DawisonPC:(DENY)(W,D,DC)`; herdada
 * vem como `(I)(DENY)` e não conta — quem remove é a pasta pai).
 * Devolve true/false, ou null se não deu para saber (executor de
 * teste sem saída, consulta falhou): aí o chamador tenta remover
 * tolerando acesso negado, como antes.
 */
function temNegacaoExplicita(caminhoAbs, usuario, executar) {
    let saida;
    try {
        saida = executar('icacls', [caminhoAbs]);
    } catch {
        return null;
    }
    if (typeof saida !== 'string') {
        return null;
    }
    const alvo = String(usuario).toLowerCase();
    for (const linha of saida.split(/\r?\n/)) {
        const minuscula = linha.toLowerCase();
        if (!minuscula.includes('(deny)') || !minuscula.includes(alvo)) {
            continue;
        }
        const depoisDoUsuario = minuscula.slice(minuscula.indexOf(alvo) + alvo.length);
        if (depoisDoUsuario.startsWith(':(i)')) {
            continue; // herdada da pasta pai, não é explícita neste alvo
        }
        return true;
    }
    return false;
}

/**
 * Script PowerShell que aplica a ACE de negação da trava em lote
 * (um processo para todos os alvos). Lê da entrada padrão um JSON
 * `{ usuario, alvos: [{ caminho, heranca }] }` e devolve uma linha
 * JSON por alvo: `{ caminho, resultado }`, com resultado `ok`,
 * `negado` (acesso negado: dono Administradores e app sem
 * elevação — degrada) ou `erro:<mensagem>`.
 *
 * A máscara é EXATA — só escrita/apagar, sem Synchronize e sem
 * ReadControl. É o que separa "não grava" de "não lê": com
 * Synchronize negado, nem ler o arquivo abre (bug de 2026-12-29).
 * Remove antes qualquer negação explícita anterior do usuário no
 * alvo (idempotente ao reaplicar; migra a máscara antiga do
 * `icacls /deny` para a exata no mesmo Set-Acl).
 */
function textoScriptNegacao() {
    return [
        "$ErrorActionPreference = 'Stop'",
        '$pedido = [Console]::In.ReadToEnd() | ConvertFrom-Json',
        '$direitos = [System.Security.AccessControl.FileSystemRights]::WriteData -bor',
        '  [System.Security.AccessControl.FileSystemRights]::AppendData -bor',
        '  [System.Security.AccessControl.FileSystemRights]::WriteExtendedAttributes -bor',
        '  [System.Security.AccessControl.FileSystemRights]::WriteAttributes -bor',
        '  [System.Security.AccessControl.FileSystemRights]::Delete -bor',
        '  [System.Security.AccessControl.FileSystemRights]::DeleteSubdirectoriesAndFiles',
        'foreach ($alvo in $pedido.alvos) {',
        "  $resultado = 'ok'",
        '  try {',
        '    $acl = Get-Acl -LiteralPath $alvo.caminho',
        '    $acl.Access | Where-Object {',
        "      $_.AccessControlType -eq 'Deny' -and -not $_.IsInherited -and",
        '      ($_.IdentityReference.Value -ieq $pedido.usuario -or',
        '       $_.IdentityReference.Value -like ("*\\" + $pedido.usuario))',
        '    } | ForEach-Object { $acl.RemoveAccessRule($_) | Out-Null }',
        "    $heranca = if ($alvo.heranca) { 'ContainerInherit,ObjectInherit' } else { 'None' }",
        '    $regra = New-Object System.Security.AccessControl.FileSystemAccessRule(',
        "      $pedido.usuario, $direitos, $heranca, 'None', 'Deny')",
        '    $acl.AddAccessRule($regra)',
        '    Set-Acl -LiteralPath $alvo.caminho -AclObject $acl',
        '  } catch [System.UnauthorizedAccessException] {',
        "    $resultado = 'negado'",
        '  } catch {',
        "    if ($_.Exception.Message -match 'acesso negado|access is denied|access denied') {",
        "      $resultado = 'negado'",
        '    } else {',
        "      $resultado = 'erro:' + $_.Exception.Message",
        '    }',
        '  }',
        '  @{ caminho = $alvo.caminho; resultado = $resultado } | ConvertTo-Json -Compress',
        '}',
    ].join('\n');
}

/**
 * Aplica a negação em todos os alvos num processo PowerShell só.
 * Devolve Map caminho -> resultado ('ok' | 'negado' | 'erro:...').
 * Saída ilegível/ausente é erro alto: sem confirmação por alvo,
 * não dá para declarar a trava aplicada nem degradada.
 */
function aplicarNegacaoEmLote(alvos, usuario, executar) {
    const pedido = JSON.stringify({
        usuario,
        alvos: alvos.map((alvo) => ({ caminho: alvo.abs, heranca: alvo.heranca })),
    });
    const saida = executar(
        'powershell',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', textoScriptNegacao()],
        pedido,
    );
    const resultados = new Map();
    for (const linha of String(saida || '').split(/\r?\n/)) {
        if (!linha.trim()) continue;
        try {
            const item = JSON.parse(linha);
            if (item && item.caminho) resultados.set(item.caminho, item.resultado);
        } catch { /* linha estranha: o alvo fica sem resultado e acusa abaixo */ }
    }
    for (const alvo of alvos) {
        if (!resultados.has(alvo.abs)) {
            throw new Error('Não consegui confirmar a negação da trava em ' + alvo.rel + '.');
        }
    }
    return resultados;
}

function usuarioAtual(opcoes) {
    if (opcoes && opcoes.usuario) {
        return String(opcoes.usuario);
    }
    return process.env.USERNAME || process.env.USER || '';
}

function ehSomenteLeitura(caminhoAbs) {
    try {
        return (fs.statSync(caminhoAbs).mode & 0o222) === 0;
    } catch {
        return false;
    }
}

/**
 * Aplica o fechamento físico. Windows: somente leitura em cada
 * arquivo + ACE de negação (W = escrever/criar, D = apagar,
 * DC = apagar filho, WA = mudar atributo) para o usuário atual,
 * com herança na pasta contexto/ e em cada subpasta, e direto no
 * AGENTS.md. POSIX (testes fora do Windows): tira a escrita de
 * arquivos e pastas.
 *
 * `somenteLeituraAnterior` é a lista de arquivos que JÁ eram
 * somente leitura antes de travar; destravar restaura exatamente
 * isso. Ao reaplicar (abertura do app), a lista guardada é a que
 * vale — nunca é recalculada por cima.
 */
function aplicarFechamento(raiz, opcoes = {}) {
    const executar = opcoes.executar || executarPadrao;
    const plataforma = opcoes.plataforma || process.platform;
    const { arquivos, pastas } = alvosComFallback(raiz, opcoes);
    const anteriores = Array.isArray(opcoes.somenteLeituraAnterior)
        ? opcoes.somenteLeituraAnterior
        : arquivos.filter((rel) => ehSomenteLeitura(path.join(raiz, ...rel.split('/'))));
    const semNegacao = [];

    if (plataforma === 'win32') {
        const usuario = usuarioAtual(opcoes);
        if (!usuario) {
            throw new Error('Não consegui identificar o usuário atual para fechar a ACL da trava.');
        }
        // Somente leitura em cada arquivo. attrib aceita UM arquivo
        // por chamada e devolve código 0 mesmo no erro de formato
        // (verificado no PC do Dawison em 2026-12-18: com vários
        // arquivos ele não aplicava nada), então é arquivo a arquivo
        // e conferindo o atributo depois — sem conferir, a trava
        // seria só a ACL, que ferramenta Node com token de
        // administrador fura via backup semantics. O somente
        // leitura, esse sim, barra até o Node (EPERM).
        for (const rel of arquivos) {
            const abs = path.join(raiz, ...rel.split('/'));
            executar('attrib', ['+R', abs]);
            if (!opcoes.executar && !ehSomenteLeitura(abs)) {
                throw new Error('Não consegui marcar somente leitura em ' + rel + '.');
            }
        }
        // ACE de negação via PowerShell, máscara exata sem
        // Synchronize (ver textoScriptNegacao — `icacls /deny`
        // negava Synchronize junto e cegava a leitura do app sem
        // elevação, bug de 2026-12-29). Explícita em cada pasta E
        // em cada arquivo: só herdada da pasta contexto/, o
        // attrib -R passava (verificado no PC do Dawison em
        // 2026-12-18); explícita no arquivo, barra. O script
        // remove a negação anterior do usuário antes de gravar a
        // nossa (idempotente ao reaplicar, migra a máscara antiga).
        //
        // Degradação por alvo (bug real de 2026-12-18 19:37): arquivo
        // criado pelo agente com token de administrador tem dono
        // BUILTIN\\Administradores e o Gerenciador, sem elevação, não
        // altera a DACL dele — acesso negado. Travar NÃO aborta por
        // isso: nesse alvo valem somente leitura (attrib funciona
        // com o Modify de usuários autenticados, verificado no PC)
        // + segurador + vigia/snapshot, e o alvo entra em
        // `semNegacao` no registro, para o destravar não tentar
        // remover o que nunca foi aplicado e para a tela avisar que
        // a trava ficou degradada. Outro erro que não acesso negado
        // continua abortando.
        const alvos = [
            ...arquivos.map((rel) => ({
                rel, abs: path.join(raiz, ...rel.split('/')), heranca: false,
            })),
            ...pastas.map((rel) => ({
                rel, abs: path.join(raiz, ...rel.split('/')), heranca: true,
            })),
        ];
        const resultados = aplicarNegacaoEmLote(alvos, usuario, executar);
        for (const alvo of alvos) {
            const resultado = resultados.get(alvo.abs);
            if (resultado === 'negado') {
                semNegacao.push(alvo.rel);
            } else if (resultado !== 'ok') {
                throw new Error(
                    'Não consegui aplicar a negação da trava em ' + alvo.rel
                    + ': ' + String(resultado).replace(/^erro:/, ''),
                );
            }
        }
    } else {
        for (const rel of arquivos) {
            const abs = path.join(raiz, ...rel.split('/'));
            fs.chmodSync(abs, fs.statSync(abs).mode & ~0o222);
        }
        // Pastas por último, da mais funda para a mais rasa.
        for (const rel of [...pastas].sort((a, b) => b.length - a.length)) {
            const abs = path.join(raiz, ...rel.split('/'));
            fs.chmodSync(abs, fs.statSync(abs).mode & ~0o222);
        }
    }
    return { arquivos, pastas, somenteLeituraAnterior: anteriores, semNegacao: semNegacao.sort() };
}

/**
 * Remove o fechamento físico e restaura o estado anterior:
 * some a ACE de negação e o somente leitura volta a ser só o que
 * já era antes de travar. A ordem importa: ACL primeiro (senão o
 * attrib pode ser barrado pela própria negação de WA).
 */
function removerFechamento(raiz, opcoes = {}) {
    const executar = opcoes.executar || executarPadrao;
    const plataforma = opcoes.plataforma || process.platform;
    const anteriores = new Set(opcoes.somenteLeituraAnterior || []);
    const falhasNegacao = [];
    let arquivos;
    let pastas;

    if (plataforma === 'win32') {
        const usuario = usuarioAtual(opcoes);
        if (!usuario) {
            throw new Error('Não consegui identificar o usuário atual para abrir a ACL da trava.');
        }
        // ACE de negação PRIMEIRO, listagem depois. Na ordem antiga
        // (listar antes), com a negação ativa contexto/ não listava
        // no token do app, a lista vinha só com AGENTS.md e o
        // attrib -R nunca chegava em contexto/ (bug do teste real
        // de 2026-12-18). Se mesmo sem a negação a listagem falhar,
        // vale a lista guardada no registro; sem ela, erro alto e
        // a trava continua registrada para tentar de novo.
        //
        // Com `semNegacao` conhecido (registro novo), remove a
        // negação alvo a alvo da lista guardada, pulando onde ela
        // nunca foi aplicada (dono Administradores) e onde a
        // consulta de ACL mostra que já saiu. Falha removendo onde
        // a negação existe de verdade não aborta no meio: coleta,
        // restaura o somente leitura de todos e falha alto no fim,
        // com a trava ainda registrada. Registro antigo, sem o
        // campo, mantém a remoção em bloco de antes.
        if (Array.isArray(opcoes.semNegacao)) {
            const semNegacao = new Set(normalizarRelativos(opcoes.semNegacao));
            const conhecidos = [
                ...normalizarRelativos(opcoes.pastasConhecidas),
                ...normalizarRelativos(opcoes.arquivosConhecidos),
            ];
            if (conhecidos.length === 0) {
                conhecidos.push('contexto');
                if (fs.existsSync(path.join(raiz, 'AGENTS.md'))) {
                    conhecidos.push('AGENTS.md');
                }
            }
            for (const rel of [...new Set(conhecidos)]) {
                if (semNegacao.has(rel)) {
                    continue;
                }
                const abs = path.join(raiz, ...rel.split('/'));
                if (!fs.existsSync(abs)) {
                    continue;
                }
                if (temNegacaoExplicita(abs, usuario, executar) === false) {
                    continue;
                }
                try {
                    executar('icacls', [abs, '/remove:d', usuario]);
                } catch (erro) {
                    falhasNegacao.push(rel + ' (' + erro.message + ')');
                }
            }
        } else {
            executar('icacls', [pastaContexto(raiz), '/remove:d', usuario, '/T', '/C']);
            const agents = path.join(raiz, 'AGENTS.md');
            if (fs.existsSync(agents)) {
                executar('icacls', [agents, '/remove:d', usuario]);
            }
        }
        ({ arquivos, pastas } = alvosComFallback(raiz, opcoes));
        for (const rel of arquivos) {
            if (anteriores.has(rel)) {
                continue;
            }
            const abs = path.join(raiz, ...rel.split('/'));
            if (!fs.existsSync(abs)) {
                continue;
            }
            executar('attrib', ['-R', abs]);
        }
    } else {
        // POSIX: abre a pasta contexto/ antes de listar, pelo mesmo
        // motivo — pasta sem escrita/leitura não lista o conteúdo.
        const contexto = pastaContexto(raiz);
        try {
            fs.chmodSync(contexto, fs.statSync(contexto).mode | 0o700);
        } catch { /* listarAlvos abaixo acusa com erro claro */ }
        ({ arquivos, pastas } = alvosComFallback(raiz, opcoes));
        for (const rel of pastas) {
            const abs = path.join(raiz, ...rel.split('/'));
            fs.chmodSync(abs, fs.statSync(abs).mode | 0o200);
        }
        for (const rel of arquivos) {
            if (anteriores.has(rel)) {
                continue;
            }
            const abs = path.join(raiz, ...rel.split('/'));
            if (!fs.existsSync(abs)) {
                continue;
            }
            fs.chmodSync(abs, fs.statSync(abs).mode | 0o200);
        }
    }
    // Conferência final: destravar nunca declara sucesso deixando
    // arquivo somente leitura fora dos que já eram antes de travar.
    const restantes = arquivos.filter((rel) => !anteriores.has(rel)
        && fs.existsSync(path.join(raiz, ...rel.split('/')))
        && ehSomenteLeitura(path.join(raiz, ...rel.split('/'))));
    if (restantes.length > 0 || falhasNegacao.length > 0) {
        const partes = [];
        if (falhasNegacao.length > 0) {
            partes.push('não consegui remover a negação da trava em '
                + falhasNegacao.join(', '));
        }
        if (restantes.length > 0) {
            partes.push('continuaram somente leitura ' + restantes.join(', '));
        }
        throw new Error(
            'Destravar não concluiu: ' + partes.join('; ')
            + '. A trava continua registrada; tente destravar de novo.',
        );
    }
    return { arquivos, pastas };
}

/* ---------- Travar / destravar / verificar ---------- */

/**
 * Trava o contexto do projeto: snapshot ANTES de fechar, estado
 * persistido, fechamento físico. Se o fechamento falhar no meio,
 * tenta desfazer e não marca como travado.
 */
function travar(dadosDir, pasta, opcoes = {}) {
    const raiz = resolverRaiz(pasta);
    exigirContexto(raiz);
    const estado = carregarTravas(dadosDir);
    const chave = chaveProjeto(raiz);
    const existente = estado.projetos[chave];
    if (existente && existente.travado) {
        return {
            raiz,
            travado: true,
            jaEstava: true,
            registro: existente,
            semNegacao: normalizarRelativos(existente.semNegacao),
        };
    }
    const snapshot = tirarSnapshot(raiz, opcoes);
    const somenteLeituraAnterior = Array.isArray(opcoes.somenteLeituraAnterior)
        ? opcoes.somenteLeituraAnterior
        : Object.keys(snapshot).filter(
            (rel) => ehSomenteLeitura(path.join(raiz, ...rel.split('/'))),
        );
    let fechamento;
    try {
        fechamento = aplicarFechamento(raiz, { ...opcoes, somenteLeituraAnterior });
    } catch (erro) {
        try {
            removerFechamento(raiz, {
                ...opcoes,
                somenteLeituraAnterior,
                arquivosConhecidos: Object.keys(snapshot),
                pastasConhecidas: pastasDosArquivos(Object.keys(snapshot)),
                // Desfazer tenta remover negação de todos os alvos
                // conhecidos, coletando acesso negado sem abortar
                // antes do attrib -R.
                semNegacao: [],
            });
        } catch { /* desfazer é melhor esforço; o erro original é o que vale */ }
        throw new Error('Não consegui travar o contexto: ' + erro.message);
    }
    const registro = {
        raiz,
        nome: opcoes.nome || path.basename(raiz),
        travado: true,
        travadoEm: new Date().toISOString(),
        snapshot,
        // Lista guardada: enquanto travado, snapshot/segurador/
        // reaplicar usam ela se contexto/ não puder ser listada
        // no token do app, em vez de lista parcial silenciosa.
        arquivos: fechamento.arquivos,
        pastas: fechamento.pastas,
        somenteLeituraAnterior: fechamento.somenteLeituraAnterior,
        // Alvos onde a ACE de negação não pôde ser aplicada (dono
        // Administradores, app sem elevação): trava degradada
        // nesses itens, só somente leitura + segurador + vigia.
        semNegacao: fechamento.semNegacao || [],
    };
    estado.projetos[chave] = registro;
    salvarTravas(dadosDir, estado);
    return {
        raiz,
        travado: true,
        jaEstava: false,
        registro,
        semNegacao: registro.semNegacao,
        degradado: registro.semNegacao.length > 0,
    };
}

/**
 * Destrava: remove o fechamento, restaura o estado anterior e
 * limpa o registro. Só marca destravado depois que a abertura
 * física deu certo — se falhar, continua travado para tentar de
 * novo, nunca meio-aberto achando que abriu.
 */
function destravar(dadosDir, pasta, opcoes = {}) {
    const raiz = resolverRaiz(pasta);
    const estado = carregarTravas(dadosDir);
    const chave = chaveProjeto(raiz);
    const registro = estado.projetos[chave];
    if (!registro || !registro.travado) {
        return { raiz, travado: false, jaEstava: true };
    }
    removerFechamento(raiz, {
        ...opcoes,
        somenteLeituraAnterior: registro.somenteLeituraAnterior || [],
        arquivosConhecidos: arquivosDoRegistro(registro),
        pastasConhecidas: pastasDoRegistro(registro),
        // Registro antigo sem o campo: undefined mantém a remoção
        // em bloco; registro novo remove só onde aplicou.
        semNegacao: Array.isArray(registro.semNegacao) ? registro.semNegacao : undefined,
    });
    delete estado.projetos[chave];
    salvarTravas(dadosDir, estado);
    return { raiz, travado: false, jaEstava: false };
}

/**
 * Compara o contexto atual com o snapshot guardado ao travar.
 * É o que detecta mudança com a trava ligada — inclusive com o
 * Gerenciador fechado, ao reabrir.
 */
function verificarTravado(dadosDir, pasta, opcoes = {}) {
    const raiz = resolverRaiz(pasta);
    const registro = registroDoProjeto(dadosDir, raiz);
    if (!registro || !registro.travado) {
        return { raiz, travado: false, diferencas: null };
    }
    const diferencas = compararSnapshots(
        registro.snapshot || {},
        tirarSnapshot(raiz, { ...opcoes, arquivosConhecidos: arquivosDoRegistro(registro) }),
    );
    return {
        raiz,
        travado: true,
        registro,
        diferencas,
        semNegacao: normalizarRelativos(registro.semNegacao),
    };
}

/**
 * Reaplica o fechamento de todos os projetos travados (abertura
 * do Gerenciador) e devolve o que mudou enquanto ele estava
 * fechado, para notificar. Projeto que sumiu do disco não derruba
 * a abertura: entra como erro no relatório.
 */
function reaplicarTravas(dadosDir, opcoes = {}) {
    const estado = carregarTravas(dadosDir);
    const relatorio = [];
    for (const registro of Object.values(estado.projetos)) {
        if (!registro || !registro.travado || !registro.raiz) {
            continue;
        }
        try {
            const { diferencas } = verificarTravado(dadosDir, registro.raiz);
            const fechamento = aplicarFechamento(registro.raiz, {
                ...opcoes,
                somenteLeituraAnterior: registro.somenteLeituraAnterior || [],
                arquivosConhecidos: arquivosDoRegistro(registro),
                pastasConhecidas: pastasDoRegistro(registro),
            });
            // Reaplicar sem erro mesmo degradado; se o conjunto sem
            // negação mudou (arquivo novo do agente, dono trocado),
            // o registro acompanha para o destravar e para a tela.
            const semNegacao = fechamento.semNegacao || [];
            if (JSON.stringify(normalizarRelativos(registro.semNegacao))
                !== JSON.stringify(semNegacao)) {
                registro.semNegacao = semNegacao;
                salvarTravas(dadosDir, estado);
            }
            relatorio.push({
                raiz: registro.raiz,
                nome: registro.nome,
                diferencas,
                semNegacao,
                erro: null,
            });
        } catch (erro) {
            relatorio.push({
                raiz: registro.raiz,
                nome: registro.nome,
                diferencas: null,
                erro: erro.message,
            });
        }
    }
    return relatorio;
}


/* ---------- Segurador (FileShare.Read) ---------- */

/**
 * Arquivos absolutos de todos os projetos travados, para o
 * segurador manter abertos em leitura compartilhada.
 */
function arquivosParaSegurar(dadosDir, opcoes = {}) {
    const estado = carregarTravas(dadosDir);
    const arquivos = [];
    for (const registro of Object.values(estado.projetos)) {
        if (!registro || !registro.travado || !registro.raiz) {
            continue;
        }
        // União da lista guardada com a listagem atual: se contexto/
        // não listar no token do app, a guardada segura os arquivos
        // (era só AGENTS.md na sessão do bug); se listar, arquivo
        // novo forçado com a trava ligada entra também.
        const rels = new Set(arquivosDoRegistro(registro));
        try {
            for (const rel of listarAlvos(registro.raiz, opcoes).arquivos) {
                rels.add(rel);
            }
        } catch {
            // Sem listagem vale a lista guardada; projeto que sumiu
            // o relatório de abertura já avisa.
        }
        for (const rel of rels) {
            arquivos.push(path.join(registro.raiz, ...rel.split('/')));
        }
    }
    return arquivos;
}

/**
 * Script PowerShell do segurador, gravado pelo processo principal
 * em dados/ e executado enquanto houver projeto travado. Abre
 * cada arquivo com FileShare.Read (ler liberado para todos,
 * escrever/apagar barrado para qualquer processo, inclusive Node
 * com backup semantics) e morre junto com o processo pai — nunca
 * fica órfão segurando arquivo depois que o Gerenciador fecha.
 */
function textoSegurador() {
    // CreateFile nativo com FILE_FLAG_BACKUP_SEMANTICS: o
    // [IO.File]::Open comum é barrado pela própria ACL de negação
    // da trava (verificado no PC do Dawison em 2026-12-18); com
    // backup semantics e o privilégio do administrador, o
    // segurador abre para leitura compartilhada mesmo travado.
    return [
        'param([string]$ListaJson)',
        '$ErrorActionPreference = "SilentlyContinue"',
        'Add-Type -TypeDefinition @"',
        'using System;',
        'using System.Runtime.InteropServices;',
        'using Microsoft.Win32.SafeHandles;',
        'public static class SeguradorNativo {',
        '    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]',
        '    public static extern SafeFileHandle CreateFile(',
        '        string nome, uint acesso, uint compartilhamento, IntPtr seguranca,',
        '        uint disposicao, uint flags, IntPtr modelo);',
        '}',
        '"@',
        '$dados = Get-Content -Raw -LiteralPath $ListaJson | ConvertFrom-Json',
        '$handles = @()',
        'foreach ($arquivo in $dados.arquivos) {',
        '    # GENERIC_READ|SYNCHRONIZE, FILE_SHARE_READ, OPEN_EXISTING,',
        '    # FILE_FLAG_BACKUP_SEMANTICS (decimais: hex grande vira',
        '    # negativo no PowerShell e a conversão para uint32 falha)',
        '    $h = [SeguradorNativo]::CreateFile($arquivo, [uint32]2148532224, [uint32]1, [IntPtr]::Zero, [uint32]3, [uint32]33554432, [IntPtr]::Zero)',
        '    if ($h -and -not $h.IsInvalid) { $handles += $h }',
        '}',
        'while (Get-Process -Id $dados.pai -ErrorAction SilentlyContinue) {',
        '    Start-Sleep -Seconds 2',
        '}',
        'foreach ($h in $handles) { try { $h.Close() } catch { } }',
        '',
    ].join('\r\n');
}

/* ---------- Vigia de alterações externas ---------- */

/**
 * Decisão pura do vigia, testável sem Electron nem fs.watch:
 * dada a linha de base, o snapshot atual, se está travado e se
 * houve gravação do próprio Gerenciador agora há pouco, decide
 * notificar ou suprimir e qual é a nova linha de base.
 *
 * - Sem diferença: nada.
 * - Gravação própria (janela de supressão): ressincroniza em
 *   silêncio — o que o Dawison faz na tela já vira toast.
 * - Travado e mudou: alerta grave (mudou com a trava ligada).
 * - Destravado e mudou fora do Gerenciador: alteração externa
 *   (a IA no checkpoint, ou edição manual fora do app — de fora
 *   não dá para distinguir, e a notificação diz isso).
 */
function avaliarMudanca({ base, atual, travado, gravacaoPropriaAte, agora }) {
    const diferencas = compararSnapshots(base || {}, atual || {});
    if (diferencas.total === 0) {
        return { notificar: false, tipo: null, diferencas, novaBase: atual };
    }
    const instante = typeof agora === 'number' ? agora : Date.now();
    if (gravacaoPropriaAte && instante <= gravacaoPropriaAte) {
        return { notificar: false, tipo: 'propria', diferencas, novaBase: atual };
    }
    return {
        notificar: true,
        tipo: travado ? 'trava' : 'externa',
        diferencas,
        novaBase: atual,
    };
}

/**
 * Vigia um conjunto de projetos: fs.watch na pasta contexto/
 * (recursivo onde a plataforma permite) e na raiz filtrando
 * AGENTS.md, com debounce e comparação de hashes — evento de
 * watch sem mudança de conteúdo não notifica. `aoNotificar`
 * recebe { raiz, nome, tipo, diferencas, resumo }.
 */
function criarVigia({ dadosDir, aoNotificar, debounceMs = 700 }) {
    const vigiados = new Map(); // chave -> { raiz, nome, base, gravacaoPropriaAte, observadores, temporizador }

    function fecharObservadores(item) {
        for (const observador of item.observadores) {
            try { observador.close(); } catch { /* já fechado */ }
        }
        item.observadores = [];
        if (item.temporizador) {
            clearTimeout(item.temporizador);
            item.temporizador = null;
        }
    }

    function conferir(item) {
        let atual;
        try {
            const registro = registroDoProjeto(dadosDir, item.raiz);
            atual = tirarSnapshot(item.raiz, {
                arquivosConhecidos: arquivosDoRegistro(registro),
            });
        } catch {
            return; // ilegível agora: mantém a base, próximo evento confere
        }
        if (item.base === null) {
            item.base = atual; // primeira leitura boa vira base, sem acusar
            return;
        }
        const decisao = avaliarMudanca({
            base: item.base,
            atual,
            travado: estaTravado(dadosDir, item.raiz),
            gravacaoPropriaAte: item.gravacaoPropriaAte,
            agora: Date.now(),
        });
        item.base = decisao.novaBase;
        if (decisao.notificar && typeof aoNotificar === 'function') {
            aoNotificar({
                raiz: item.raiz,
                nome: item.nome,
                tipo: decisao.tipo,
                diferencas: decisao.diferencas,
                resumo: resumirDiferencas(decisao.diferencas),
            });
        }
    }

    function agendar(item) {
        if (item.temporizador) {
            clearTimeout(item.temporizador);
        }
        item.temporizador = setTimeout(() => {
            item.temporizador = null;
            conferir(item);
        }, debounceMs);
        if (item.temporizador.unref) {
            item.temporizador.unref();
        }
    }

    function vigiar(pasta, nome) {
        let raiz;
        try {
            raiz = resolverRaiz(pasta);
            exigirContexto(raiz);
        } catch {
            return null; // projeto sem contexto/ não entra no vigia
        }
        const chave = chaveProjeto(raiz);
        const existente = vigiados.get(chave);
        if (existente) {
            if (nome) existente.nome = nome;
            return existente;
        }
        let base;
        try {
            const registro = registroDoProjeto(dadosDir, raiz);
            base = tirarSnapshot(raiz, {
                arquivosConhecidos: arquivosDoRegistro(registro),
            });
        } catch {
            base = null; // ilegível ao entrar: conferir() fixa a base depois
        }
        const item = {
            raiz,
            nome: nome || path.basename(raiz),
            base,
            gravacaoPropriaAte: 0,
            observadores: [],
            temporizador: null,
        };
        vigiados.set(chave, item);
        const observar = (alvo, opcoesWatch, filtro) => {
            try {
                const observador = fs.watch(alvo, opcoesWatch, (_evento, nomeArquivo) => {
                    if (filtro && nomeArquivo && !filtro(String(nomeArquivo))) {
                        return;
                    }
                    agendar(item);
                });
                observador.on('error', () => { /* pasta removida: silêncio, sem derrubar */ });
                item.observadores.push(observador);
            } catch {
                // Sem watch nesta plataforma/pasta: conferir() manual e
                // a reverificação ao abrir continuam valendo.
            }
        };
        observar(pastaContexto(raiz), { recursive: true });
        observar(raiz, {}, (nomeArquivo) => nomeArquivo === 'AGENTS.md');
        return item;
    }

    /** Marca gravação do próprio Gerenciador: suprime a notificação
     * e ressincroniza a base ao fim da gravação. */
    function marcarGravacaoPropria(pasta) {
        let raiz;
        try {
            raiz = resolverRaiz(pasta);
        } catch {
            return;
        }
        const item = vigiados.get(chaveProjeto(raiz)) || vigiar(raiz);
        if (item) {
            item.gravacaoPropriaAte = Date.now() + JANELA_SUPRESSAO_MS;
        }
    }

    function ressincronizar(pasta) {
        let raiz;
        try {
            raiz = resolverRaiz(pasta);
        } catch {
            return;
        }
        const item = vigiados.get(chaveProjeto(raiz));
        if (!item) {
            return;
        }
        try {
            const registro = registroDoProjeto(dadosDir, raiz);
            item.base = tirarSnapshot(raiz, {
                arquivosConhecidos: arquivosDoRegistro(registro),
            });
        } catch { /* mantém a base anterior */ }
        // Base ressincronizada: evento tardio da própria gravação não
        // acusa diferença, então a janela de supressão pode fechar já
        // (alteração externa logo depois volta a notificar).
        item.gravacaoPropriaAte = 0;
    }

    /** Conferência imediata de todos (ex.: janela ganhou foco). */
    function conferirTodos() {
        for (const item of vigiados.values()) {
            conferir(item);
        }
    }

    function parar() {
        for (const item of vigiados.values()) {
            fecharObservadores(item);
        }
        vigiados.clear();
    }

    return { vigiar, marcarGravacaoPropria, ressincronizar, conferirTodos, parar };
}

module.exports = {
    VERSAO_TRAVAS,
    NOME_ARQUIVO_TRAVAS,
    JANELA_SUPRESSAO_MS,
    resolverRaiz,
    pastaContexto,
    chaveProjeto,
    listarAlvos,
    tirarSnapshot,
    compararSnapshots,
    resumirDiferencas,
    carregarTravas,
    salvarTravas,
    registroDoProjeto,
    estaTravado,
    aplicarFechamento,
    removerFechamento,
    ehAcessoNegado,
    temNegacaoExplicita,
    travar,
    destravar,
    verificarTravado,
    reaplicarTravas,
    arquivosParaSegurar,
    textoSegurador,
    textoScriptNegacao,
    avaliarMudanca,
    criarVigia,
};
