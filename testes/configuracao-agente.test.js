'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const agente = require('../nucleo/configuracao-agente');

/** O template do próprio repo é a fixture: a configuração padrão é a de hoje. */
function textoTemplate() {
    return fs.readFileSync(
        path.join(__dirname, '..', 'modelo-contexto', 'AGENTS.md'),
        'utf8',
    );
}

test('1.8.0: template restaurado — AGENTS sem a regra de git da 1.7.0', () => {
    const texto = textoTemplate();
    // O AGENTS de hoje, intocado: o agente controla o repositório e o
    // checkpoint commita e dá push. Nada da seção gerenciada por padrão.
    assert.equal(texto.includes('**Git:** o agente controla o repositório.'), true);
    assert.equal(texto.includes('gerenciador:inicio'), false);
    assert.equal(texto.includes('fila-git'), false);
    assert.equal(texto.includes('Git e versionamento (configurado pelo Gerenciador'), false);
    const mapa = fs.readFileSync(
        path.join(__dirname, '..', 'modelo-contexto', 'contexto', 'mapa.md'),
        'utf8',
    );
    assert.equal(mapa.includes('fila-git'), false);
});

test('1.8.0: dividir e juntar seções reproduz o arquivo exatamente', () => {
    const texto = textoTemplate().replace(/\r\n/g, '\n');
    const secoes = agente.dividirSecoes(texto);
    assert.equal(agente.juntarSecoes(secoes), texto);
    const titulos = secoes.map((secao) => secao.titulo);
    assert.equal(titulos[0], ''); // comentário de versão
    assert.equal(titulos.includes('REGRA NÚMERO 1'), true);
    assert.equal(titulos.includes('Protocolos'), true);
    assert.equal(titulos.includes('Camadas do contexto'), true);
});

test('1.8.0: comandos atuais extraídos da REGRA NÚMERO 1, sem alterar nada', () => {
    const descricao = agente.descreverAgente(textoTemplate());
    const nomes = descricao.comandos.map((comando) => comando.nome);
    assert.deepEqual(nomes, [
        'EXECUTAR/PODE EXECUTAR/EXECUTE/FAÇA',
        'COMEÇANDO MAIS UM DIA',
        'ATUALIZE O CONTEXTO',
        'ENCERRE O DIA/FECHE O DIA',
    ]);
    assert.equal(descricao.novaSessao.startsWith('**Início de sessão (automático):**'), true);
    // Abrir a área do agente não muda nada: prévia vazia, sem diff.
    const previa = agente.previaAlteracoes(textoTemplate(), {});
    assert.equal(previa.mudou, false);
    assert.deepEqual(previa.diff, []);
});

test('1.8.0: renomear comando troca todas as caixas e só ele', () => {
    const novo = agente.montarAgents(textoTemplate(), {
        renomearComandos: [{ de: 'ATUALIZE O CONTEXTO', para: 'salve o contexto' }],
    });
    assert.equal(novo.includes('SALVE O CONTEXTO - Atualiza o contexto.'), true);
    assert.equal(novo.includes('**"Salve o contexto" (checkpoint, não fecha):**'), true);
    assert.equal(/atualize o contexto/i.test(novo), false);
    // Os outros comandos ficam como estão.
    assert.equal(novo.includes('COMEÇANDO MAIS UM DIA - Abre o dia de trabalho.'), true);
    assert.throws(
        () => agente.montarAgents(textoTemplate(), {
            renomearComandos: [{ de: 'COMANDO QUE NÃO EXISTE', para: 'outro' }],
        }),
        /não encontrado/,
    );
});

test('1.8.0: comando customizado entra na regra e ganha protocolo', () => {
    const novo = agente.montarAgents(textoTemplate(), {
        novosComandos: [{ nome: 'revise o código', descricao: 'Revisa o código alterado e aponta problemas, sem escrever.' }],
    });
    assert.equal(novo.includes('REVISE O CÓDIGO - Revisa o código alterado'), true);
    assert.equal(novo.includes('**"revise o código":** Revisa o código alterado'), true);
    // E passa a ser reconhecido como comando na leitura seguinte.
    const nomes = agente.extrairComandos(novo).map((comando) => comando.nome);
    assert.equal(nomes.includes('REVISE O CÓDIGO'), true);
    assert.throws(
        () => agente.montarAgents(novo, {
            novosComandos: [{ nome: 'revise o código', descricao: 'de novo' }],
        }),
        /Já existe um comando/,
    );
});

test('1.8.0: nova sessão e edição de seção, resto do arquivo intacto', () => {
    const original = textoTemplate().replace(/\r\n/g, '\n');
    const secoes = agente.dividirSecoes(original);
    const perfil = secoes.find((secao) => secao.titulo === 'Perfil');
    const novo = agente.montarAgents(original, {
        novaSessao: '**Início de sessão (automático):** ler mapa + estado + pendências e resumir o dia em 3 linhas.',
        secoes: { Perfil: perfil.texto.replace('Mentor de programação', 'Par programador') },
    });
    assert.equal(novo.includes('resumir o dia em 3 linhas'), true);
    assert.equal(novo.includes('Par programador'), true);
    // Fora dos trechos editados, o texto é o mesmo de hoje.
    const semPerfil = (texto) => agente.dividirSecoes(texto)
        .filter((secao) => secao.titulo !== 'Perfil' && secao.titulo !== 'Protocolos')
        .map((secao) => secao.texto).join('');
    assert.equal(semPerfil(novo), semPerfil(original));
    assert.throws(
        () => agente.montarAgents(original, { secoes: { 'Seção inventada': '## X\n' } }),
        /não encontrada/,
    );
    assert.throws(
        () => agente.montarAgents(original, { secoes: { Perfil: 'sem título\n' } }),
        /começando com "## "/,
    );
});

test('1.8.0: prévia mostra resumo e diff legível antes de aplicar', () => {
    const previa = agente.previaAlteracoes(textoTemplate(), {
        renomearComandos: [{ de: 'COMEÇANDO MAIS UM DIA', para: 'começando o dia' }],
    });
    assert.equal(previa.mudou, true);
    assert.deepEqual(previa.resumo, [
        'Renomear o comando "COMEÇANDO MAIS UM DIA" para "começando o dia".',
    ]);
    const removidas = previa.diff.filter((linha) => linha.tipo === 'remove');
    const adicionadas = previa.diff.filter((linha) => linha.tipo === 'adiciona');
    assert.equal(removidas.some((linha) => linha.texto.includes('COMEÇANDO MAIS UM DIA')), true);
    assert.equal(adicionadas.some((linha) => linha.texto.includes('COMEÇANDO O DIA')), true);
    // Contexto colapsado: a prévia é bem menor que o arquivo.
    assert.equal(previa.diff.length < 60, true);
});

test('1.8.0: aplicar grava no projeto, preserva CRLF e não grava sem mudança', () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'agente-'));
    try {
        const original = textoTemplate().replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
        fs.writeFileSync(path.join(raiz, 'AGENTS.md'), original, 'utf8');

        const semMudanca = agente.aplicarAgents(raiz, {});
        assert.equal(semMudanca.mudou, false);
        assert.equal(fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8'), original);

        const aplicado = agente.aplicarAgents(raiz, {
            novosComandos: [{ nome: 'mostre o plano', descricao: 'Mostra o plano da tarefa antes de executar.' }],
        });
        assert.equal(aplicado.mudou, true);
        const gravado = fs.readFileSync(path.join(raiz, 'AGENTS.md'), 'utf8');
        assert.equal(gravado.includes('\r\n'), true);
        assert.equal(gravado.replace(/\r\n/g, '\n').includes('MOSTRE O PLANO - Mostra o plano'), true);
        // Sem CRLF misturado: nenhuma quebra LF solta.
        assert.equal(/(?<!\r)\n/.test(gravado), false);

        const lido = agente.lerAgents(raiz);
        assert.equal(lido.existe, true);
        assert.equal(lido.comandos.some((comando) => comando.nome === 'MOSTRE O PLANO'), true);
    } finally {
        fs.rmSync(raiz, { recursive: true, force: true });
    }
});
