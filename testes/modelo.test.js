'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const leitor = require('../nucleo/leitor');
const padroes = require('../nucleo/padroes');
const modelo = require('../nucleo/modelo');

function montarTemp(prefixo) {
    return fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
}

function limpar(caminho) {
    fs.rmSync(caminho, { recursive: true, force: true });
}

test('instalarContexto sem dadosDir copia o padrão base da semente com tag', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    try {
        const resultado = modelo.instalarContexto(destino);
        assert.equal(resultado.padrao, 'Laravel sem Vite - Tailwind');
        const arquivo = path.join(destino, 'contexto', 'padroes-projeto.md');
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.equal(texto.split('\n')[0], '<!-- padrão: Laravel sem Vite - Tailwind -->');
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso, 'Laravel sem Vite - Tailwind');
        // O template não tem mais o arquivo: ele veio da semente.
        assert.equal(
            fs.existsSync(path.join(__dirname, '..', 'modelo-contexto', 'contexto', 'padroes-projeto.md')),
            false,
        );
    } finally {
        limpar(destino);
    }
});

test('instalarContexto com dadosDir semeia a biblioteca e copia o padrão base', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    const dadosDir = montarTemp('gerenciador-contexto-vh-dados-');
    try {
        const resultado = modelo.instalarContexto(destino, dadosDir);
        assert.equal(resultado.padrao, 'Laravel sem Vite - Tailwind');
        assert.ok(fs.existsSync(path.join(dadosDir, 'padroes', 'Laravel sem Vite - Tailwind.md')));
        assert.deepEqual(padroes.listarPadroes(dadosDir).map((item) => item.nome), ['Laravel sem Vite - Tailwind']);
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso, 'Laravel sem Vite - Tailwind');
    } finally {
        limpar(destino);
        limpar(dadosDir);
    }
});

test('instalarContexto usa o padrão base editado da biblioteca, sem tocar na semente', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    const dadosDir = montarTemp('gerenciador-contexto-vh-dados-');
    try {
        padroes.semearPadraoBase(dadosDir);
        const biblioteca = path.join(dadosDir, 'padroes', 'Laravel sem Vite - Tailwind.md');
        fs.appendFileSync(biblioteca, '\n## 99. Teste\n\n- Item editado na biblioteca.\n');
        const resultado = modelo.instalarContexto(destino, dadosDir);
        assert.equal(resultado.padrao, 'Laravel sem Vite - Tailwind');
        const texto = fs.readFileSync(path.join(destino, 'contexto', 'padroes-projeto.md'), 'utf8');
        assert.ok(texto.includes('Item editado na biblioteca.'));
        assert.equal(texto.split('\n')[0], '<!-- padrão: Laravel sem Vite - Tailwind -->');
        assert.equal(
            fs.readFileSync(padroes.caminhoSementeBase(), 'utf8').includes('Item editado na biblioteca.'),
            false,
        );
    } finally {
        limpar(destino);
        limpar(dadosDir);
    }
});

test('instalarContexto sem biblioteca e sem semente instala sem padrão e não quebra', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    try {
        const resultado = modelo.instalarContexto(destino, undefined, {
            sementeBase: path.join(os.tmpdir(), 'gerenciador-contexto-vh-semente-inexistente.md'),
        });
        assert.equal(resultado.padrao, null);
        assert.equal(fs.existsSync(path.join(destino, 'contexto', 'padroes-projeto.md')), false);
        assert.ok(fs.existsSync(path.join(destino, 'contexto', 'pendencias.md')));
        assert.equal(leitor.lerContextoCompleto(destino).padraoEmUso, null);
    } finally {
        limpar(destino);
    }
});

test('instalarContexto não sobrescreve um padroes-projeto.md já existente', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    try {
        const contexto = path.join(destino, 'contexto');
        fs.mkdirSync(contexto, { recursive: true });
        fs.writeFileSync(path.join(contexto, 'padroes-projeto.md'), '# Meu padrão\n');
        const resultado = modelo.instalarContexto(destino);
        assert.equal(resultado.padrao, null);
        assert.equal(fs.readFileSync(path.join(contexto, 'padroes-projeto.md'), 'utf8'), '# Meu padrão\n');
    } finally {
        limpar(destino);
    }
});

test('1.8.1: instalar contexto traz o AGENTS inteiro do template, sem sobrescrever existente', () => {
    const destino = montarTemp('gerenciador-contexto-vh-destino-');
    const destinoComAgents = montarTemp('gerenciador-contexto-vh-destino-');
    try {
        const template = fs.readFileSync(
            path.join(__dirname, '..', 'modelo-contexto', 'AGENTS.md'), 'utf8',
        );
        modelo.instalarContexto(destino);
        assert.equal(fs.readFileSync(path.join(destino, 'AGENTS.md'), 'utf8'), template);
        assert.equal(template.includes('# Posicionamento'), true);
        assert.equal(template.includes('# Comandos'), true);
        assert.equal(template.includes('# Funcionamento do contexto'), true);

        fs.writeFileSync(path.join(destinoComAgents, 'AGENTS.md'), '# Meu AGENTS\n');
        modelo.instalarContexto(destinoComAgents);
        assert.equal(
            fs.readFileSync(path.join(destinoComAgents, 'AGENTS.md'), 'utf8'),
            '# Meu AGENTS\n',
        );
    } finally {
        limpar(destino);
        limpar(destinoComAgents);
    }
});
