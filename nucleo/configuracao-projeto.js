'use strict';

/**
 * Configuração do projeto (1.7.0) — é DO GERENCIADOR, não do contexto.
 *
 * Arquivo: `<dadosDir>/configuracao-projetos.json`, formato versionado:
 *   { versao: 1, projetos: { <caminho>: { tipo, estagio,
 *       granularidade: { commit, push, versao, tag, release },
 *       comandosSalvos: [{ nome, comando }] } } }
 *
 * Ao salvar, o Gerenciador REESCREVE a seção gerenciada do `AGENTS.md`
 * do projeto (delimitada por marcadores) com as regras daquele projeto:
 * SemVer, estágio, modo automático/manual de cada operação, dever de
 * preparar CHANGELOG e sugestão de versão, e a fila do git. Nenhum
 * arquivo novo para o agente ler, e o resto do AGENTS.md do usuário é
 * preservado exatamente como está.
 */

const fs = require('node:fs');
const path = require('node:path');
const preconfiguracoes = require('./preconfiguracoes');

const VERSAO_CONFIGURACAO = 1;
const MARCADOR_INICIO = '<!-- gerenciador:inicio git-e-versionamento -->';
const MARCADOR_FIM = '<!-- gerenciador:fim git-e-versionamento -->';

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
        fs.writeFileSync(temporario, texto, { encoding: 'utf8' });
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
    const padraoGranularidade = preconfiguracao
        ? preconfiguracao.granularidadePadrao
        : null;
    return {
        tipo: typeof objeto.tipo === 'string' && objeto.tipo.trim() !== ''
            ? objeto.tipo.trim()
            : 'generico',
        estagio: preconfiguracoes.ESTAGIOS.includes(objeto.estagio) ? objeto.estagio : 'pre-alfa',
        granularidade: preconfiguracoes.normalizarGranularidade(objeto.granularidade, padraoGranularidade),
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

/** Configuração de um projeto (padrão genérico/manual se nunca configurou). */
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

/* ---------- Seção gerenciada do AGENTS.md do projeto ---------- */

const ROTULO_OPERACAO = {
    commit: 'commit',
    push: 'git push',
    versao: 'subir o número de versão',
    tag: 'criar a tag da versão',
    release: 'publicar a release',
};

/** Texto da seção que o Gerenciador mantém no AGENTS.md do projeto. */
function textoSecaoGerenciada(configuracao, preconfiguracao) {
    const config = normalizarConfiguracao(configuracao, preconfiguracao);
    const tipo = preconfiguracao || preconfiguracoes.lerPreconfiguracao(config.tipo)
        || { nome: config.tipo, publicar: 'tag', particularidades: '', versaoOnde: [] };
    const estagio = preconfiguracoes.ROTULO_ESTAGIO[config.estagio] || config.estagio;
    const linhas = [
        MARCADOR_INICIO,
        '## Git e versionamento (configurado pelo Gerenciador de Contexto)',
        '',
        '> Esta seção é reescrita pelo Gerenciador ao salvar a configuração do',
        '> projeto. Não edite à mão: mude na tela de configuração do projeto.',
        '',
        '- Tipo de projeto: ' + tipo.nome + '. Estágio do produto: ' + estagio + '.',
    ];
    if (config.estagio === 'pre-alfa') {
        linhas.push('- Pré-alfa é interno e não público: sem tag e sem versão publicada até virar alfa.');
    }
    if (tipo.versaoOnde && tipo.versaoOnde.length) {
        linhas.push('- A versão mora em: '
            + tipo.versaoOnde.map((lugar) => '`' + lugar.arquivo + '`').join(', ') + '.');
    }
    linhas.push(
        '- Publicar neste projeto: ' + (tipo.publicar === 'tag-release'
            ? 'tag + push da tag (a release com instalador nasce da tag, pelo GitHub Actions).'
            : 'tag + push da tag (sem release com anexo).'),
        '- Versionamento SemVer (padrão de mercado): MAJOR = mudança que quebra',
        '  compatibilidade; MINOR = função nova; PATCH = correção de bug e',
        '  reformulação sem quebra. Reformulação que quebra é MAJOR (em 0.x,',
        '  antes do lançamento, quebra sobe o MINOR). Até o lançamento a versão',
        '  é 0.x.x; alfa/beta públicos levam sufixo (-alpha.1, -beta.2); o',
        '  1.0.0 é o lançamento estável. Tag só quando sai versão, nunca a cada',
        '  commit; push pode ser quantas vezes quiser, sem tag.',
        '- Mensagens de commit padronizadas: `feat:` função nova, `fix:`',
        '  correção, aviso de quebra (`feat!:` ou `BREAKING CHANGE`) quando algo',
        '  é incompatível. É dessa classificação que sai a sugestão de versão.',
        '- CHANGELOG: toda versão ganha entrada no `CHANGELOG.md` com o que foi',
        '  adicionado, alterado e corrigido. Prepare a entrada junto com a',
        '  sugestão de número.',
        '- Fila do git: `contexto/fila-git.md`, lida e escrita só no checkpoint',
        '  "atualize o contexto". Uma tarefa para cada commit que você faria,',
        '  com ID estável (G-001, G-002...), tipo (commit, commit+push, versao,',
        '  tag, release), status, mensagem sugerida e arquivos. Tarefa de',
        '  versão leva a versão sugerida, o motivo e a entrada do CHANGELOG',
        '  preparada. O Gerenciador apaga a tarefa após a execução com sucesso;',
        '  no git o arquivo está sempre limpo.',
        '- O que você faz sozinho e o que espera o usuário no Gerenciador:',
    );
    for (const operacao of preconfiguracoes.OPERACOES) {
        const modo = config.granularidade[operacao];
        linhas.push('  - ' + ROTULO_OPERACAO[operacao] + ': '
            + (modo === 'automatico'
                ? 'automático — você decide e executa, registrando no CHANGELOG o que fez e por quê.'
                : 'manual — você prepara a tarefa na fila com a sugestão e a justificativa; quem executa é o usuário, pelo Gerenciador.'));
    }
    if (tipo.particularidades) {
        linhas.push('- Particularidade do tipo: ' + tipo.particularidades);
    }
    linhas.push(MARCADOR_FIM);
    return linhas.join('\n');
}

/**
 * Reescreve só a seção gerenciada do AGENTS.md da raiz do projeto,
 * preservando todo o resto do arquivo. Sem AGENTS.md, cria um só com a
 * seção. Respeita o fim de linha predominante do arquivo (CRLF/LF).
 */
function reescreverAgents(raizProjeto, configuracao, preconfiguracao) {
    const raiz = path.resolve(String(raizProjeto ?? '').trim());
    if (!raiz || !fs.existsSync(raiz)) {
        throw new Error('Pasta do projeto não encontrada.');
    }
    const caminho = path.join(raiz, 'AGENTS.md');
    const secao = textoSecaoGerenciada(configuracao, preconfiguracao);
    let atual = '';
    try {
        atual = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (!erro || erro.code !== 'ENOENT') {
            throw erro;
        }
    }
    const crlf = atual.includes('\r\n');
    const secaoFinal = crlf ? secao.replace(/\n/g, '\r\n') : secao;
    const quebra = crlf ? '\r\n' : '\n';
    let novo;
    const inicio = atual.indexOf(MARCADOR_INICIO);
    const fim = atual.indexOf(MARCADOR_FIM);
    if (inicio !== -1 && fim !== -1 && fim > inicio) {
        novo = atual.slice(0, inicio) + secaoFinal + atual.slice(fim + MARCADOR_FIM.length);
    } else if (atual.trim() === '') {
        novo = secaoFinal + quebra;
    } else {
        novo = atual.replace(/\s+$/, '') + quebra + quebra + secaoFinal + quebra;
    }
    escreverAtomico(caminho, novo);
    return { caminho, criou: atual === '' };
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
    textoSecaoGerenciada,
    reescreverAgents,
};
