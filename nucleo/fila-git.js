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
 * Tipos: commit, commit+push, versao, tag, release.
 * Status: preparada, falhou (com `- Erro: ...` anotado).
 * Campos opcionais: Mensagem, Arquivos, Versao sugerida, Motivo,
 * Changelog (entrada preparada, pode ter várias linhas indentadas),
 * Erro.
 *
 * O agente só lê/escreve este arquivo no checkpoint "atualize o
 * contexto" — uma tarefa para cada commit que ele faria. O Gerenciador
 * apaga a tarefa só depois da execução com sucesso; se falhar, a
 * tarefa fica marcada "falhou" com o erro. Como no git as tarefas
 * estão sempre cumpridas, o arquivo entra no repositório sempre limpo.
 *
 * Escrita atômica (temporário + renomear), como no resto do núcleo.
 */

const fs = require('node:fs');
const path = require('node:path');

const NOME_ARQUIVO = 'fila-git.md';
const TIPOS = ['commit', 'commit+push', 'versao', 'tag', 'release'];
const STATUS = ['preparada', 'falhou'];

const CABECALHO = [
    '# Fila do git',
    '',
    '> Tarefas de git preparadas pelo agente no checkpoint "atualize o',
    '> contexto" — uma para cada commit que ele faria. O Gerenciador apaga',
    '> cada tarefa depois da execução com sucesso; se falhar, a tarefa',
    '> fica marcada como "falhou" com o erro anotado. No git este arquivo',
    '> está sempre limpo: as tarefas commitadas já foram cumpridas.',
    '',
].join('\n');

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
 * Lê o markdown da fila e devolve as tarefas na ordem do arquivo.
 * Texto fora dos itens (cabeçalho, comentários) é ignorado na leitura e
 * preservado na escrita apenas como cabeçalho padrão.
 */
function interpretarFila(texto) {
    const linhas = String(texto ?? '').split(/\r?\n/);
    const tarefas = [];
    let atual = null;
    let campoMultilinha = null;

    const fechar = () => {
        if (atual) {
            atual.changelog = (atual.changelog || '').trim();
            tarefas.push(atual);
        }
        atual = null;
        campoMultilinha = null;
    };

    for (const linha of linhas) {
        const titulo = linha.match(/^##\s+(G-\d+)\s*(?:[—–-]\s*(.+?))?\s*$/);
        if (titulo) {
            fechar();
            atual = {
                id: titulo[1],
                tipo: normalizarTipo(titulo[2]),
                status: 'preparada',
                mensagem: '',
                arquivos: [],
                versaoSugerida: '',
                motivo: '',
                changelog: '',
                erro: '',
            };
            continue;
        }
        if (!atual) {
            continue;
        }
        const campo = linha.match(/^-\s+([^:]+):\s?(.*)$/);
        if (campo) {
            const nome = campo[1].trim().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const valor = campo[2].trim();
            campoMultilinha = null;
            if (nome === 'status') {
                atual.status = STATUS.includes(valor.toLowerCase()) ? valor.toLowerCase() : 'preparada';
            } else if (nome === 'mensagem') {
                atual.mensagem = valor;
            } else if (nome === 'arquivos') {
                atual.arquivos = valor.split(',').map((item) => item.trim()).filter(Boolean);
            } else if (nome === 'versao sugerida' || nome === 'versao') {
                atual.versaoSugerida = valor.replace(/^v/, '');
            } else if (nome === 'motivo') {
                atual.motivo = valor;
            } else if (nome === 'erro') {
                atual.erro = valor;
            } else if (nome === 'changelog') {
                atual.changelog = valor;
                campoMultilinha = 'changelog';
            }
            continue;
        }
        // Continuação indentada do campo Changelog (entrada com várias linhas).
        if (campoMultilinha === 'changelog' && /^\s+\S/.test(linha)) {
            atual.changelog += '\n' + linha.trim();
        }
    }
    fechar();
    return tarefas;
}

/** Serializa as tarefas de volta para o markdown da fila. */
function serializarFila(tarefas) {
    const partes = [CABECALHO];
    for (const tarefa of tarefas) {
        partes.push('## ' + tarefa.id + ' — ' + tarefa.tipo);
        partes.push('- Status: ' + tarefa.status);
        if (tarefa.mensagem) partes.push('- Mensagem: ' + tarefa.mensagem);
        if (tarefa.arquivos && tarefa.arquivos.length) {
            partes.push('- Arquivos: ' + tarefa.arquivos.join(', '));
        }
        if (tarefa.versaoSugerida) partes.push('- Versão sugerida: ' + tarefa.versaoSugerida);
        if (tarefa.motivo) partes.push('- Motivo: ' + tarefa.motivo);
        if (tarefa.changelog) {
            const linhas = String(tarefa.changelog).trim().split(/\r?\n/);
            partes.push('- Changelog: ' + linhas[0]);
            for (const linha of linhas.slice(1)) {
                partes.push('  ' + linha);
            }
        }
        if (tarefa.erro) partes.push('- Erro: ' + String(tarefa.erro).replace(/\s*\n\s*/g, ' '));
        partes.push('');
    }
    return partes.join('\n');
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
    escreverAtomico(caminho, serializarFila(tarefas));
    return { caminho, existe: true, tarefas };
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

/** Adiciona uma tarefa preparada (usado em testes e na montagem manual). */
function adicionarTarefa(contextoDir, campos) {
    const { tarefas } = lerFila(contextoDir);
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
    tarefas.push(tarefa);
    gravarFila(contextoDir, tarefas);
    return tarefa;
}

/** Apaga a tarefa (execução com sucesso ou exclusão pelo usuário). */
function removerTarefa(contextoDir, id) {
    const { tarefas } = lerFila(contextoDir);
    const restantes = tarefas.filter((tarefa) => tarefa.id !== id);
    if (restantes.length === tarefas.length) {
        return false;
    }
    gravarFila(contextoDir, restantes);
    return true;
}

/** Mantém a tarefa marcada "falhou", com o erro anotado. */
function marcarFalha(contextoDir, id, erro) {
    const { tarefas } = lerFila(contextoDir);
    const tarefa = tarefas.find((item) => item.id === id);
    if (!tarefa) {
        return false;
    }
    tarefa.status = 'falhou';
    tarefa.erro = String(erro ?? 'Falha sem detalhes.').trim();
    gravarFila(contextoDir, tarefas);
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
    caminhoFila,
    normalizarTipo,
    interpretarFila,
    serializarFila,
    lerFila,
    gravarFila,
    proximoId,
    adicionarTarefa,
    removerTarefa,
    marcarFalha,
    contarEsperando,
};
