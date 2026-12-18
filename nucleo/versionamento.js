'use strict';

/**
 * Versionamento SemVer (padrão de mercado, adotado em 2026-12-11).
 *
 * MAJOR = mudança que quebra compatibilidade; MINOR = função nova;
 * PATCH = correção de bug e reformulação sem quebra. Reformulação que
 * quebra é MAJOR — o critério é compatibilidade, não o tipo de
 * trabalho. Antes do lançamento a versão é 0.x.x (o zero avisa que
 * ainda é instável) e mudança que quebra sobe o MINOR. Estágios:
 * pré-alfa (interno, não público, sem tag nem versão publicada), alfa,
 * beta e estável; quando público, o estágio viaja no sufixo SemVer
 * (-alpha.1, -beta.2).
 *
 * Este módulo também lê/escreve a versão onde a pré-configuração do
 * tipo de projeto indica (package.json, composer.json, CHANGELOG,
 * arquivo de texto com padrão) e confere a consistência entre os
 * lugares.
 */

const fs = require('node:fs');
const path = require('node:path');
const eol = require('./eol');

const PADRAO_SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Interpreta "1.7.0", "v1.7.0-beta.2"...; `null` se não for SemVer. */
function interpretarVersao(valor) {
    const texto = String(valor ?? '').trim().replace(/^v/, '');
    const achado = texto.match(PADRAO_SEMVER);
    if (!achado) {
        return null;
    }
    return {
        maior: Number(achado[1]),
        menor: Number(achado[2]),
        correcao: Number(achado[3]),
        preLancamento: achado[4] || null,
        texto,
    };
}

function formatarVersao(versao) {
    let texto = versao.maior + '.' + versao.menor + '.' + versao.correcao;
    if (versao.preLancamento) {
        texto += '-' + versao.preLancamento;
    }
    return texto;
}

/** Compara duas versões SemVer: -1, 0 ou 1. Pré-lançamento < lançamento. */
function compararVersoes(a, b) {
    const va = interpretarVersao(a);
    const vb = interpretarVersao(b);
    if (!va || !vb) {
        return 0;
    }
    for (const chave of ['maior', 'menor', 'correcao']) {
        if (va[chave] !== vb[chave]) {
            return va[chave] < vb[chave] ? -1 : 1;
        }
    }
    if (va.preLancamento === vb.preLancamento) return 0;
    if (!va.preLancamento) return 1;
    if (!vb.preLancamento) return -1;
    const partesA = va.preLancamento.split('.');
    const partesB = vb.preLancamento.split('.');
    for (let i = 0; i < Math.max(partesA.length, partesB.length); i += 1) {
        if (partesA[i] === undefined) return -1;
        if (partesB[i] === undefined) return 1;
        const numA = /^\d+$/.test(partesA[i]) ? Number(partesA[i]) : null;
        const numB = /^\d+$/.test(partesB[i]) ? Number(partesB[i]) : null;
        if (numA !== null && numB !== null) {
            if (numA !== numB) return numA < numB ? -1 : 1;
        } else if (partesA[i] !== partesB[i]) {
            return partesA[i] < partesB[i] ? -1 : 1;
        }
    }
    return 0;
}

const SUFIXO_ESTAGIO = { alfa: 'alpha', beta: 'beta' };

/**
 * Próxima versão a partir da atual e do tipo de mudança
 * ('quebra' | 'funcao' | 'correcao'), respeitando o estágio:
 * pré-alfa não tem versão pública; alfa/beta ganham sufixo
 * (-alpha.N / -beta.N, incrementando o N se já estiver no estágio);
 * estável é o número limpo. Em 0.x, quebra sobe o MINOR.
 */
function proximaVersao(atual, mudanca, estagio) {
    const base = interpretarVersao(atual) || { maior: 0, menor: 0, correcao: 0, preLancamento: null };
    const proxima = { maior: base.maior, menor: base.menor, correcao: base.correcao, preLancamento: null };
    if (mudanca === 'quebra') {
        if (base.maior === 0) {
            proxima.menor += 1;
            proxima.correcao = 0;
        } else {
            proxima.maior += 1;
            proxima.menor = 0;
            proxima.correcao = 0;
        }
    } else if (mudanca === 'funcao') {
        proxima.menor += 1;
        proxima.correcao = 0;
    } else {
        proxima.correcao += 1;
    }
    const sufixo = SUFIXO_ESTAGIO[estagio];
    if (sufixo) {
        let numero = 1;
        if (base.preLancamento) {
            const achado = base.preLancamento.match(new RegExp('^' + sufixo + '\\.(\\d+)$'));
            const mesmoNumero = base.maior === proxima.maior
                && base.menor === proxima.menor && base.correcao === proxima.correcao;
            if (achado && mesmoNumero) {
                numero = Number(achado[1]) + 1;
            }
        }
        proxima.preLancamento = sufixo + '.' + numero;
    }
    return formatarVersao(proxima);
}

/**
 * Classifica mensagens de commit padronizadas (feat:/fix:/quebra) e
 * sugere a próxima versão com justificativa. Aceita também o aviso de
 * quebra do Conventional Commits (`feat!:` ou rodapé BREAKING CHANGE).
 */
function sugerirVersao(versaoAtual, mensagens, estagio) {
    const lista = Array.isArray(mensagens) ? mensagens.map((item) => String(item)) : [];
    let funcoes = 0;
    let correcoes = 0;
    let quebras = 0;
    for (const mensagem of lista) {
        const primeira = eol.dividirLinhas(mensagem)[0];
        if (/^[a-z]+(\([^)]*\))?!:/i.test(primeira) || /BREAKING[ -]CHANGE/i.test(mensagem)) {
            quebras += 1;
        } else if (/^feat(\([^)]*\))?:/i.test(primeira)) {
            funcoes += 1;
        } else if (/^fix(\([^)]*\))?:/i.test(primeira)) {
            correcoes += 1;
        }
    }
    const mudanca = quebras > 0 ? 'quebra' : (funcoes > 0 ? 'funcao' : 'correcao');
    const rotulo = { quebra: 'MAJOR (quebra compatibilidade)', funcao: 'MINOR (função nova)', correcao: 'PATCH (correção/reformulação sem quebra)' }[mudanca];
    const base = interpretarVersao(versaoAtual);
    const rotuloEfetivo = mudanca === 'quebra' && base && base.maior === 0
        ? 'MINOR (quebra em 0.x, antes do lançamento)'
        : rotulo;
    return {
        versao: proximaVersao(versaoAtual, mudanca, estagio),
        mudanca,
        motivo: rotuloEfetivo + ': ' + funcoes + ' feat, ' + correcoes + ' fix, '
            + quebras + ' quebra(s) desde a última tag.',
        contagem: { funcoes, correcoes, quebras },
    };
}

/* ---------- Onde a versão mora (pré-configuração do tipo) ---------- */

function caminhoDoLugar(raizProjeto, lugar) {
    return path.join(path.resolve(String(raizProjeto)), lugar.arquivo);
}

/** Lê a versão de um lugar da pré-configuração; `null` se não achar. */
function lerVersaoDoLugar(raizProjeto, lugar) {
    const caminho = caminhoDoLugar(raizProjeto, lugar);
    let texto;
    try {
        texto = fs.readFileSync(caminho, 'utf8');
    } catch {
        return { arquivo: lugar.arquivo, existe: false, versao: null };
    }
    let versao = null;
    if (lugar.formato === 'json' && lugar.campo) {
        try {
            const objeto = JSON.parse(texto);
            if (typeof objeto[lugar.campo] === 'string') {
                versao = objeto[lugar.campo];
            }
        } catch {
            versao = null;
        }
    } else if (lugar.formato === 'changelog') {
        const achado = texto.match(/^##\s+v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\b/m);
        versao = achado ? achado[1] : null;
    } else if (lugar.padrao) {
        try {
            const achado = texto.match(new RegExp(lugar.padrao, 'm'));
            versao = achado ? achado[1] : null;
        } catch {
            versao = null;
        }
    }
    return {
        arquivo: lugar.arquivo,
        existe: true,
        versao: versao && interpretarVersao(versao) ? interpretarVersao(versao).texto : null,
    };
}

/**
 * Versão atual + consistência: lê todos os lugares da pré-configuração
 * e aponta os que discordam do primeiro lugar legível (a referência).
 */
function lerVersaoProjeto(raizProjeto, preconfiguracao) {
    const lugares = (preconfiguracao && preconfiguracao.versaoOnde ? preconfiguracao.versaoOnde : [])
        .map((lugar) => lerVersaoDoLugar(raizProjeto, lugar));
    const referencia = lugares.find((lugar) => lugar.versao);
    const atual = referencia ? referencia.versao : null;
    const divergentes = atual
        ? lugares.filter((lugar) => lugar.versao && lugar.versao !== atual)
        : [];
    return { atual, lugares, consistente: divergentes.length === 0, divergentes };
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

/**
 * Insere a entrada da versão no topo do CHANGELOG (logo depois do
 * título), no formato "## X.Y.Z — AAAA-MM-DD". Se a versão já tiver
 * entrada, não duplica. Cria o arquivo se não existir.
 */
function inserirEntradaChangelog(raizProjeto, versao, entrada, data) {
    const caminho = path.join(path.resolve(String(raizProjeto)), 'CHANGELOG.md');
    const dia = data || new Date().toISOString().slice(0, 10);
    const corpo = eol.normalizarParaLf(entrada).trim()
        || '- Versão ' + versao + '.';
    const secao = '## ' + versao + ' — ' + dia + '\n\n' + corpo + '\n';
    let texto = '';
    try {
        texto = eol.normalizarParaLf(fs.readFileSync(caminho, 'utf8'));
    } catch (erro) {
        if (!erro || erro.code !== 'ENOENT') {
            throw erro;
        }
    }
    if (new RegExp('^##\\s+v?' + versao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'm').test(texto)) {
        return { caminho, inseriu: false };
    }
    if (texto.trim() === '') {
        texto = '# Log de alterações\n\n' + secao;
    } else {
        const linhas = eol.dividirLinhas(texto);
        const indiceTitulo = linhas.findIndex((linha) => /^#\s+/.test(linha));
        if (indiceTitulo === -1) {
            texto = secao + '\n' + texto;
        } else {
            linhas.splice(indiceTitulo + 1, 0, '', ...secao.trimEnd().split('\n'));
            texto = linhas.join('\n');
        }
    }
    if (!texto.endsWith('\n')) {
        texto += '\n';
    }
    escreverAtomico(caminho, texto);
    return { caminho, inseriu: true };
}

/**
 * Aplica a versão nova nos lugares da pré-configuração: campo JSON,
 * padrão de texto e entrada do CHANGELOG. Devolve o que foi alterado.
 * Nunca cria arquivo de versão que não existe (só o CHANGELOG nasce).
 */
function aplicarVersao(raizProjeto, preconfiguracao, versaoNova, entradaChangelog, data) {
    const interpretada = interpretarVersao(versaoNova);
    if (!interpretada) {
        throw new Error('Versão inválida (esperado SemVer, ex.: 1.7.0): ' + versaoNova);
    }
    const versao = interpretada.texto;
    const alterados = [];
    const lugares = preconfiguracao && preconfiguracao.versaoOnde ? preconfiguracao.versaoOnde : [];
    let changelogFeito = false;
    for (const lugar of lugares) {
        const caminho = caminhoDoLugar(raizProjeto, lugar);
        if (lugar.formato === 'changelog') {
            const resultado = inserirEntradaChangelog(raizProjeto, versao, entradaChangelog, data);
            changelogFeito = true;
            if (resultado.inseriu) {
                alterados.push(lugar.arquivo);
            }
            continue;
        }
        let texto;
        try {
            texto = fs.readFileSync(caminho, 'utf8');
        } catch {
            continue; // lugar ausente não é criado
        }
        let novo = null;
        if (lugar.formato === 'json' && lugar.campo) {
            const objeto = JSON.parse(texto);
            if (objeto[lugar.campo] !== versao) {
                objeto[lugar.campo] = versao;
                novo = JSON.stringify(objeto, null, 2) + '\n';
            }
        } else if (lugar.padrao) {
            const regex = new RegExp(lugar.padrao, 'm');
            const achado = texto.match(regex);
            if (achado && achado[1] !== versao) {
                novo = texto.replace(regex, achado[0].replace(achado[1], versao));
            }
        }
        if (novo !== null && novo !== texto) {
            escreverAtomico(caminho, novo);
            alterados.push(lugar.arquivo);
        }
    }
    if (!changelogFeito) {
        const resultado = inserirEntradaChangelog(raizProjeto, versao, entradaChangelog, data);
        if (resultado.inseriu) {
            alterados.push('CHANGELOG.md');
        }
    }
    return { versao, alterados };
}

module.exports = {
    interpretarVersao,
    formatarVersao,
    compararVersoes,
    proximaVersao,
    sugerirVersao,
    lerVersaoDoLugar,
    lerVersaoProjeto,
    inserirEntradaChangelog,
    aplicarVersao,
};
