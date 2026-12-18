'use strict';

/**
 * Configuração do projeto (1.7.0) — é DO GERENCIADOR, não do contexto.
 *
 * Arquivo: `<dadosDir>/configuracao-projetos.json`, formato versionado:
 *   { versao: 1, projetos: { <caminho>: { tipo, estagio,
 *       modoAgente: 'automatico'|'manual',
 *       granularidade: { commit, push, versao, tag, release },
 *       comandosSalvos: [{ nome, comando }] } } }
 *
 * Modo de agente (1.8.3): só Automático e Manual — o Personalizado e
 * os campos individuais ficam para depois. Automático é o padrão (uso
 * de hoje: o agente commita direto, sem fila do git); Manual põe tudo
 * na fila. Migração: configuração salva como Personalizado/mista (ou
 * antiga, só com granularidade) vira Manual se qualquer operação
 * estava manual — preserva a fila e o lado seguro — e Automático se
 * nenhuma estava. A granularidade continua salva, derivada do modo,
 * para o painel de versionamento saber quem faz cada operação.
 *
 * Ao salvar a configuração, o Gerenciador reescreve os DOIS lugares que
 * já falam de git no `AGENTS.md` do projeto — sem seção separada
 * (1.8.3, fim da contradição achada em teste real com DeepSeek):
 *   a) PERMISSÕES (antiga Autorização, no Posicionamento): quem executa
 *      conforme o modo, mais tipo/estágio/versionamento do projeto.
 *      Permissões só muda pelos modos do Gerenciador, nunca à mão.
 *   b) CHECKLIST DE CHECKPOINT (nos Comandos): cada alteração é um
 *      commit e no fim do checkpoint um git push — no Automático o
 *      agente faz; no Manual cada commit vira tarefa na fila e o push
 *      fecha a última como `commit+push`.
 * Os trechos são delimitados por marcadores invisíveis para a troca
 * ser cirúrgica e restaurável; o resto do AGENTS fica byte a byte —
 * em especial o Funcionamento do contexto, que o Gerenciador nunca
 * toca. A seção gerenciada antiga (1.7.0–1.8.2), se existir, é
 * removida na primeira aplicação.
 *
 * Contrato do AGENTS (1.8.1): o Gerenciador nunca cria o `AGENTS.md`.
 * Ele entra inteiro, palavra por palavra, na instalação do contexto.
 * Abrir ou adicionar um projeto não escreve no AGENTS. Salvar a
 * configuração só mexe nos trechos de git se já houver um AGENTS.md;
 * sem ele, a configuração fica salva aqui e os trechos só entram
 * depois da instalação.
 */

const fs = require('node:fs');
const path = require('node:path');
const preconfiguracoes = require('./preconfiguracoes');
const eol = require('./eol');

const VERSAO_CONFIGURACAO = 1;
const MARCADOR_INICIO = '<!-- gerenciador:inicio git-e-versionamento -->';
const MARCADOR_FIM = '<!-- gerenciador:fim git-e-versionamento -->';
const MARCADOR_PERMISSOES_INICIO = '<!-- gerenciador:inicio permissoes-git -->';
const MARCADOR_PERMISSOES_FIM = '<!-- gerenciador:fim permissoes-git -->';
const MARCADOR_CHECKPOINT_INICIO = '<!-- gerenciador:inicio checkpoint-git -->';
const MARCADOR_CHECKPOINT_FIM = '<!-- gerenciador:fim checkpoint-git -->';

function caminhoArquivo(dadosDir) {
    const limpo = String(dadosDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta de dados não informada.');
    }
    return path.join(path.resolve(limpo), 'configuracao-projetos.json');
}

function escreverAtomico(caminho, texto) {
    const temporario = path.join(
        path.dirname(caminho),
        '.' + path.basename(caminho) + '.' + process.pid + '.' + Date.now() + '.tmp',
    );
    try {
        fs.writeFileSync(temporario, eol.normalizarSeMarkdown(caminho, texto), { encoding: 'utf8' });
        fs.renameSync(temporario, caminho);
    } catch (erro) {
        try {
            fs.unlinkSync(temporario);
        } catch {
            // O temporário pode nem ter sido criado.
        }
        throw erro;
    }
}

function normalizarConfiguracao(valor, preconfiguracao) {
    const objeto = valor && typeof valor === 'object' ? valor : {};
    const granularidadeBruta = objeto.granularidade && typeof objeto.granularidade === 'object'
        ? objeto.granularidade
        : null;
    const temGranularidadeSalva = granularidadeBruta !== null
        && preconfiguracoes.OPERACOES.some((operacao) => granularidadeBruta[operacao] !== undefined);
    let modoAgente;
    if (preconfiguracoes.MODOS_AGENTE.includes(objeto.modoAgente)) {
        modoAgente = objeto.modoAgente;
    } else if (objeto.modoAgente === 'personalizado' || temGranularidadeSalva) {
        // Migração (1.8.3): Personalizado/mista vira Manual se qualquer
        // operação estava manual (preserva a fila, lado seguro);
        // nenhuma manual vira Automático. Operação ausente numa
        // granularidade antiga continua manual, como era o padrão
        // quando ela foi salva — exceto Personalizado sem detalhe
        // nenhum, que também cai no manual pelo mesmo motivo.
        const detalhe = preconfiguracoes.normalizarGranularidade(
            granularidadeBruta,
            Object.fromEntries(preconfiguracoes.OPERACOES.map((operacao) => [operacao, 'manual'])),
        );
        modoAgente = preconfiguracoes.modoDaGranularidade(detalhe);
    } else {
        // Projeto novo ou nunca configurado: Automático, o padrão de hoje.
        modoAgente = 'automatico';
    }
    return {
        tipo: typeof objeto.tipo === 'string' && objeto.tipo.trim() !== ''
            ? objeto.tipo.trim()
            : 'generico',
        estagio: preconfiguracoes.ESTAGIOS.includes(objeto.estagio) ? objeto.estagio : 'pre-alfa',
        modoAgente,
        granularidade: preconfiguracoes.granularidadeDoModo(modoAgente),
        comandosSalvos: Array.isArray(objeto.comandosSalvos)
            ? objeto.comandosSalvos
                .filter((item) => item && typeof item.nome === 'string' && typeof item.comando === 'string'
                    && item.nome.trim() !== '' && item.comando.trim() !== '')
                .map((item) => ({ nome: item.nome.trim(), comando: item.comando.trim() }))
            : [],
    };
}

function carregarConfiguracoes(dadosDir) {
    const caminho = caminhoArquivo(dadosDir);
    let bruto;
    try {
        bruto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { versao: VERSAO_CONFIGURACAO, projetos: {} };
        }
        throw erro;
    }
    let valor;
    try {
        valor = JSON.parse(bruto);
    } catch {
        throw new Error('O arquivo configuracao-projetos.json está com JSON inválido.');
    }
    const objeto = valor && typeof valor === 'object' ? valor : {};
    const projetos = {};
    if (objeto.projetos && typeof objeto.projetos === 'object') {
        for (const [caminhoProjeto, configuracao] of Object.entries(objeto.projetos)) {
            projetos[caminhoProjeto] = normalizarConfiguracao(configuracao);
        }
    }
    return { versao: VERSAO_CONFIGURACAO, projetos };
}

function salvarConfiguracoes(dadosDir, valor) {
    const caminho = caminhoArquivo(dadosDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const objeto = valor && typeof valor === 'object' ? valor : {};
    const projetos = {};
    if (objeto.projetos && typeof objeto.projetos === 'object') {
        for (const [caminhoProjeto, configuracao] of Object.entries(objeto.projetos)) {
            projetos[caminhoProjeto] = normalizarConfiguracao(configuracao);
        }
    }
    const normalizadas = { versao: VERSAO_CONFIGURACAO, projetos };
    escreverAtomico(caminho, JSON.stringify(normalizadas, null, 2) + '\n');
    return normalizadas;
}

/** Configuração de um projeto (padrão genérico/Automático se nunca configurou). */
function lerConfiguracaoProjeto(dadosDir, caminhoProjeto) {
    const todas = carregarConfiguracoes(dadosDir);
    const salva = todas.projetos[String(caminhoProjeto ?? '').trim()];
    const preconfiguracao = salva ? preconfiguracoes.lerPreconfiguracao(salva.tipo) : null;
    return normalizarConfiguracao(salva, preconfiguracao);
}

function salvarConfiguracaoProjeto(dadosDir, caminhoProjeto, configuracao) {
    const caminhoLimpo = String(caminhoProjeto ?? '').trim();
    if (caminhoLimpo === '') {
        throw new Error('Caminho do projeto não pode ser vazio.');
    }
    const preconfiguracao = configuracao
        ? preconfiguracoes.lerPreconfiguracao(configuracao.tipo)
        : null;
    const todas = carregarConfiguracoes(dadosDir);
    todas.projetos[caminhoLimpo] = normalizarConfiguracao(configuracao, preconfiguracao);
    salvarConfiguracoes(dadosDir, todas);
    return todas.projetos[caminhoLimpo];
}

/* ---------- Permissões e checkpoint conforme o modo (1.8.3) ---------- */

/**
 * Trecho de git das Permissões: quem executa conforme o modo, mais
 * tipo, estágio e versionamento do projeto. É o único trecho das
 * Permissões que o Gerenciador reescreve — o resto (limites,
 * confirmações) fica como está. Delimitado por marcadores.
 */
function textoPermissoesGit(configuracao, preconfiguracao) {
    const config = normalizarConfiguracao(configuracao, preconfiguracao);
    const tipo = preconfiguracao || preconfiguracoes.lerPreconfiguracao(config.tipo)
        || { nome: config.tipo, publicar: 'tag', particularidades: '', versaoOnde: [] };
    const estagio = preconfiguracoes.ROTULO_ESTAGIO[config.estagio] || config.estagio;
    const manual = config.modoAgente === 'manual';
    const linhas = [MARCADOR_PERMISSOES_INICIO];
    if (manual) {
        linhas.push(
            '- **Git:** o agente não executa git. Ele prepara as tarefas na fila',
            '  (`contexto/fila-git.md`) — uma para cada commit que ele faria — e',
            '  quem executa é o usuário, pelo Gerenciador. A fila é caixa de',
            '  tarefas do usuário, não trabalho da IA: a IA só deposita tarefas;',
            '  não confere a fila, não a lê no início de sessão, não avisa',
            '  pendente/falhou e não cobra status. Preparar tarefa no fim de',
            '  tarefa coerente e no checkpoint não é tarefa nova nem exige',
            '  "pode" separado; avisar na resposta o que entrou em cada tarefa.',
            '  Nunca preparar tarefa com `.env`, segredos ou uploads gerados',
            '  (conforme `.gitignore`). Tarefa depositada e ainda não executada',
            '  é alteração não commitada na fila: não é sujeira, não se descarta',
            '  e não se apaga por conta própria.',
        );
    } else {
        linhas.push(
            '- **Git:** o agente controla o repositório. Commit no fim de tarefa coerente e',
            '  no checkpoint não é tarefa nova nem exige "pode" separado; avisar na resposta',
            '  o que entrou no commit. Nunca commitar `.env`, segredos ou uploads gerados',
            '  (conforme `.gitignore`).',
        );
    }
    let publicar;
    if (config.estagio === 'pre-alfa') {
        publicar = 'Publicar: nada por enquanto — pré-alfa é interno e não '
            + 'público, sem tag e sem versão publicada até virar alfa.';
    } else if (tipo.publicar === 'tag-release') {
        publicar = 'Publicar: tag + push da tag (a release com instalador '
            + 'nasce da tag, pelo GitHub Actions).';
    } else {
        publicar = 'Publicar: tag + push da tag (sem release com anexo).';
    }
    const versaoOnde = tipo.versaoOnde && tipo.versaoOnde.length
        ? ' A versão mora em: '
            + tipo.versaoOnde.map((lugar) => '`' + lugar.arquivo + '`').join(', ') + '.'
        : '';
    linhas.push(
        '- **Versionamento:** tipo de projeto ' + tipo.nome + '; estágio ' + estagio
        + '; modo do agente ' + (manual ? 'Manual' : 'Automático') + '.',
        '  ' + publicar + versaoOnde,
        '- **SemVer** (padrão de mercado): MAJOR = mudança que quebra',
        '  compatibilidade; MINOR = função nova; PATCH = correção de bug e',
        '  reformulação sem quebra (em 0.x, antes do lançamento, quebra sobe o',
        '  MINOR). Até o lançamento a versão é 0.x.x; alfa/beta públicos levam',
        '  sufixo (-alpha.1, -beta.2); o 1.0.0 é o lançamento estável. Tag só',
        ...(manual
            ? [
                '  quando sai versão, nunca a cada tarefa; o push entra como',
                '  fechamento da última tarefa do checkpoint (`commit+push`), sem',
                '  tag fora de versão. Mensagens de commit padronizadas: `feat:` função',
            ]
            : [
                '  quando sai versão, nunca a cada commit; push pode ser quantas vezes',
                '  quiser, sem tag. Mensagens de commit padronizadas: `feat:` função',
            ]),
        '  nova, `fix:` correção, aviso de quebra (`feat!:` ou `BREAKING',
        '  CHANGE`) quando algo é incompatível — é dessa classificação que sai',
        '  a sugestão de versão. Toda versão ganha entrada no `CHANGELOG.md`',
        '  (na raiz do projeto; nasce na primeira versão a registrar),',
        ...(manual
            ? [
                '  preparada junto com a sugestão de número na tarefa de versão da',
                '  fila (a tarefa de versão reúne: sugestão de número, entrada no',
                '  `CHANGELOG.md` e a tag a criar).',
                '  Sem repositório git na pasta: avisar o usuário e não preparar',
                '  tarefa de commit, tag ou push; seguir o trabalho sem git até ele',
                '  inicializar o repositório.',
            ]
            : [
                '  preparada junto com a sugestão de número.',
                '  Sem repositório git na pasta: avisar o usuário e não inventar commit,',
                '  tag ou push; seguir o trabalho sem git até ele inicializar o repositório.',
            ]),
    );
    if (tipo.particularidades) {
        linhas.push('- Particularidade do tipo: ' + tipo.particularidades);
    }
    linhas.push(MARCADOR_PERMISSOES_FIM);
    return linhas.join('\n');
}

/**
 * Trecho de git do checklist de checkpoint: cada alteração é um
 * commit e no fim do checkpoint um git push. Automático: o agente
 * faz. Manual: cada commit vira tarefa na fila e o push fecha a
 * última como `commit+push`.
 */
function textoCheckpointGit(configuracao) {
    const config = normalizarConfiguracao(configuracao);
    const linhas = [MARCADOR_CHECKPOINT_INICIO];
    if (config.modoAgente === 'manual') {
        linhas.push(
            '**Git:** cada alteração vira uma tarefa de commit na fila',
            '(`contexto/fila-git.md`) — uma tarefa por assunto (código e docs',
            'juntos; só docs = `docs: ...`), com mensagem curta no imperativo e os',
            'arquivos. No fim do checkpoint, o `git push` fecha a última tarefa',
            'como `commit+push`. Você não executa git: quem executa as tarefas é o',
            'usuário, pelo Gerenciador.',
        );
    } else {
        linhas.push(
            '**Git:** cada alteração é um commit — um commit por assunto (código e',
            'docs juntos; só docs = `docs: ...`); mensagem curta no imperativo. No',
            'fim do checkpoint, um `git push`.',
        );
    }
    linhas.push(MARCADOR_CHECKPOINT_FIM);
    return linhas.join('\n');
}

/** Remove a seção gerenciada antiga (1.7.0–1.8.2), onde ela estiver. */
function removerSecaoGerenciadaAntiga(texto) {
    const inicio = texto.indexOf(MARCADOR_INICIO);
    const fim = texto.indexOf(MARCADOR_FIM);
    if (inicio === -1 || fim === -1 || fim < inicio) {
        return texto;
    }
    const antes = texto.slice(0, inicio).replace(/\s+$/, '');
    const depois = texto.slice(fim + MARCADOR_FIM.length).replace(/^\s+/, '');
    return depois === '' ? antes + '\n' : antes + '\n\n' + depois;
}

/** Troca o trecho entre marcadores; null se os marcadores não existem. */
function substituirEntreMarcadores(texto, inicio, fim, blocoNovo) {
    const a = texto.indexOf(inicio);
    const b = texto.indexOf(fim);
    if (a === -1 || b === -1 || b < a) {
        return null;
    }
    return texto.slice(0, a) + blocoNovo + texto.slice(b + fim.length);
}

/**
 * Aplica o trecho de git das Permissões: renomeia Autorização para
 * Permissões e substitui o bullet de git (ou o trecho entre
 * marcadores) pelo bloco do modo. Sem seção de Permissões, insere o
 * bloco antes de `# Comandos`/`# Funcionamento do contexto`.
 * Só mexe antes do Funcionamento.
 */
function aplicarPermissoesGit(texto, blocoNovo) {
    let resultado = texto.replace(/^## Autorização.*$/m, '## Permissões');
    const entreMarcadores = substituirEntreMarcadores(
        resultado, MARCADOR_PERMISSOES_INICIO, MARCADOR_PERMISSOES_FIM, blocoNovo,
    );
    if (entreMarcadores !== null) {
        return entreMarcadores;
    }
    const limite = resultado.search(/^# Funcionamento do contexto\s*$/m);
    const prefixo = limite === -1 ? resultado : resultado.slice(0, limite);
    const sufixo = limite === -1 ? '' : resultado.slice(limite);
    const cabecalho = prefixo.search(/^## Permissões\s*$/m);
    if (cabecalho !== -1) {
        const resto = prefixo.slice(cabecalho);
        const fimSecaoRel = resto.slice(1).search(/^#{1,2} /m);
        const fimSecao = fimSecaoRel === -1 ? prefixo.length : cabecalho + 1 + fimSecaoRel;
        const secao = prefixo.slice(cabecalho, fimSecao);
        const bullet = secao.search(/^- \*\*Git:\*\*/m);
        if (bullet !== -1) {
            const depoisBullet = secao.slice(bullet);
            const fimBulletRel = depoisBullet.slice(1).search(/^- /m);
            const fimBullet = fimBulletRel === -1
                ? secao.length
                : bullet + 1 + fimBulletRel;
            const novaSecao = secao.slice(0, bullet) + blocoNovo + '\n'
                + secao.slice(fimBullet);
            return prefixo.slice(0, cabecalho) + novaSecao + prefixo.slice(fimSecao) + sufixo;
        }
        const novaSecao = secao.replace(/\s+$/, '') + '\n' + blocoNovo + '\n\n';
        return prefixo.slice(0, cabecalho) + novaSecao + prefixo.slice(fimSecao) + sufixo;
    }
    const ancora = prefixo.search(/^# (Comandos|Funcionamento do contexto)\s*$/m);
    const bloco = '## Permissões\n' + blocoNovo + '\n\n';
    if (ancora !== -1) {
        return prefixo.slice(0, ancora) + bloco + prefixo.slice(ancora) + sufixo;
    }
    return prefixo.replace(/\s+$/, '') + '\n\n' + bloco + sufixo;
}

/**
 * Aplica o trecho de git do checkpoint: substitui o parágrafo
 * `**Git:** ...` dos Comandos (ou o trecho entre marcadores) pelo
 * bloco do modo. Sem o parágrafo, insere antes do Funcionamento.
 */
function aplicarCheckpointGit(texto, blocoNovo) {
    const entreMarcadores = substituirEntreMarcadores(
        texto, MARCADOR_CHECKPOINT_INICIO, MARCADOR_CHECKPOINT_FIM, blocoNovo,
    );
    if (entreMarcadores !== null) {
        return entreMarcadores;
    }
    const limite = texto.search(/^# Funcionamento do contexto\s*$/m);
    const prefixo = limite === -1 ? texto : texto.slice(0, limite);
    const sufixo = limite === -1 ? '' : texto.slice(limite);
    const paragrafo = prefixo.search(/^\*\*Git:\*\*/m);
    if (paragrafo !== -1) {
        const resto = prefixo.slice(paragrafo);
        const fimRel = resto.search(/\n\s*\n/);
        const fim = fimRel === -1 ? prefixo.length : paragrafo + fimRel;
        return prefixo.slice(0, paragrafo) + blocoNovo + prefixo.slice(fim) + sufixo;
    }
    return prefixo.replace(/\s+$/, '') + '\n\n' + blocoNovo + '\n\n' + sufixo;
}

/**
 * Monta o AGENTS com Permissões e checkpoint conforme o modo, sem
 * gravar nada: remove a seção gerenciada antiga, reescreve os dois
 * trechos de git e preserva todo o resto byte a byte (Funcionamento
 * incluído). Texto vazio devolve null (o Gerenciador nunca cria o
 * AGENTS). Sai sempre em CRLF, igual ao resto do contexto aplicado.
 */
function montarAgentsGerenciado(textoAtual, configuracao, preconfiguracao) {
    const atual = String(textoAtual ?? '');
    if (atual.trim() === '') {
        return null;
    }
    let texto = eol.normalizarParaLf(atual);
    texto = removerSecaoGerenciadaAntiga(texto);
    texto = aplicarPermissoesGit(texto, textoPermissoesGit(configuracao, preconfiguracao));
    texto = aplicarCheckpointGit(texto, textoCheckpointGit(configuracao));
    // O marcador de versão diz também o modo de git: a versão atual do
    // contexto é a v-o (obediente), gravada sem acento — v-o-manual ou
    // v-o-automatico. O marcador legado vh-2 (com ou sem modo, com ou
    // sem acento em automático) é aceito na leitura e migrado para
    // v-o ao aplicar a configuração. Sem marcador, nada é inventado.
    const manual = normalizarConfiguracao(configuracao, preconfiguracao).modoAgente === 'manual';
    texto = texto.replace(
        /^<!-- Versão do contexto: (?:vh-2|v-o)(?:-autom[aá]tico|-manual)? -->/m,
        '<!-- Versão do contexto: v-o-' + (manual ? 'manual' : 'automatico') + ' -->',
    );
    return eol.normalizarParaCrlf(texto);
}

/**
 * Reescreve os trechos de git (Permissões e checkpoint) do AGENTS.md
 * da raiz do projeto, preservando todo o resto do arquivo. Sem
 * AGENTS.md (ou com ele vazio), NÃO cria arquivo órfão: devolve
 * `aplicada: false` e os trechos só entram depois da instalação do
 * contexto.
 */
function reescreverAgents(raizProjeto, configuracao, preconfiguracao) {
    const raiz = path.resolve(String(raizProjeto ?? '').trim());
    if (!raiz || !fs.existsSync(raiz)) {
        throw new Error('Pasta do projeto não encontrada.');
    }
    const caminho = path.join(raiz, 'AGENTS.md');
    let atual;
    try {
        atual = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { caminho, criou: false, aplicada: false, motivo: 'sem-agents' };
        }
        throw erro;
    }
    const novo = montarAgentsGerenciado(atual, configuracao, preconfiguracao);
    if (novo === null) {
        return { caminho, criou: false, aplicada: false, motivo: 'agents-vazio' };
    }
    if (novo !== atual) {
        escreverAtomico(caminho, novo);
    }
    return { caminho, criou: false, aplicada: true };
}

module.exports = {
    VERSAO_CONFIGURACAO,
    MARCADOR_INICIO,
    MARCADOR_FIM,
    normalizarConfiguracao,
    carregarConfiguracoes,
    salvarConfiguracoes,
    lerConfiguracaoProjeto,
    salvarConfiguracaoProjeto,
    MARCADOR_PERMISSOES_INICIO,
    MARCADOR_PERMISSOES_FIM,
    MARCADOR_CHECKPOINT_INICIO,
    MARCADOR_CHECKPOINT_FIM,
    textoPermissoesGit,
    textoCheckpointGit,
    removerSecaoGerenciadaAntiga,
    montarAgentsGerenciado,
    reescreverAgents,
};
