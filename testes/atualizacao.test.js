'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const atualizacao = require('../nucleo/atualizacao');

test('compararVersoes: maior, menor e igual', () => {
    assert.equal(atualizacao.compararVersoes('1.4.0', '1.3.0'), 1);
    assert.equal(atualizacao.compararVersoes('1.3.0', '1.4.0'), -1);
    assert.equal(atualizacao.compararVersoes('1.4.0', '1.4.0'), 0);
});

test('compararVersoes: compara por número, não por texto (1.10.0 > 1.9.0)', () => {
    assert.equal(atualizacao.compararVersoes('1.10.0', '1.9.0'), 1);
    assert.equal(atualizacao.compararVersoes('1.9.0', '1.10.0'), -1);
});

test('compararVersoes: aceita prefixo "v" e descarta sufixo de pré-lançamento', () => {
    assert.equal(atualizacao.compararVersoes('v1.4.0', '1.4.0'), 0);
    assert.equal(atualizacao.compararVersoes('1.4.0-beta.1', '1.4.0'), 0);
    assert.equal(atualizacao.compararVersoes('1.4.1-beta.1', '1.4.0'), 1);
});

test('compararVersoes: versão incompleta vale como zeros à direita', () => {
    assert.equal(atualizacao.compararVersoes('1.4', '1.4.0'), 0);
    assert.equal(atualizacao.compararVersoes('2', '1.9.9'), 1);
});

test('compararVersoes: entrada inválida vira 0.0.0', () => {
    assert.equal(atualizacao.compararVersoes(null, '0.0.0'), 0);
    assert.equal(atualizacao.compararVersoes('abc', '0.0.1'), -1);
});

test('ehAtualizacaoDisponivel: só quando a remota é maior', () => {
    assert.equal(atualizacao.ehAtualizacaoDisponivel('1.3.0', '1.4.0'), true);
    assert.equal(atualizacao.ehAtualizacaoDisponivel('1.4.0', '1.4.0'), false);
    assert.equal(atualizacao.ehAtualizacaoDisponivel('1.4.0', '1.3.0'), false);
    assert.equal(atualizacao.ehAtualizacaoDisponivel('1.4.0', null), false);
    assert.equal(atualizacao.ehAtualizacaoDisponivel(null, '1.4.0'), false);
});

test('lerChangelog: lê o CHANGELOG.md do repositório', () => {
    const texto = atualizacao.lerChangelog();
    assert.match(texto, /1\.4\.0/);
    assert.match(texto, /Instalador Windows/);
    assert.match(texto, /1\.0\.0/);
});

test('lerChangelog: lê um arquivo informado e falha se não existir', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vh-changelog-'));
    const arquivo = path.join(dir, 'CHANGELOG.md');
    fs.writeFileSync(arquivo, '## 9.9.9 — teste\n', 'utf8');
    assert.equal(atualizacao.lerChangelog(arquivo), '## 9.9.9 — teste\n');
    assert.throws(
        () => atualizacao.lerChangelog(path.join(dir, 'inexistente.md')),
        /ENOENT/,
    );
    fs.rmSync(dir, { recursive: true, force: true });
});

test('caminhoChangelog: aponta para o CHANGELOG.md da raiz do app', () => {
    assert.equal(
        atualizacao.caminhoChangelog(),
        path.join(__dirname, '..', 'CHANGELOG.md'),
    );
    assert.equal(fs.existsSync(atualizacao.caminhoChangelog()), true);
});
