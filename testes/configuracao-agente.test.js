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
        path.join(__dirname, '..', 'template', 'AGENTS-automatico.md'),
        'utf8',
    );
}

test('1.8.3: template — Permissões e Comandos, sem seção separada', () => {
    const texto = textoTemplate();
    // Padrão Automático: o agente controla o repositório e o checkpoint
    // commita e dá push. Sem seção separada, sem fila, sem Protocolos
    // como título competindo com Comandos.
    assert.equal(texto.includes('## Permissões'), true);
    assert.equal(texto.includes('## Autorização'), false);
    assert.equal(texto.includes('## Protocolos'), false);
    assert.equal(texto.includes('**Git:** o agente controla o repositório.'), true);
    assert.equal(texto.includes('git-e-versionamento'), false);
    assert.equal(texto.includes('fila-git'), false);
    assert.equal(texto.includes('Git e versionamento (configurado pelo Gerenciador'), false);
    // O template é completo: o mapa dele cita a fila como condicional
    // ao modo manual (a instalação automática tira o resíduo).
    const mapa = fs.readFileSync(
        path.join(__dirname, '..', 'template', 'contexto', 'mapa.md'),
        'utf8',
    );
    assert.equal(mapa.includes('No modo manual,'), true);
    assert.equal(mapa.includes('`fila-git.md`'), true);
});

test('1.8.0: dividir e juntar seções reproduz o arquivo exatamente', () => {
    const texto = textoTemplate().replace(/\r\n/g, '\n');
    const secoes = agente.dividirSecoes(texto);
    assert.equal(agente.juntarSecoes(secoes), texto);
    const titulos = secoes.map((secao) => secao.titulo);
    assert.equal(titulos[0], ''); // comentário de versão
    assert.equal(titulos.includes('REGRA NÚMERO 1'), true);
    assert.equal(titulos.includes('Permissões'), true);
    assert.equal(titulos.includes('Protocolos'), false);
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

test('1.8.0: comando customizado entra na regra e ganha parágrafo nos Comandos', () => {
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
        .filter((secao) => secao.titulo !== 'Perfil' && secao.titulo !== 'REGRA NÚMERO 1')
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

test('1.8.1: template reorganizado nas três áreas, regras preservadas', () => {
    const texto = textoTemplate().replace(/\r\n/g, '\n');
    assert.equal(texto.split('\n')[0], '<!-- Versão do contexto: v-o-automatico -->');
    const secoes = agente.dividirSecoes(texto);
    assert.equal(agente.juntarSecoes(secoes), texto);
    const areas = secoes.filter((secao) => secao.cabecalho).map((secao) => secao.titulo);
    assert.deepEqual(areas, ['Posicionamento', 'Comandos', 'Funcionamento do contexto']);
    const porTitulo = Object.fromEntries(
        secoes.filter((secao) => !secao.cabecalho && secao.titulo)
            .map((secao) => [secao.titulo, secao]),
    );
    assert.equal(porTitulo.Perfil.area, 'Posicionamento');
    assert.equal(porTitulo.Permissões.area, 'Posicionamento');
    assert.equal(porTitulo['REGRA NÚMERO 1'].area, 'Comandos');
    for (const titulo of ['Leitura (economia de tokens)', 'Sessão × dia',
        'Documentação', 'Camadas do contexto']) {
        assert.equal(porTitulo[titulo].area, 'Funcionamento do contexto', titulo);
        assert.equal(porTitulo[titulo].editavel, false, titulo);
    }
    assert.equal(porTitulo.Perfil.editavel, true);
    assert.equal(porTitulo['REGRA NÚMERO 1'].editavel, true);
    // Permissões não se edita à mão: só muda pelo modo do agente.
    assert.equal(porTitulo.Permissões.editavel, false);
    // Os textos das regras são os de hoje, palavra por palavra.
    for (const trecho of [
        'SEM ESCRITA APENAS LEITURA',
        'Mentor de programação: analiso, explico e oriento.',
        '**Git:** o agente controla o repositório.',
        'Cada token lido é reenviado a cada turno.',
        'Sessão é a conversa; dia de trabalho é a jornada',
        '**Início de sessão (automático):**',
        'Um dono por informação (tabela em `contexto/mapa.md`).',
        '- **Precedência:** `Decisões` vence `Padrões` no conflito registrado com',
    ]) {
        assert.equal(texto.includes(trecho), true, trecho);
    }
});

test('1.8.1: Funcionamento do contexto não é alterado por nenhuma operação', () => {
    const original = textoTemplate().replace(/\r\n/g, '\n');
    const funcionamento = (texto) => texto.slice(texto.indexOf('# Funcionamento do contexto'));
    // Editar seção do Funcionamento é recusado.
    assert.throws(
        () => agente.montarAgents(original, {
            secoes: { 'Camadas do contexto': '## Camadas do contexto\n\nTexto novo.\n' },
        }),
        /Funcionamento do contexto/,
    );
    assert.throws(
        () => agente.montarAgents(original, {
            secoes: { 'Leitura (economia de tokens)': '## Leitura (economia de tokens)\n\nTexto novo.\n' },
        }),
        /Funcionamento do contexto/,
    );
    // Renomear comando não toca no Funcionamento, mesmo com o nome lá.
    const comNomeNoFuncionamento = original.replace(
        'Um dono por informação',
        'Ao "atualize o contexto", um dono por informação',
    );
    const renomeado = agente.montarAgents(comNomeNoFuncionamento, {
        renomearComandos: [{ de: 'ATUALIZE O CONTEXTO', para: 'salve o contexto' }],
    });
    assert.equal(funcionamento(renomeado), funcionamento(comNomeNoFuncionamento));
    assert.equal(renomeado.includes('SALVE O CONTEXTO - Atualiza o contexto.'), true);
    // Editar Posicionamento e Comandos continua funcionando, resto intacto.
    const secoes = agente.dividirSecoes(original);
    const perfil = secoes.find((secao) => secao.titulo === 'Perfil');
    const editado = agente.montarAgents(original, {
        secoes: { Perfil: perfil.texto.replace('Mentor de programação', 'Par programador') },
        novosComandos: [{ nome: 'revise o código', descricao: 'Revisa sem escrever.' }],
    });
    assert.equal(funcionamento(editado), funcionamento(original));
});

test('1.8.1: aplicar sem AGENTS.md recusa e não cria arquivo órfão', () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'agente-sem-agents-'));
    try {
        assert.throws(
            () => agente.aplicarAgents(raiz, {
                novosComandos: [{ nome: 'revise', descricao: 'Revisa.' }],
            }),
            /ainda não tem AGENTS\.md/,
        );
        assert.equal(fs.existsSync(path.join(raiz, 'AGENTS.md')), false);
        const lido = agente.lerAgents(raiz);
        assert.equal(lido.existe, false);
        assert.equal(fs.existsSync(path.join(raiz, 'AGENTS.md')), false);
    } finally {
        fs.rmSync(raiz, { recursive: true, force: true });
    }
});

test('1.8.3: Permissões não é editável à mão; Perfil e Comandos são', () => {
    const original = textoTemplate().replace(/\r\n/g, '\n');
    assert.throws(
        () => agente.montarAgents(original, {
            secoes: { Permissões: '## Permissões\n\nTexto novo.\n' },
        }),
        /Permissões não se editam à mão/,
    );
    // Legado: Autorização antiga também é protegida e reconhecida.
    const legado = original.replace('## Permissões', '## Autorização (regra central)');
    const secoes = agente.dividirSecoes(legado);
    const autorizacao = secoes.find((secao) => secao.titulo.startsWith('Autorização'));
    assert.equal(autorizacao.area, 'Posicionamento');
    assert.equal(autorizacao.editavel, false);
});
