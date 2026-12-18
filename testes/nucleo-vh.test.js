'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');
const gravador = require('../nucleo/gravador');
const projetos = require('../nucleo/projetos');
const modelo = require('../nucleo/modelo');
const { montarFixture, limpar } = require('./fixture-veiculo');

function caminho(contexto, nome) {
    return path.join(contexto, nome);
}

// ---------------------------------------------------------------- leitor

test('lerDecisoes lê D1–D5 com seção e a proposta P-CPF', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const decisoes = leitor.lerDecisoes(caminho(contexto, 'decisoes.md'));
        assert.equal(decisoes.length, 6);
        const d1 = decisoes.find((decisao) => decisao.id === 'D1');
        assert.equal(d1.texto, 'Email do cliente é único. Cadastro ou edição com email já usado por outro cliente deve ser rejeitado.');
        assert.equal(d1.secao, 'Dados e domínio');
        assert.equal(d1.proposta, false);
        assert.equal(d1.altera, null);
        const d5 = decisoes.find((decisao) => decisao.id === 'D5');
        assert.equal(d5.secao, 'Produto e escopo');
        const proposta = decisoes.find((decisao) => decisao.proposta);
        assert.equal(proposta.propostaId, 'P-CPF');
        assert.equal(proposta.id, null);
        assert.equal(proposta.secao, 'Propostas não aprovadas');
        assert.match(proposta.texto, /adicionar campo CPF/);
    } finally {
        limpar(raiz);
    }
});

test('lerDecisoes recusa arquivo inexistente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(
            () => leitor.lerDecisoes(caminho(contexto, 'nao-existe.md')),
            /ENOENT/,
        );
    } finally {
        limpar(raiz);
    }
});

test('lerArmadilhas lê bullets por seção e aceita arquivo vazio', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.deepEqual(leitor.lerArmadilhas(caminho(contexto, 'armadilhas.md')), []);
        const arquivo = caminho(contexto, 'armadilhas.md');
        fs.writeFileSync(arquivo, [
            '# Armadilhas',
            '',
            '## Dados / arquivo de texto',
            '',
            '- Arquivo some → sem backup → manter cópia.',
            '- Falha ao salvar → disco cheio → verificar espaço.',
            '',
            '## UI / frontend',
            '',
            '- Botão some → CSS quebrou → revisar classe.',
        ].join('\n'));
        assert.deepEqual(leitor.lerArmadilhas(arquivo), [
            { texto: 'Arquivo some → sem backup → manter cópia.', secao: 'Dados / arquivo de texto' },
            { texto: 'Falha ao salvar → disco cheio → verificar espaço.', secao: 'Dados / arquivo de texto' },
            { texto: 'Botão some → CSS quebrou → revisar classe.', secao: 'UI / frontend' },
        ]);
    } finally {
        limpar(raiz);
    }
});

test('lerArmadilhas recusa arquivo inexistente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(() => leitor.lerArmadilhas(caminho(contexto, 'nao-existe.md')), /ENOENT/);
    } finally {
        limpar(raiz);
    }
});

test('lerLog lê as entradas com data e texto', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const log = leitor.lerLog(caminho(contexto, 'log.md'));
        assert.equal(log.total, 3);
        assert.equal(log.entradas[0].data, '2026-12-09 07:30');
        assert.match(log.entradas[0].texto, /Contexto vb-p montado/);
        assert.match(log.entradas[0].raw, /^- \*\*2026-12-09 07:30\*\* — /);
    } finally {
        limpar(raiz);
    }
});

test('lerPadroes lê o texto e as seções com linhas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const padroes = leitor.lerPadroes(caminho(contexto, 'padroes-projeto.md'));
        assert.match(padroes.texto, /Padrões do projeto/);
        const secao0 = padroes.secoes.find((secao) => secao.titulo === '0. Ambiente e configuração');
        assert.ok(secao0);
        assert.ok(secao0.linhas.some((entrada) => entrada.texto.includes('America/Fortaleza')));
        assert.ok(padroes.secoes.length >= 10);
    } finally {
        limpar(raiz);
    }
});

test('lerTelas lê clientes.md e ignora _modelo-tela.md', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const telas = leitor.lerTelas(contexto);
        assert.equal(telas.length, 1);
        assert.equal(telas[0].nome, 'Clientes');
        assert.equal(telas[0].arquivo, 'clientes.md');
        assert.equal(telas[0].yaml.tela, 'Clientes');
        assert.equal(telas[0].yaml.rota, '/index.php');
        assert.equal(telas[0].yaml.status, 'funcional, exceto P-001');
        assert.equal(telas[0].yaml.doc_revisada_em, '2026-12-09 07:30');
        assert.match(telas[0].corpo, /Cadastrar, listar e editar clientes/);
    } finally {
        limpar(raiz);
    }
});

test('lerTelas devolve lista vazia sem pasta telas', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-'));
    try {
        assert.deepEqual(leitor.lerTelas(pasta), []);
    } finally {
        limpar(pasta);
    }
});

test('lerMapa lê a tabela de dono de cada informação', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const mapa = leitor.lerMapa(caminho(contexto, 'mapa.md'));
        assert.match(mapa.texto, /Mapa do projeto/);
        assert.equal(mapa.dono.length, 8);
        assert.equal(mapa.dono[0].fato, 'default técnico fixo e como aplicar (imutável)');
        assert.equal(mapa.dono[0].dono, '`padroes-projeto.md`');
        assert.equal(mapa.dono[7].fato, 'quando mudou e por quê');
    } finally {
        limpar(raiz);
    }
});

test('lerContextoCompleto junta tudo e traz as revisões', () => {
    const { raiz, projeto, contexto } = montarFixture();
    try {
        const completo = leitor.lerContextoCompleto(projeto);
        assert.equal(completo.contexto, fs.realpathSync(contexto));
        assert.equal(completo.pendencias.ativas.length, 3);
        assert.equal(completo.pendencias.ultimoId, 'P-003');
        assert.equal(completo.estado.yaml.status_dia, 'aberto');
        assert.equal(completo.decisoes.length, 6);
        assert.deepEqual(completo.armadilhas, []);
        assert.equal(completo.log.total, 3);
        assert.ok(completo.padroes.secoes.length >= 10);
        assert.equal(completo.telas.length, 1);
        assert.equal(completo.mapa.dono.length, 8);
        assert.match(completo.revisoes.pendencias.hash, /^[0-9a-f]{64}$/);
        assert.match(completo.revisoes.estado.hash, /^[0-9a-f]{64}$/);
        assert.match(completo.revisoes.log.hash, /^[0-9a-f]{64}$/);
    } finally {
        limpar(raiz);
    }
});

test('lerContextoCompleto recusa pasta sem contexto', () => {
    const { raiz } = montarFixture();
    try {
        assert.throws(() => leitor.lerContextoCompleto(raiz), /não encontrada/);
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- gravador: log

test('adicionarEntradaLog insere no topo com data de Fortaleza', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.adicionarEntradaLog(contexto, 'Teste de log.');
        assert.equal(resultado.total, 4);
        assert.equal(resultado.rotacionado, false);
        const log = leitor.lerLog(caminho(contexto, 'log.md'));
        assert.equal(log.total, 4);
        assert.equal(log.entradas[0].texto, 'Teste de log.');
        assert.match(log.entradas[0].data, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    } finally {
        limpar(raiz);
    }
});

test('adicionarEntradaLog rotaciona 5 mais antigas ao chegar a 15', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const linhas = ['# Log de alterações', ''];
        for (let numero = 14; numero >= 1; numero--) {
            const dia = String(numero).padStart(2, '0');
            linhas.push(`- **2026-11-${dia} 10:00** — entrada ${numero}.`);
        }
        fs.writeFileSync(caminho(contexto, 'log.md'), linhas.join('\n') + '\n');
        const resultado = gravador.adicionarEntradaLog(contexto, 'Entrada nova.');
        assert.equal(resultado.total, 10);
        assert.equal(resultado.rotacionado, true);
        const arquivo = path.join(contexto, 'arquivo', 'log-2026-11.md');
        assert.ok(fs.existsSync(arquivo));
        const arquivado = fs.readFileSync(arquivo, 'utf8');
        assert.match(arquivado, /# Log arquivado — 2026-11/);
        assert.match(arquivado, /entrada 1\./);
        assert.match(arquivado, /entrada 5\./);
        assert.doesNotMatch(arquivado, /entrada 14\./);
        const log = leitor.lerLog(caminho(contexto, 'log.md'));
        assert.equal(log.entradas[0].texto, 'Entrada nova.');
        assert.doesNotMatch(fs.readFileSync(caminho(contexto, 'log.md'), 'utf8'), /entrada 1\./);
    } finally {
        limpar(raiz);
    }
});

test('adicionarEntradaLog recusa texto vazio e revisão desatualizada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(() => gravador.adicionarEntradaLog(contexto, '   '), /não pode ser vazio/);
        const revisao = gravador.revisao(caminho(contexto, 'log.md'));
        fs.appendFileSync(caminho(contexto, 'log.md'), '\n');
        assert.throws(
            () => gravador.adicionarEntradaLog(contexto, 'Texto.', { revisaoEsperada: revisao }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- gravador: pendências

test('criarPendencia cria P-004, atualiza ultimo_id e Ativas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.criarPendencia(contexto, {
            titulo: 'Nova pendência de teste',
            motivo: 'motivo do teste',
            pri: 2,
            origem: 'teste',
            dono: 'decisoes.md',
        });
        assert.equal(resultado.id, 'P-004');
        assert.equal(resultado.ativas, 4);
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.ultimoId, 'P-004');
        assert.equal(p.ativasDeclaradas, 4);
        const nova = p.ativas.find((item) => item.id === 'P-004');
        assert.equal(nova.titulo, 'Nova pendência de teste');
        assert.equal(nova.status, 'pendente');
        assert.equal(nova.pri, 2);
        assert.equal(nova.origem, 'teste');
    } finally {
        limpar(raiz);
    }
});

test('criarPendencia recusa título vazio', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(() => gravador.criarPendencia(contexto, { titulo: ' ' }), /não pode ser vazio/);
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia edita título, motivo e prioridade na linha', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarPendencia(contexto, 'P-001', {
            titulo: 'Edição salva o telefone',
            motivo: 'bug corrigido',
            pri: 5,
        });
        assert.equal(resultado.alterado, true);
        assert.equal(resultado.movidoPara, null);
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        const item = p.ativas.find((pendencia) => pendencia.id === 'P-001');
        assert.equal(item.titulo, 'Edição salva o telefone');
        assert.equal(item.motivo, 'bug corrigido');
        assert.equal(item.pri, 5);
        assert.equal(item.status, 'pendente');
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia muda status ativo e recusa revisão desatualizada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarPendencia(contexto, 'P-001', { status: 'analise' });
        assert.equal(resultado.statusNovo, 'analise');
        assert.equal(resultado.movidoPara, null);
        const revisao = gravador.revisao(caminho(contexto, 'pendencias.md'));
        fs.appendFileSync(caminho(contexto, 'pendencias.md'), '\n');
        assert.throws(
            () => gravador.editarPendencia(contexto, 'P-002', { status: 'parcial' }, { revisaoEsperada: revisao }),
            /mudou fora do Gerenciador/,
        );
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia recusa concluir sem confirmação humana', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(
            () => gravador.editarPendencia(contexto, 'P-001', { status: 'concluido' }),
            /confirmação humana/,
        );
        assert.throws(
            () => gravador.editarPendencia(contexto, 'P-001', { status: 'descartado' }),
            /confirmação humana/,
        );
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.ativas.find((item) => item.id === 'P-001').status, 'pendente');
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia com confirmação move a linha para Concluídas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarPendencia(contexto, 'P-001', {
            status: 'concluido',
            confirmacaoHumana: true,
        });
        assert.equal(resultado.movidoPara, 'Concluídas');
        assert.equal(resultado.ativas, 2);
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.ativas.find((item) => item.id === 'P-001'), undefined);
        assert.equal(p.ativasDeclaradas, 2);
        const concluida = p.concluidas.find((item) => item.id === 'P-001');
        assert.ok(concluida);
        assert.equal(concluida.titulo, 'Edição não salva o telefone');
        assert.match(fs.readFileSync(caminho(contexto, 'pendencias.md'), 'utf8'), /\| P-001 \| 3 \| Edição não salva o telefone \|/);
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia com confirmação move a linha para Descartadas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarPendencia(contexto, 'P-002', {
            status: 'descartado',
            confirmacaoHumana: true,
        });
        assert.equal(resultado.movidoPara, 'Descartadas');
        assert.equal(resultado.ativas, 2);
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.descartadas.find((item) => item.id === 'P-002').titulo, 'Adicionar campo cidade ao cadastro');
    } finally {
        limpar(raiz);
    }
});

test('editarPendencia recusa ID inexistente e status inválido', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(() => gravador.editarPendencia(contexto, 'P-999', { titulo: 'X' }), /não encontrada/);
        assert.throws(() => gravador.editarPendencia(contexto, 'P-001', { status: 'feito' }), /Status inválido/);
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- gravador: anotações

test('adicionarAnotacao anexa ao bloco antes dos traços', () => {
    const { raiz, contexto } = montarFixture();
    try {
        gravador.adicionarAnotacao(contexto, 'Ideia nova de teste');
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.equal(estado.anotacoes.length, 2);
        assert.deepEqual(estado.anotacoes[1], { id: null, texto: 'Ideia nova de teste', linhas: ['Ideia nova de teste'] });
        const texto = fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8');
        assert.ok(texto.indexOf('- Ideia nova de teste') < texto.indexOf('## Funciona'));
    } finally {
        limpar(raiz);
    }
});

test('adicionarAnotacao recusa quando não há bloco de anotações', () => {
    const { raiz, contexto } = montarFixture();
    try {
        fs.writeFileSync(caminho(contexto, 'estado-atual.md'), '# Estado atual\n\nSem bloco.\n');
        assert.throws(() => gravador.adicionarAnotacao(contexto, 'X'), /Anotações manuais/);
    } finally {
        limpar(raiz);
    }
});

test('capturarAnotacoes prefixa ID e cria a pendência correspondente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        gravador.adicionarAnotacao(contexto, 'Verificar máscara de outro DDD');
        const resultado = gravador.capturarAnotacoes(contexto);
        assert.deepEqual(resultado, { criadas: ['P-004'], paraAnalise: [], aviso: null });
        const estado = leitor.lerEstado(caminho(contexto, 'estado-atual.md'));
        assert.deepEqual(estado.anotacoes[1], { id: 'P-004', texto: 'Verificar máscara de outro DDD', linhas: ['Verificar máscara de outro DDD'] });
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.ultimoId, 'P-004');
        const nova = p.ativas.find((item) => item.id === 'P-004');
        assert.equal(nova.titulo, 'Verificar máscara de outro DDD');
        assert.equal(nova.motivo, 'Verificar máscara de outro DDD');
        assert.equal(nova.origem, 'estado-atual.md § anotacoes manuais'); // leitor normaliza a origem
    } finally {
        limpar(raiz);
    }
});

test('capturarAnotacoes manda para analise a pendência cuja anotação sumiu', () => {
    const { raiz, contexto } = montarFixture();
    try {
        gravador.editarPendencia(contexto, 'P-003', { status: 'pendente' });
        const caminhoEstado = caminho(contexto, 'estado-atual.md');
        const texto = fs.readFileSync(caminhoEstado, 'utf8');
        fs.writeFileSync(caminhoEstado, texto.replace(/^- P-003 .*\n/m, ''));
        const resultado = gravador.capturarAnotacoes(contexto);
        assert.deepEqual(resultado, { criadas: [], paraAnalise: ['P-003'], aviso: null });
        const p = leitor.lerPendencias(caminho(contexto, 'pendencias.md'));
        assert.equal(p.ativas.find((item) => item.id === 'P-003').status, 'analise');
        const log = leitor.lerLog(caminho(contexto, 'log.md'));
        assert.match(log.entradas[0].texto, /P-003/);
        assert.match(log.entradas[0].texto, /analise pelo usuário no Gerenciador/);
    } finally {
        limpar(raiz);
    }
});

test('capturarAnotacoes sem nada a fazer não reescreve os arquivos', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const antesEstado = fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8');
        const antesPendencias = fs.readFileSync(caminho(contexto, 'pendencias.md'), 'utf8');
        const resultado = gravador.capturarAnotacoes(contexto);
        assert.deepEqual(resultado, { criadas: [], paraAnalise: [], aviso: null });
        assert.equal(fs.readFileSync(caminho(contexto, 'estado-atual.md'), 'utf8'), antesEstado);
        assert.equal(fs.readFileSync(caminho(contexto, 'pendencias.md'), 'utf8'), antesPendencias);
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- gravador: decisões e armadilhas

test('adicionarDecisao anexa D6 na seção dada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.adicionarDecisao(contexto, 'Cidade é obrigatória no cadastro.', 'Dados e domínio');
        assert.equal(resultado.id, 'D6');
        const decisoes = leitor.lerDecisoes(caminho(contexto, 'decisoes.md'));
        const d6 = decisoes.find((decisao) => decisao.id === 'D6');
        assert.equal(d6.texto, 'Cidade é obrigatória no cadastro.');
        assert.equal(d6.secao, 'Dados e domínio');
    } finally {
        limpar(raiz);
    }
});

test('adicionarDecisao com proposta vai para Propostas não aprovadas', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.adicionarDecisao(contexto, 'Adicionar campo RG ao cadastro.', null, { proposta: true, propostaId: 'RG' });
        assert.equal(resultado.id, 'P-RG');
        assert.equal(resultado.secao, 'Propostas não aprovadas');
        const decisoes = leitor.lerDecisoes(caminho(contexto, 'decisoes.md'));
        const proposta = decisoes.find((decisao) => decisao.propostaId === 'P-RG');
        assert.ok(proposta);
        assert.equal(proposta.texto, 'Adicionar campo RG ao cadastro.');
    } finally {
        limpar(raiz);
    }
});

test('adicionarDecisao recusa seção inexistente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(
            () => gravador.adicionarDecisao(contexto, 'Texto.', 'Seção que não existe'),
            /não encontrada/,
        );
    } finally {
        limpar(raiz);
    }
});

test('adicionarArmadilha anexa o alerta na seção dada', () => {
    const { raiz, contexto } = montarFixture();
    try {
        gravador.adicionarArmadilha(contexto, 'Salvar sem validar → dado inválido → validar antes de gravar.', 'Dados / arquivo de texto');
        const armadilhas = leitor.lerArmadilhas(caminho(contexto, 'armadilhas.md'));
        assert.equal(armadilhas.length, 1);
        assert.equal(armadilhas[0].secao, 'Dados / arquivo de texto');
        assert.match(armadilhas[0].texto, /Salvar sem validar/);
    } finally {
        limpar(raiz);
    }
});

test('adicionarArmadilha recusa seção inexistente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(
            () => gravador.adicionarArmadilha(contexto, 'Texto.', 'Seção que não existe'),
            /não encontrada/,
        );
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- gravador: telas

test('editarStatusTela troca só o campo status do frontmatter', () => {
    const { raiz, contexto } = montarFixture();
    try {
        const resultado = gravador.editarStatusTela(contexto, 'clientes.md', 'em-andamento');
        assert.equal(resultado.status, 'em-andamento');
        const telas = leitor.lerTelas(contexto);
        assert.equal(telas[0].yaml.status, 'em-andamento');
        assert.equal(telas[0].yaml.rota, '/index.php');
        const texto = fs.readFileSync(path.join(contexto, 'telas', 'clientes.md'), 'utf8');
        assert.ok(texto.includes('status: em-andamento'));
        assert.ok(texto.includes('## Objetivo'));
    } finally {
        limpar(raiz);
    }
});

test('editarStatusTela recusa caminho fora de telas e tela inexistente', () => {
    const { raiz, contexto } = montarFixture();
    try {
        assert.throws(() => gravador.editarStatusTela(contexto, '../decisoes.md', 'funcional'), /Nome de tela inválido/);
        assert.throws(() => gravador.editarStatusTela(contexto, 'nao-existe.md', 'funcional'), /não encontrado/);
    } finally {
        limpar(raiz);
    }
});

// ---------------------------------------------------------------- projetos

test('projetos: lista vazia sem arquivo, adicionar, tocar e remover', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    try {
        assert.deepEqual(projetos.carregarProjetos(dadosDir), { versao: 1, projetos: [], ultimo: null });
        const criado = projetos.adicionarProjeto(dadosDir, 'Cadastro de Clientes', '/tmp/projeto-teste');
        assert.equal(criado.nome, 'Cadastro de Clientes');
        assert.equal(criado.caminho, '/tmp/projeto-teste');
        let lista = projetos.carregarProjetos(dadosDir);
        assert.equal(lista.projetos.length, 1);
        assert.equal(lista.ultimo, '/tmp/projeto-teste');
        const tocado = projetos.tocarProjeto(dadosDir, '/tmp/projeto-teste');
        assert.equal(tocado.caminho, '/tmp/projeto-teste');
        assert.ok(tocado.ultimoAcesso);
        projetos.adicionarProjeto(dadosDir, 'Outro', '/tmp/outro');
        lista = projetos.carregarProjetos(dadosDir);
        assert.equal(lista.projetos.length, 2);
        assert.equal(lista.ultimo, '/tmp/outro');
        assert.equal(projetos.removerProjeto(dadosDir, '/tmp/outro'), true);
        lista = projetos.carregarProjetos(dadosDir);
        assert.equal(lista.projetos.length, 1);
        assert.equal(lista.ultimo, '/tmp/projeto-teste');
        assert.equal(projetos.removerProjeto(dadosDir, '/tmp/outro'), false);
    } finally {
        limpar(dadosDir);
    }
});

test('projetos: formato versionado (versao 1) e migração de formato antigo', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    try {
        // Formato antigo, sem `versao`: é lido como versão 1, sem perder nada.
        fs.writeFileSync(path.join(dadosDir, 'projetos.json'), JSON.stringify({
            projetos: [{ nome: 'Antigo', caminho: '/tmp/antigo', ultimoAcesso: null }],
            ultimo: '/tmp/antigo',
        }));
        const lista = projetos.carregarProjetos(dadosDir);
        assert.equal(lista.versao, 1);
        assert.equal(lista.projetos.length, 1);
        assert.equal(lista.projetos[0].nome, 'Antigo');
        // Array solto (formato mais antigo ainda) também migra.
        fs.writeFileSync(path.join(dadosDir, 'projetos.json'), JSON.stringify([
            { nome: 'Só array', caminho: '/tmp/array' },
        ]));
        assert.equal(projetos.carregarProjetos(dadosDir).versao, 1);
        // Quem grava, grava versionado: a atualização não perde os projetos.
        projetos.adicionarProjeto(dadosDir, 'Novo', '/tmp/novo');
        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'projetos.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
        assert.equal(bruto.projetos.length, 2);
    } finally {
        limpar(dadosDir);
    }
});

test('projetos: recusa JSON inválido e nome vazio', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    try {
        fs.writeFileSync(path.join(dadosDir, 'projetos.json'), '{ inválido');
        assert.throws(() => projetos.carregarProjetos(dadosDir), /JSON inválido/);
        assert.throws(() => projetos.tocarProjeto(dadosDir, '/tmp/inexistente'), /JSON inválido/);
    } finally {
        limpar(dadosDir);
    }
    const dadosDir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-dados-'));
    try {
        assert.throws(() => projetos.adicionarProjeto(dadosDir2, ' ', '/tmp/x'), /não pode ser vazio/);
        assert.throws(() => projetos.tocarProjeto(dadosDir2, '/tmp/inexistente'), /não encontrado/);
    } finally {
        limpar(dadosDir2);
    }
});

// ---------------------------------------------------------------- modelo

test('modeloExiste é verdadeiro com o template presente', () => {
    assert.equal(modelo.modeloExiste(), true);
});

test('instalarContexto copia o template e recusa segunda instalação', () => {
    const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-destino-'));
    try {
        const resultado = modelo.instalarContexto(destino);
        assert.equal(resultado.contexto, path.join(destino, 'contexto'));
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'pendencias.md')));
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'decisoes.md')));
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'telas', '_modelo-tela.md')));
        assert.ok(fs.existsSync(path.join(destino, 'AGENTS.md')));
        assert.throws(() => modelo.instalarContexto(destino), /Já existe um contexto/);
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'pendencias.md')));
    } finally {
        limpar(destino);
    }
});

test('instalarContexto recusa destino inexistente', () => {
    assert.throws(
        () => modelo.instalarContexto(path.join(os.tmpdir(), 'gerenciador-contexto-vh-nao-existe-xyz')),
        /não encontrada/,
    );
});

test('instalarGuia copia o guia e recusa segunda instalação', () => {
    const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-destino-'));
    try {
        const caminhoGuia = modelo.instalarGuia(destino);
        assert.equal(caminhoGuia, path.join(destino, 'Instalacaoambiente.md'));
        assert.ok(fs.existsSync(caminhoGuia));
        const origem = path.resolve(__dirname, '..', 'guia-projeto-vazio', 'Instalacaoambiente.md');
        assert.equal(fs.readFileSync(caminhoGuia, 'utf8'), fs.readFileSync(origem, 'utf8'));
        assert.throws(() => modelo.instalarGuia(destino), /Já existe um Instalacaoambiente/);
    } finally {
        limpar(destino);
    }
});
