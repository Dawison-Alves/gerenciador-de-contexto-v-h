'use strict';

/**
 * Fila de tarefas do git (1.7.0).
 *
 * Arquivo: `<contexto>/fila-git.md`, markdown, um item por tarefa:
 *
 *   ## G-001 — commit
 *   - Status: preparada
 *   - Mensagem: feat: seletor de projetos na lateral
 *   - Arquivos: tela/painel.js, tela/index.html
 *
 * Tipos: commit, commit+push, versao, tag, release — o cabeçalho
 * gerado lista só os tipos que o projeto permite (1.8.3): sem
 * `release` em projeto sem release com anexo, sem `tag`/`release`
 * em pré-alfa.
 * Status: preparada, falhou (com `- Erro: ...` anotado).
 * Campos opcionais: Mensagem, Arquivos, Versao sugerida, Motivo,
 * Changelog (entrada preparada, pode ter várias linhas indentadas),
 * Erro.
 *
 * O agente prepara as tarefas no fim de tarefa coerente e no
 * checkpoint "atualize o contexto" — uma tarefa para cada commit que
 * ele faria. A fila é caixa de tarefas do usuário, não trabalho da
 * IA: a IA só deposita tarefas; não confere a fila, não a lê no
 * início de sessão, não avisa pendente/falhou e não cobra status. O
 * Gerenciador apaga a tarefa só depois da execução com sucesso; se
 * falhar, a tarefa fica marcada "falhou" com o erro. Tarefa
 * preparada e ainda não executada é alteração não commitada neste
 * arquivo: não é sujeira, não se descarta e não se apaga por conta
 * própria.
 *
 * Escrita atômica (temporário + renomear), como no resto do núcleo.
 * A escrita é CIRÚRGICA (1.8.2): remover/marcar/adicionar mexe só no
 * bloco daquela tarefa e preserva o resto do arquivo byte a byte —
 * cabeçalho com a descrição do formato incluído. O exemplo de formato
 * no cabeçalho vive em blockquote (`> ## G-001 — commit`) e nunca é
 * lido como tarefa.
 */

const fs = require('node:fs');
const path = require('node:path');
const eol = require('./eol');

const NOME_ARQUIVO = 'fila-git.md';

/**
 * Quebras de linha do arquivo da fila: sempre CRLF, igual ao resto do
 * contexto aplicado. Normaliza qualquer mistura (CRLF, LF, CR) para
 * CRLF sem tocar no conteúdo das linhas.
 */
function paraCrlf(texto) {
    return eol.normalizarParaCrlf(texto);
}
const TIPOS = ['commit', 'commit+push', 'versao', 'tag', 'release'];
const STATUS = ['preparada', 'falhou'];

/**
 * Tipos de tarefa que o projeto permite, conforme estágio e forma de
 * publicar: pré-alfa não tem tag nem release; release só em projeto
 * cuja publicação é tag + release com anexo.
 */
function tiposPermitidos(estagio, publicar) {
    const tipos = ['commit', 'commit+push', 'versao'];
    if (estagio !== 'pre-alfa') {
        tipos.push('tag');
        if (publicar === 'tag-release') {
            tipos.push('release');
        }
    }
    return tipos;
}

/** Cabeçalho de formato listando só os tipos permitidos do projeto. */
function cabecalhoFila(tipos) {
    const permitidos = (Array.isArray(tipos) && tipos.length ? tipos : TIPOS)
        .filter((tipo) => TIPOS.includes(tipo));
    const linhas = [
        '# Fila do git',
        '',
        '> **Só existe no modo manual.** No modo automático este arquivo não existe e',
        '> não se procura.',
        '> Tarefas de git preparadas pelo agente — uma para cada commit que ele faria —',
        '> no fim de tarefa coerente e no checkpoint "atualize o contexto". Quem',
        '> executa e quem apaga cada tarefa após a execução com sucesso é o',
        '> Gerenciador/usuário, nunca o agente. Se a execução falhar, a tarefa fica',
        '> marcada como "falhou" com o erro anotado.',
        '> Tarefa preparada e ainda não executada é alteração **não commitada** neste',
        '> arquivo: não é sujeira, não se descarta e não se apaga por conta própria.',
        '> A fila é caixa de tarefas do usuário, não trabalho da IA: a IA só',
        '> deposita tarefas; não confere a fila, não a lê no início de sessão,',
        '> não avisa pendente/falhou e não cobra status.',
        '>',
        '> Formato de cada tarefa:',
        '>',
        '> ## G-001 — commit',
        '> - Status: preparada',
        '> - Mensagem: feat: descrição curta',
        '> - Arquivos: caminho/do/arquivo.js, outro/arquivo.md',
        '>',
        '> Tipos: ' + permitidos.join(', ') + '.',
    ];
    if (permitidos.includes('versao')) {
        linhas.push(
            '> Tarefa de versão leva também "- Versão sugerida:", "- Motivo:" e',
            '> "- Changelog:" com a entrada preparada.',
        );
    }
    linhas.push('');
    return linhas.join('\n');
}

const CABECALHO = cabecalhoFila(TIPOS);

/**
 * Atualiza o cabeçalho de uma fila existente para os tipos do projeto,
 * preservando as tarefas. Só mexe em cabeçalho reconhecido
 * (o gerado pelo Gerenciador); prefixo reescrito pelo usuário fica
 * como está. Trabalha em LF; quem grava escreve em CRLF.
 */
function atualizarCabecalho(texto, tipos) {
    const limpo = eol.normalizarParaLf(texto);
    const { prefixo, blocos } = dividirFila(limpo);
    if (!prefixo.startsWith('# Fila do git') || !prefixo.includes('Formato de cada tarefa')) {
        return limpo;
    }
    return cabecalhoFila(tipos) + '\n' + blocos.map((bloco) => bloco.texto).join('');
}

function caminhoFila(contextoDir) {
    const limpo = String(contextoDir ?? '').trim();
    if (limpo === '') {
        throw new Error('Pasta do contexto não informada.');
    }
    return path.join(path.resolve(limpo), NOME_ARQUIVO);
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

/** Normaliza o tipo escrito pelo agente (aceita "commit + push", "versão"...). */
function normalizarTipo(valor) {
    const texto = String(valor ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '');
    if (texto === 'commit+push' || texto === 'commit-push') return 'commit+push';
    if (TIPOS.includes(texto)) return texto;
    return 'commit';
}

/**
 * Divide o texto da fila no prefixo (cabeçalho e qualquer texto antes
 * da primeira tarefa) e nos blocos de cada tarefa, preservando cada
 * fatia exata. Título de tarefa é `## G-###` no início da linha — o
 * exemplo em blockquote do cabeçalho (`> ## G-001`) não conta.
 * Trabalha em LF; quem grava escreve em CRLF.
 */
function dividirFila(texto) {
    const limpo = eol.normalizarParaLf(texto);
    const regex = /^##\s+(G-\d+)\s*(?:[—–-]\s*(.+?))?\s*$/gm;
    const inicios = [];
    let casamento;
    while ((casamento = regex.exec(limpo)) !== null) {
        inicios.push({ id: casamento[1], tipoBruto: casamento[2], inicio: casamento.index });
    }
    if (!inicios.length) {
        return { prefixo: limpo, blocos: [] };
    }
    const blocos = inicios.map((item, indice) => ({
        id: item.id,
        tipoBruto: item.tipoBruto,
        texto: limpo.slice(item.inicio, indice + 1 < inicios.length ? inicios[indice + 1].inicio : limpo.length),
    }));
    return { prefixo: limpo.slice(0, inicios[0].inicio), blocos };
}

/** Campos de um bloco de tarefa (o título já veio de `dividirFila`). */
function interpretarBloco(bloco) {
    const tarefa = {
        id: bloco.id,
        tipo: normalizarTipo(bloco.tipoBruto),
        status: 'preparada',
        mensagem: '',
        arquivos: [],
        versaoSugerida: '',
        motivo: '',
        changelog: '',
        erro: '',
    };
    let campoMultilinha = null;
    for (const linha of bloco.texto.split('\n').slice(1)) {
        const campo = linha.match(/^-\s+([^:]+):\s?(.*)$/);
        if (campo) {
            const nome = campo[1].trim().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const valor = campo[2].trim();
            campoMultilinha = null;
            if (nome === 'status') {
                tarefa.status = STATUS.includes(valor.toLowerCase()) ? valor.toLowerCase() : 'preparada';
            } else if (nome === 'mensagem') {
                tarefa.mensagem = valor;
            } else if (nome === 'arquivos') {
                tarefa.arquivos = valor.split(',').map((item) => item.trim()).filter(Boolean);
            } else if (nome === 'versao sugerida' || nome === 'versao') {
                tarefa.versaoSugerida = valor.replace(/^v/, '');
            } else if (nome === 'motivo') {
                tarefa.motivo = valor;
            } else if (nome === 'erro') {
                tarefa.erro = valor;
            } else if (nome === 'changelog') {
                tarefa.changelog = valor;
                campoMultilinha = 'changelog';
            }
            continue;
        }
        // Continuação indentada do campo Changelog (entrada com várias linhas).
        if (campoMultilinha === 'changelog' && /^\s+\S/.test(linha)) {
            tarefa.changelog += '\n' + linha.trim();
        }
    }
    tarefa.changelog = (tarefa.changelog || '').trim();
    return tarefa;
}

/**
 * Lê o markdown da fila e devolve as tarefas na ordem do arquivo.
 * Texto fora dos itens (cabeçalho, comentários) não é tarefa.
 */
function interpretarFila(texto) {
    return dividirFila(texto).blocos.map(interpretarBloco);
}

/** Bloco markdown de uma tarefa (termina com linha em branco). */
function serializarTarefa(tarefa) {
    const partes = [];
    {
        partes.push('## ' + tarefa.id + ' — ' + tarefa.tipo);
        partes.push('- Status: ' + tarefa.status);
        if (tarefa.mensagem) partes.push('- Mensagem: ' + tarefa.mensagem);
        if (tarefa.arquivos && tarefa.arquivos.length) {
            partes.push('- Arquivos: ' + tarefa.arquivos.join(', '));
        }
        if (tarefa.versaoSugerida) partes.push('- Versão sugerida: ' + tarefa.versaoSugerida);
        if (tarefa.motivo) partes.push('- Motivo: ' + tarefa.motivo);
        if (tarefa.changelog) {
            const linhas = eol.dividirLinhas(String(tarefa.changelog).trim());
            partes.push('- Changelog: ' + linhas[0]);
            for (const linha of linhas.slice(1)) {
                partes.push('  ' + linha);
            }
        }
        if (tarefa.erro) partes.push('- Erro: ' + eol.normalizarParaLf(tarefa.erro).replace(/\s*\n\s*/g, ' '));
        partes.push('');
    }
    return partes.join('\n');
}

/** Serializa as tarefas de volta para o markdown da fila (cabeçalho + blocos). */
function serializarFila(tarefas) {
    return CABECALHO + '\n' + (Array.isArray(tarefas) ? tarefas : []).map(serializarTarefa).join('');
}

/** Lê a fila; arquivo ausente = fila vazia (projeto ainda sem o arquivo). */
function lerFila(contextoDir) {
    const caminho = caminhoFila(contextoDir);
    let texto;
    try {
        texto = fs.readFileSync(caminho, 'utf8');
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { caminho, existe: false, tarefas: [] };
        }
        throw erro;
    }
    return { caminho, existe: true, tarefas: interpretarFila(texto) };
}

function gravarFila(contextoDir, tarefas) {
    const caminho = caminhoFila(contextoDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    escreverAtomico(caminho, paraCrlf(serializarFila(tarefas)));
    return { caminho, existe: true, tarefas };
}

/**
 * Lê o arquivo cru para escrita cirúrgica: devolve o texto em LF (e se
 * ele era CRLF, para quem precisar saber). Arquivo ausente devolve
 * `existe: false` (quem chama decide se cria). Ao gravar, a fila sai
 * sempre em CRLF, mesmo se o arquivo estava em LF.
 */
function lerTextoFila(contextoDir) {
    const caminho = caminhoFila(contextoDir);
    try {
        const bruto = fs.readFileSync(caminho, 'utf8');
        return {
            caminho, existe: true, crlf: bruto.includes('\r\n'),
            texto: eol.normalizarParaLf(bruto),
        };
    } catch (erro) {
        if (erro && erro.code === 'ENOENT') {
            return { caminho, existe: false, crlf: false, texto: '' };
        }
        throw erro;
    }
}

function gravarTextoFila(contextoDir, textoLf) {
    const caminho = caminhoFila(contextoDir);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    escreverAtomico(caminho, paraCrlf(textoLf));
    return caminho;
}

/** Próximo ID estável (G-001, G-002...), nunca reutilizando um da fila. */
function proximoId(tarefas) {
    let maior = 0;
    for (const tarefa of tarefas) {
        const numero = Number.parseInt(String(tarefa.id).replace(/^G-/, ''), 10);
        if (Number.isFinite(numero) && numero > maior) {
            maior = numero;
        }
    }
    return 'G-' + String(maior + 1).padStart(3, '0');
}

/**
 * Adiciona uma tarefa preparada (testes e montagem manual) ANEXANDO o
 * bloco ao fim do arquivo — o que já estava lá fica intacto. Sem
 * arquivo (ou arquivo vazio), cria com o cabeçalho de formato.
 */
function adicionarTarefa(contextoDir, campos) {
    const atual = lerTextoFila(contextoDir);
    const tarefas = interpretarFila(atual.texto);
    const entrada = campos && typeof campos === 'object' ? campos : {};
    const tarefa = {
        id: proximoId(tarefas),
        tipo: normalizarTipo(entrada.tipo),
        status: 'preparada',
        mensagem: String(entrada.mensagem ?? '').trim(),
        arquivos: Array.isArray(entrada.arquivos)
            ? entrada.arquivos.map((item) => String(item).trim()).filter(Boolean)
            : [],
        versaoSugerida: String(entrada.versaoSugerida ?? '').trim().replace(/^v/, ''),
        motivo: String(entrada.motivo ?? '').trim(),
        changelog: String(entrada.changelog ?? '').trim(),
        erro: '',
    };
    const base = atual.texto.trim() === '' ? CABECALHO + '\n' : atual.texto.replace(/\n*$/, '\n\n');
    gravarTextoFila(contextoDir, base + serializarTarefa(tarefa), atual.crlf);
    return tarefa;
}

/**
 * Apaga SÓ o bloco da tarefa (execução com sucesso ou exclusão pelo
 * usuário). Cabeçalho, exemplo de formato e as outras tarefas ficam
 * byte a byte como estavam.
 */
function removerTarefa(contextoDir, id) {
    const atual = lerTextoFila(contextoDir);
    if (!atual.existe) {
        return false;
    }
    const { prefixo, blocos } = dividirFila(atual.texto);
    const restantes = blocos.filter((bloco) => bloco.id !== id);
    if (restantes.length === blocos.length) {
        return false;
    }
    gravarTextoFila(contextoDir, prefixo + restantes.map((bloco) => bloco.texto).join(''), atual.crlf);
    return true;
}

/**
 * Mantém a tarefa marcada "falhou", com o erro anotado — editando só
 * as linhas Status/Erro dentro do bloco dela.
 */
function marcarFalha(contextoDir, id, erro) {
    const atual = lerTextoFila(contextoDir);
    if (!atual.existe) {
        return false;
    }
    const { prefixo, blocos } = dividirFila(atual.texto);
    const bloco = blocos.find((item) => item.id === id);
    if (!bloco) {
        return false;
    }
    const mensagemErro = eol.normalizarParaLf(erro ?? 'Falha sem detalhes.').trim().replace(/\s*\n\s*/g, ' ');
    const linhas = bloco.texto.split('\n');
    let viuStatus = false;
    let viuErro = false;
    for (let i = 1; i < linhas.length; i += 1) {
        if (/^-\s+Status:/i.test(linhas[i])) {
            linhas[i] = '- Status: falhou';
            viuStatus = true;
        } else if (/^-\s+Erro:/i.test(linhas[i])) {
            linhas[i] = '- Erro: ' + mensagemErro;
            viuErro = true;
        }
    }
    if (!viuStatus) {
        linhas.splice(1, 0, '- Status: falhou');
    }
    if (!viuErro) {
        const indiceStatus = linhas.findIndex((linha) => /^-\s+Status:/i.test(linha));
        linhas.splice(indiceStatus + 1, 0, '- Erro: ' + mensagemErro);
    }
    bloco.texto = linhas.join('\n');
    gravarTextoFila(contextoDir, prefixo + blocos.map((item) => item.texto).join(''), atual.crlf);
    return true;
}

/** Quantas tarefas esperam execução (o número dos selos). */
function contarEsperando(tarefas) {
    return (Array.isArray(tarefas) ? tarefas : []).length;
}

module.exports = {
    NOME_ARQUIVO,
    TIPOS,
    STATUS,
    CABECALHO,
    tiposPermitidos,
    cabecalhoFila,
    paraCrlf,
    atualizarCabecalho,
    lerTextoFila,
    caminhoFila,
    normalizarTipo,
    dividirFila,
    interpretarFila,
    serializarTarefa,
    serializarFila,
    lerFila,
    gravarFila,
    proximoId,
    adicionarTarefa,
    removerTarefa,
    marcarFalha,
    contarEsperando,
};
