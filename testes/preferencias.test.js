'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const preferencias = require('../nucleo/preferencias');

function limpar(raiz) {
    fs.rmSync(raiz, { recursive: true, force: true });
}

test('preferencias: sem arquivo, salvar e ler o tema (versao 1)', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-prefs-'));
    try {
        assert.deepEqual(preferencias.lerPreferencias(dadosDir), { versao: 1, tema: null });
        const tema = { id: 'azul', nome: 'Azul', primaria: '#2563eb', fundo: '#eff6ff', modo: 'escuro' };
        const salvas = preferencias.salvarTema(dadosDir, tema);
        assert.equal(salvas.versao, 1);
        assert.deepEqual(salvas.tema, tema);
        // O arquivo no disco é o formato versionado.
        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'preferencias.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
        assert.equal(bruto.tema.modo, 'escuro');
        // Ler de volta devolve o mesmo tema.
        assert.deepEqual(preferencias.lerPreferencias(dadosDir).tema, tema);
    } finally {
        limpar(dadosDir);
    }
});

test('preferencias: formato antigo sem versao é lido como versão 1', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-prefs-'));
    try {
        fs.writeFileSync(path.join(dadosDir, 'preferencias.json'), JSON.stringify({
            tema: { id: 'verde', nome: 'Verde', primaria: '#15803d', fundo: '#f0fdf4' },
        }));
        const lidas = preferencias.lerPreferencias(dadosDir);
        assert.equal(lidas.versao, 1);
        assert.equal(lidas.tema.id, 'verde');
        // Sem modo salvo, o modo é claro.
        assert.equal(lidas.tema.modo, 'claro');
        // Salvar de novo grava versionado.
        preferencias.salvarTema(dadosDir, lidas.tema);
        const bruto = JSON.parse(fs.readFileSync(path.join(dadosDir, 'preferencias.json'), 'utf8'));
        assert.equal(bruto.versao, 1);
    } finally {
        limpar(dadosDir);
    }
});

test('preferencias: JSON inválido é recusado; tema incompleto vira nulo', () => {
    const dadosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gerenciador-contexto-vh-prefs-'));
    try {
        fs.writeFileSync(path.join(dadosDir, 'preferencias.json'), '{ inválido');
        assert.throws(() => preferencias.lerPreferencias(dadosDir), /JSON inválido/);
        // salvarTema não perde o tema novo por causa do arquivo corrompido.
        const salvas = preferencias.salvarTema(dadosDir, { id: 'neutro', nome: 'Neutro', primaria: '#475569', fundo: '#f4f4f5', modo: 'claro' });
        assert.equal(salvas.tema.id, 'neutro');
        assert.equal(preferencias.lerPreferencias(dadosDir).tema.id, 'neutro');
        // Tema sem cores não vale: vira nulo em vez de quebrar a tela.
        assert.deepEqual(preferencias.salvarPreferencias(dadosDir, { tema: { id: 'x' } }).tema, null);
        assert.throws(() => preferencias.lerPreferencias(' '), /não informada/);
    } finally {
        limpar(dadosDir);
    }
});
