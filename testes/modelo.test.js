'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');
const padroes = require('../nucleo/padroes');
const filaGit = require('../nucleo/fila-git');
const modelo = require('../nucleo/modelo');

const MODELO = path.join(__dirname, '..', 'template');

function montarTemp(prefixo) {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

function limpar(caminho) {
    fs.rmSync(caminho, { recursive: true, force: true });
}

function ler(destino, ...partes) {
    return fs.readFileSync(path.join(destino, ...partes), 'utf8');
}

/** Template temporário injetável: cópia do template do repo, editável. */
function montarModeloTemp() {
    const raiz = montarTemp('gerenciador-contexto-vo-modelo-');
    const pastaModelo = path.join(raiz, 'template');
    fs.cpSync(MODELO, pastaModelo, { recursive: true });
    return { raiz, pastaModelo };
}

test('v-o: instalar manual traz AGENTS manual, fila e mapa com fila, sem variantes nem biblioteca', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    try {
        const resultado = modelo.instalarContexto(destino, { modoAgente: 'manual' });
        assert.equal(resultado.contexto, path.join(destino, 'contexto'));
        assert.equal(resultado.modoAgente, 'manual');
        assert.equal(resultado.padrao, 'Laravel sem Vite - Tailwind');
        // AGENTS.md é o AGENTS-manual.md do template, inteiro.
        assert.equal(ler(destino, 'AGENTS.md'), ler(MODELO, 'AGENTS-manual.md'));
        assert.equal(ler(destino, 'AGENTS.md').split(/\r\n|\n/)[0],
            '<!-- Versão do contexto: v-o-manual -->');
        // Variantes e biblioteca nunca são despejadas no destino.
        assert.equal(fs.existsSync(path.join(destino, 'AGENTS-manual.md')), false);
        assert.equal(fs.existsSync(path.join(destino, 'AGENTS-automatico.md')), false);
        assert.equal(fs.existsSync(path.join(destino, 'biblioteca-padroes')), false);
        assert.equal(fs.existsSync(path.join(destino, 'contexto', 'biblioteca-padroes')), false);
        // Fila instalada, idêntica à do template, sem "sempre limpo".
        const fila = ler(destino, 'contexto', 'fila-git.md');
        assert.equal(fila, ler(MODELO, 'contexto', 'fila-git.md'));
        assert.equal(fila.includes('sempre limpo'), false);
        assert.match(fila, /não commitada/);
        // Mapa com a fila (frase condicional + dono), como no template.
        assert.equal(ler(destino, 'contexto', 'mapa.md'), ler(MODELO, 'contexto', 'mapa.md'));
        // Contexto completo e padrão base com tag.
        for (const arquivo of ['estado-atual.md', 'pendencias.md', 'decisoes.md',
            'armadilhas.md', 'log.md', 'padroes-projeto.md',
            'telas/_modelo-tela.md', 'ferramentas/checar-sincronia.js', 'arquivo/.gitkeep']) {
            assert.ok(fs.existsSync(path.join(destino, 'contexto', arquivo)), arquivo);
        }
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso,
            'Laravel sem Vite - Tailwind');
        // Fila e padrão instalados em CRLF, igual ao resto do contexto:
        // nenhuma quebra LF solta nos dois arquivos.
        for (const arquivo of ['fila-git.md', 'padroes-projeto.md']) {
            const texto = ler(destino, 'contexto', arquivo);
            assert.ok(texto.includes('\r\n'), arquivo + ' sem CRLF');
            assert.equal(/(?<!\r)\n/.test(texto), false, arquivo + ' com LF solto');
        }
    } finally {
        limpar(destino);
    }
});

test('v-o: instalar automático (padrão) traz AGENTS automático, sem fila e mapa sem resíduo', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    try {
        const resultado = modelo.instalarContexto(destino);
        assert.equal(resultado.modoAgente, 'automatico');
        assert.equal(resultado.padrao, 'Laravel sem Vite - Tailwind');
        assert.equal(ler(destino, 'AGENTS.md'), ler(MODELO, 'AGENTS-automatico.md'));
        assert.equal(ler(destino, 'AGENTS.md').split(/\r\n|\n/)[0],
            '<!-- Versão do contexto: v-o-automatico -->');
        assert.equal(ler(destino, 'AGENTS.md').includes('fila-git'), false);
        assert.equal(fs.existsSync(path.join(destino, 'AGENTS-manual.md')), false);
        assert.equal(fs.existsSync(path.join(destino, 'AGENTS-automatico.md')), false);
        assert.equal(fs.existsSync(path.join(destino, 'biblioteca-padroes')), false);
        assert.equal(fs.existsSync(path.join(destino, 'contexto', 'biblioteca-padroes')), false);
        assert.equal(fs.existsSync(path.join(destino, 'contexto', 'fila-git.md')), false);
        assert.equal(ler(destino, 'contexto', 'mapa.md').includes('fila-git'), false);
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso,
            'Laravel sem Vite - Tailwind');
    } finally {
        limpar(destino);
    }
});

test('v-o: padrão escolhido vem da biblioteca do template e substitui a cópia recém-instalada', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    const { raiz, pastaModelo } = montarModeloTemp();
    try {
        // Padrão novo só na biblioteca do template injetado: o teste
        // nunca edita o template do repo.
        padroes.criarPadrao(path.join(pastaModelo, 'contexto', 'biblioteca-padroes'), 'meu-padrao',
            '# Padrões — meu\n\n## 1. Nomes\n\n- Item do padrão escolhido.\n');
        const resultado = modelo.instalarContexto(destino, {
            modoAgente: 'manual', padrao: 'meu-padrao', pastaModelo,
        });
        assert.equal(resultado.padrao, 'meu-padrao');
        const texto = ler(destino, 'contexto', 'padroes-projeto.md');
        assert.equal(texto.split('\r\n')[0], '<!-- padrão: meu-padrao -->');
        assert.equal(/(?<!\r)\n/.test(texto), false);
        assert.ok(texto.includes('Item do padrão escolhido.'));
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso, 'meu-padrao');
        // Padrão inexistente na biblioteca recusa no pré-voo, sem escrever.
        const outro = montarTemp('gerenciador-contexto-vo-destino-');
        try {
            assert.throws(
                () => modelo.instalarContexto(outro, { padrao: 'nao-existe', pastaModelo }),
                /não encontrado na biblioteca/,
            );
            assert.deepEqual(fs.readdirSync(outro), []);
        } finally {
            limpar(outro);
        }
    } finally {
        limpar(destino);
        limpar(raiz);
    }
});

test('v-o: pré-existentes preservados — AGENTS, padroes-projeto e fila', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    try {
        fs.mkdirSync(path.join(destino, 'contexto'), { recursive: true });
        fs.writeFileSync(path.join(destino, 'AGENTS.md'), '# Meu AGENTS\n');
        fs.writeFileSync(path.join(destino, 'contexto', 'padroes-projeto.md'), '# Meu padrão\n');
        fs.writeFileSync(path.join(destino, 'contexto', 'fila-git.md'), '# Minha fila\n');
        const resultado = modelo.instalarContexto(destino, { modoAgente: 'manual' });
        assert.equal(resultado.padrao, null);
        assert.equal(ler(destino, 'AGENTS.md'), '# Meu AGENTS\n');
        assert.equal(ler(destino, 'contexto', 'padroes-projeto.md'), '# Meu padrão\n');
        assert.equal(ler(destino, 'contexto', 'fila-git.md'), '# Minha fila\n');
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'pendencias.md')));
    } finally {
        limpar(destino);
    }
});

test('v-o: automático sobre fila com tarefas recusa no pré-voo, sem tocar em nada', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    try {
        const contexto = path.join(destino, 'contexto');
        fs.mkdirSync(contexto, { recursive: true });
        filaGit.adicionarTarefa(contexto, {
            tipo: 'commit', mensagem: 'feat: pendente', arquivos: ['a.js'],
        });
        const filaAntes = ler(destino, 'contexto', 'fila-git.md');
        assert.throws(
            () => modelo.instalarContexto(destino, { modoAgente: 'automatico' }),
            /recusada sem tocar em nada/,
        );
        // Nada foi escrito: só a fila pré-existente continua lá.
        assert.deepEqual(fs.readdirSync(destino), ['contexto']);
        assert.deepEqual(fs.readdirSync(contexto), ['fila-git.md']);
        assert.equal(ler(destino, 'contexto', 'fila-git.md'), filaAntes);
        // No manual, a mesma fila é preservada e a instalação segue.
        const resultado = modelo.instalarContexto(destino, { modoAgente: 'manual' });
        assert.equal(resultado.modoAgente, 'manual');
        assert.equal(ler(destino, 'contexto', 'fila-git.md'), filaAntes);
        assert.equal(filaGit.lerFila(contexto).tarefas.length, 1);
    } finally {
        limpar(destino);
    }
});

test('v-o: guarda de pendencias existente recusa segunda instalação', () => {
    const destino = montarTemp('gerenciador-contexto-vo-destino-');
    try {
        modelo.instalarContexto(destino, { modoAgente: 'manual' });
        assert.throws(
            () => modelo.instalarContexto(destino, { modoAgente: 'manual' }),
            /Já existe um contexto/,
        );
        assert.throws(
            () => modelo.instalarContexto(path.join(os.tmpdir(), 'gerenciador-contexto-vo-nao-existe-xyz')),
            /não encontrada/,
        );
    } finally {
        limpar(destino);
    }
});
