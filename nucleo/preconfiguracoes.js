'use strict';

/**
 * Pré-configurações de tipo de projeto (1.7.0).
 *
 * Cada tipo de projeto é UM ARQUIVO JSON em `preconfiguracoes/` na raiz
 * do repositório: onde a versão mora, o que "publicar" significa, a
 * sequência de comandos de versão, a granularidade padrão do agente e
 * as particularidades daquele tipo. Tipo novo = arquivo novo, sem mexer
 * na estrutura do app. Arquivo inválido é ignorado na listagem (com o
 * erro registrado), nunca derruba o app.
 */

const fs = require('node:fs');
const path = require('node:path');

const PASTA_PRECONFIGURACOES = path.join(__dirname, '..', 'preconfiguracoes');

const OPERACOES = ['commit', 'push', 'versao', 'tag', 'release'];
/* Modo de agente (1.8.2): Automático e Manual aplicam o modo em todas
   as operações; Personalizado abre as opções individuais. O padrão é
   Automático — o uso de hoje, em que o agente commita direto e não
   existe fila do git. */
const MODOS_AGENTE = ['automatico', 'manual', 'personalizado'];
const ROTULO_MODO_AGENTE = {
    automatico: 'Automático',
    manual: 'Manual',
    personalizado: 'Personalizado',
};
const ESTAGIOS = ['pre-alfa', 'alfa', 'beta', 'estavel'];
const ROTULO_ESTAGIO = {
    'pre-alfa': 'Pré-alfa',
    alfa: 'Alfa',
    beta: 'Beta',
    estavel: 'Estável',
};

/** Granularidade válida: cada operação é 'automatico' ou 'manual'. */
function normalizarGranularidade(valor, padrao) {
    const base = padrao && typeof padrao === 'object' ? padrao : {};
    const entrada = valor && typeof valor === 'object' ? valor : {};
    const resultado = {};
    for (const operacao of OPERACOES) {
        const escolhido = entrada[operacao] !== undefined ? entrada[operacao] : base[operacao];
        resultado[operacao] = escolhido === 'manual' ? 'manual' : 'automatico';
    }
    return resultado;
}

/** Granularidade de um modo: Automático/Manual valem para tudo. */
function granularidadeDoModo(modo, granularidade) {
    if (modo === 'automatico' || modo === 'manual') {
        const resultado = {};
        for (const operacao of OPERACOES) {
            resultado[operacao] = modo;
        }
        return resultado;
    }
    return normalizarGranularidade(granularidade);
}

/** Modo que uma granularidade salva representa (migração sem mudar comportamento). */
function modoDaGranularidade(granularidade) {
    const valores = OPERACOES.map((operacao) => (
        granularidade && granularidade[operacao] === 'manual' ? 'manual' : 'automatico'
    ));
    if (valores.every((valor) => valor === 'automatico')) return 'automatico';
    if (valores.every((valor) => valor === 'manual')) return 'manual';
    return 'personalizado';
}

/** Há alguma operação manual? É o que faz a fila do git existir. */
function temOperacaoManual(granularidade) {
    return OPERACOES.some((operacao) => granularidade && granularidade[operacao] === 'manual');
}

function normalizarPreconfiguracao(valor, arquivo) {
    const objeto = valor && typeof valor === 'object' ? valor : {};
    const id = String(objeto.id ?? '').trim();
    if (id === '') {
        throw new Error('Pré-configuração sem "id": ' + arquivo);
    }
    const versaoOnde = Array.isArray(objeto.versaoOnde)
        ? objeto.versaoOnde
            .filter((item) => item && typeof item.arquivo === 'string' && item.arquivo.trim() !== '')
            .map((item) => ({
                arquivo: item.arquivo.trim(),
                campo: typeof item.campo === 'string' ? item.campo : null,
                formato: ['json', 'changelog', 'texto'].includes(item.formato) ? item.formato : 'texto',
                padrao: typeof item.padrao === 'string' ? item.padrao : null,
            }))
        : [];
    return {
        id,
        nome: String(objeto.nome ?? id),
        descricao: String(objeto.descricao ?? ''),
        versaoOnde,
        publicar: objeto.publicar === 'tag-release' ? 'tag-release' : 'tag',
        sequenciaVersao: Array.isArray(objeto.sequenciaVersao)
            ? objeto.sequenciaVersao.filter((passo) => typeof passo === 'string')
            : ['subir-numero', 'changelog', 'commit', 'tag', 'push', 'push-tag'],
        granularidadePadrao: normalizarGranularidade(objeto.granularidadePadrao),
        particularidades: String(objeto.particularidades ?? ''),
        arquivo: arquivo || null,
    };
}

/**
 * Lista as pré-configurações da pasta (padrão: `preconfiguracoes/` do
 * repositório). `pasta` existe para os testes montarem a própria.
 * @returns {{tipos: Array, erros: Array<{arquivo, erro}>}}
 */
function listarPreconfiguracoes(pasta) {
    const dir = pasta ? path.resolve(String(pasta)) : PASTA_PRECONFIGURACOES;
    let nomes;
    try {
        nomes = fs.readdirSync(dir).filter((nome) => nome.toLowerCase().endsWith('.json')).sort();
    } catch {
        return { tipos: [], erros: [] };
    }
    const tipos = [];
    const erros = [];
    for (const nome of nomes) {
        try {
            const bruto = fs.readFileSync(path.join(dir, nome), 'utf8');
            tipos.push(normalizarPreconfiguracao(JSON.parse(bruto), nome));
        } catch (erro) {
            erros.push({ arquivo: nome, erro: erro.message });
        }
    }
    // Genérico por último no dropdown; o resto em ordem alfabética do nome.
    tipos.sort((a, b) => {
        if (a.id === 'generico') return 1;
        if (b.id === 'generico') return -1;
        return a.nome.localeCompare(b.nome, 'pt-BR');
    });
    return { tipos, erros };
}

/** Uma pré-configuração pelo id; `null` se não existir. */
function lerPreconfiguracao(id, pasta) {
    const { tipos } = listarPreconfiguracoes(pasta);
    return tipos.find((tipo) => tipo.id === String(id ?? '').trim()) || null;
}

module.exports = {
    PASTA_PRECONFIGURACOES,
    OPERACOES,
    MODOS_AGENTE,
    ROTULO_MODO_AGENTE,
    granularidadeDoModo,
    modoDaGranularidade,
    temOperacaoManual,
    ESTAGIOS,
    ROTULO_ESTAGIO,
    normalizarGranularidade,
    normalizarPreconfiguracao,
    listarPreconfiguracoes,
    lerPreconfiguracao,
};
