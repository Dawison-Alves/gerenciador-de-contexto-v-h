#!/usr/bin/env node
// Checagem doc x codigo: compara `doc_revisada_em` do frontmatter com a data
// de modificacao dos arquivos listados em `arquivos:`.
// Uso: node contexto/ferramentas/checar-sincronia.js
// Saida: 1 linha por tela. Sai com codigo 1 se houver doc desatualizada.
// Modelos `_*.md` sao ignorados (nao sao telas reais).
// Em repositorio git, usa a data do commit quando o arquivo esta limpo; se
// estiver alterado/não commitado, usa mtime. Em clones, isso evita marcar
// tudo como desatualizado so porque o checkout tem data de hoje.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..', '..');
const dir = path.join(root, 'contexto', 'telas');
const TOLERANCIA_MS = 24 * 60 * 60 * 1000; // 1 dia

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function dataModificacao(abs, rel) {
  const mtime = fs.statSync(abs).mtime.getTime();
  try {
    const sujo = git(['status', '--porcelain', '--', rel]);
    if (sujo) return mtime;
    const data = git(['log', '-1', '--format=%cs', '--', rel]);
    if (data) return new Date(data + 'T00:00:00').getTime();
  } catch {
    // sem git disponivel: fica o mtime
  }
  return mtime;
}

let problemas = 0;
const telas = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort();

for (const nome of telas) {
  const txt = fs.readFileSync(path.join(dir, nome), 'utf8');
  const md = txt.match(/doc_revisada_em:\s*(\d{4}-\d{2}-\d{2})/);
  const bloco = txt.match(/arquivos:\s*\r?\n((?:\s*-\s*.+\r?\n)+)/);
  const arqs = bloco ? [...bloco[1].matchAll(/-\s*(.+)/g)].map((m) => m[1].trim()) : [];
  const status = (txt.match(/status:\s*([^\s#]+)/) || [])[1];

  if (!md) {
    console.log(`${nome.padEnd(38)} SEM-DATA  (frontmatter sem doc_revisada_em)`);
    problemas++;
    continue;
  }
  if (arqs.length === 0) {
    if (status === 'em-planejamento') {
      console.log(`${nome.padEnd(38)} ok (em-planejamento, sem arquivos)`);
      continue;
    }
    console.log(`${nome.padEnd(38)} SEM-LISTA (frontmatter sem arquivos: [])`);
    problemas++;
    continue;
  }

  const dataDoc = new Date(md[1] + 'T00:00:00').getTime() + TOLERANCIA_MS;
  const velhos = [];
  for (const a of arqs) {
    const abs = path.join(root, a);
    if (!fs.existsSync(abs)) { velhos.push('FALTA:' + a); continue; }
    const mt = dataModificacao(abs, a);
    if (mt > dataDoc) velhos.push(a + '@' + new Date(mt).toISOString().slice(0, 10));
  }

  if (velhos.length) {
    problemas++;
    console.log(`${nome.padEnd(38)} DESSINC   ${velhos.join('; ')}`);
  } else {
    console.log(`${nome.padEnd(38)} ok`);
  }
}

console.log(problemas ? `\n${problemas} doc(s) para revisar: o codigo mudou depois da doc.` : '\nTodas as docs estao em sincronia.');
process.exit(problemas ? 1 : 0);
