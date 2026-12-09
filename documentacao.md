# Gerenciador de Contexto v-h — documentação

> **Versão atual: 1.2.0** (desktop/Electron, v-h).
> As regras do agente ficam em `AGENTS.md`. A v-h é só desktop; a versão
> web 0.1 foi removida na 1.1.0.
>
> Este documento é o dono da documentação do produto: arquitetura, contrato dos
> arquivos, interface, build, testes, limites, histórico e rumo. Uma sessão nova
> deve começar por **“Estado atual e próximo passo”**, **“Histórico de versões”**
> e **“Pontos em aberto”**.
>
> A v-h deriva da versão **0.13.0** e do formato de contexto **vh-2**
> (testado em `~/workspace/teste-sistema-contexto/`, relatório
> `RELATORIO-V2.md`). O contrato de interfaces da v-h está em
> `CONTRATO-VH.md`.

## Os três sistemas do repositório

Este repositório reúne três sistemas independentes:

| Sistema | Papel | Onde fica |
|---|---|---|
| **Contexto** | Modelo de contexto instalado nos projetos gerenciados | `modelo-contexto/` (formato vh-2 em branco) |
| **Instalador de ambiente** | Guia de instalação do ambiente dos projetos | `guia-projeto-vazio/Instalacaoambiente.md` |
| **Gerenciador de Contexto v-h** | Este app desktop (Electron) | raiz (`electron/`, `nucleo/`, `tela/`, `modelo-contexto/`) |

- **Este documento e o `AGENTS.md` da raiz são do Gerenciador de Contexto v-h.**
- O `AGENTS.md` dentro de `modelo-contexto/` é o modelo vigente — é o modelo
  a instalar em outros projetos, não regra deste repositório.
- **`guia-projeto-vazio/` só é alterado em tarefa expressa** do projeto
  Instalador de ambiente. A regra de precedência está no `AGENTS.md` da raiz.
- **`modelo-contexto/` é o template que o instalador copia.** Ele é o formato
  vh-2 em branco: nenhuma função do contexto original pode ser perdida nele
  (ver “Origem vh-2 e regressão funcional”).

## Estado atual e próximo passo

| Campo | Valor |
|---|---|
| Versão | **1.2.0** |
| Natureza | Desktop portátil (Electron), leitura + **gerenciamento completo do contexto** |
| Última etapa concluída | 1.2.0 — `build.bat`: gerar o executável em um clique no Windows (duplo clique instala dependências, roda os testes e gera o `.exe` portátil, com etapas numeradas e parada em caso de erro) |
| Testes | `npm test` (leitor + gravador + nucleo-vh), `npm run smoke`, smoke do app empacotado e do `.exe` único |
| Próximo passo | **Fase 2**: `fs.watch`, memória de janela, `.zip` da pasta portátil e atalho |
| Bloqueios | Nenhum |
| Commit | **Não publicado ainda** — a 1.1.1 está sendo publicada pelo navegador em tarefa separada; a 1.2.0 será publicada depois, em commit próprio |

O que já funciona:

- janela desktop com seletor nativo de pasta;
- leitura do **contexto completo** (`pendencias.md`, `estado-atual.md`,
  `log.md`, `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md`,
  `telas/`) com o mesmo contrato da 0.1 para pendências e estado;
- cards, filtros, contadores, anotações, alerta de inconsistência e tema
  claro/escuro;
- **alteração manual de status** de uma pendência da seção Ativas, com gravação
  atômica e detecção de alteração externa;
- **criar e editar pendências**, capturar anotações manuais como pendências;
- **adicionar entradas ao log** (com rotação automática), **decisões**,
  **armadilhas** e **anotações**; editar o status de telas;
- **instalar contexto limpo (vh-2)** e **guia de projeto vazio** em projetos
  novos, sem sobrescrever contexto existente;
- **projetos salvos** em `dados/projetos.json`;
- rodapé fixo com a versão em uso;
- pasta `dados/` ao lado do executável;
- build em pasta portátil e em arquivo único.
- gerar o executável em um clique no Windows (`build.bat`: `npm install` +
  testes + `npm run dist:portable`).

O que **não** existe ainda:

- mover linhas entre Ativas/Concluídas/Descartadas (a Opção A não move);
- atualização automática do app;
- `fs.watch` (hoje o auto-refresh é polling de 10 s);
- assinatura de código/auto-update.

## 1. O que é

Gerenciador local que mostra o contexto de um projeto baseado em texto
(`contexto/*.md`) e permite **gerenciar** esse contexto. O painel dá um quadro
visual (status, prioridade, origem, filtros) sem custo de tokens: quem lê é o
app, não o agente.

| Versão | Stack | Estado | Onde |
|---|---|---|---|
| **1.0 (v-h)** | Electron + Node + HTML/CSS/JS | **Atual** | raiz do repositório |
| 0.13 | Electron + Node + HTML/CSS/JS | Anterior (só status de pendência) | — |
| 0.1 | PHP + CSS + JS, servidor embutido | Removida na 1.1.0 | — |

Princípios que valem para todas:

- **Ferramenta externa**: não é copiada para dentro de um projeto. Existe uma
  única cópia que aponta para qualquer projeto pelo campo de pasta.
- **A única escrita é a humana**: o app altera o contexto só por ação explícita
  do usuário na tela; o agente nunca marca `concluido`/`descartado`.
- Os `.md` continuam sendo a fonte da verdade; o painel é um espelho visual.
- **Uso local**: o desktop não abre porta de rede.

### Por que existe

A fila de pendências fica difícil de enxergar em Markdown. O painel mostra
status, prioridade, origem e filtros sem gastar contexto do agente — e agora
também mostra e edita o resto do contexto (log, decisões, armadilhas, telas)
e instala o modelo em projetos novos.

### Origem vh-2 e regressão funcional

O formato de contexto da v-h é o **vh-2**, 2ª rodada do teste do sistema de
contexto (`RELATORIO-V2.md`). A regressão funcional item por item (§7 do
relatório, por `grep` no `AGENTS.md` de cada versão + árvore de arquivos)
concluiu: **nenhuma função foi perdida em vh-1 nem em vh-2** — autorização,
protocolos de sessão, abrir/fechar dia, checkpoint, rotação do log, captura de
anotações, ID/prioridade/status de pendências, `concluido`/`descartado` só do
usuário, decisões, armadilhas, padrões, checagem de sincronia, um dono por
informação, `AGENTS.md` intocável, auto-preenchimento, aviso antes de executar
e git. O template `modelo-contexto/` é o vh-2 em branco: a estrutura e as
regras foram preservadas integralmente; só o conteúdo do projeto-veículo
(Cadastro de Clientes) foi removido e os padrões foram generalizados (sem
Laravel/Filament).

Limitações honestas da validação vh-2 (§9 do relatório), que valem para o
formato:

- os construtores/críticos foram Muse como proxy, não o big-pickle (OpenCode
  Zen, free, 200k) — comportamento e custo real em tokens podem diferir;
- tokens estimados (chars/4, erro potencial de ±10–30%), não medidos;
- sem repositório git no ambiente de teste — a parte de git/commit do sistema
  não foi testada ali;
- `Get-Date` é PowerShell (Windows) no original; o teste usou `date` Linux com
  `TZ=America/Fortaleza`.

## 2. Regras que não podem ser quebradas

1. **Escrita isolada.** Só `nucleo/gravador.js` escreve em arquivos de
   contexto, com gravação atômica e detecção de alteração externa (revisão por
   hash). `nucleo/projetos.js` só escreve `dados/projetos.json`.
2. **`concluido` e `descartado` são exclusivos do usuário.** O agente nunca os
   marca; o painel oferece os dois como clique humano explícito, com
   confirmação. `editarPendencia` recusa os dois sem `confirmacaoHumana:true`
   explícito.
3. **Instalação nunca sobrescreve.** `nucleo/modelo.js` recusa instalar se já
   existir `contexto/pendencias.md` (ou `Instalacaoambiente.md`) no destino.
4. **Ferramenta externa.** O painel não entra em `contexto/`, `public/` nem no
   git de um projeto gerenciado — exceto para instalar o template, por ordem
   explícita do usuário na aba Instalar.
5. **Todo texto dos `.md` entra com `textContent`**, nunca `innerHTML`. Os
   arquivos são escritos por IA e por pessoas; tratar como não confiável.
6. **`nucleo/leitor.js` é puro e somente leitura.**
7. **Desktop sem servidor HTTP.** Não há porta, `Host` ou `REMOTE_ADDR` a
   validar; a tela fala com o processo principal por IPC.
8. **Electron seguro.** `contextIsolation`, `sandbox`, `nodeIntegration` desligado,
   CSP restritiva e preload mínimo.
9. **Documentação e versão andam juntas.** Toda etapa concluída atualiza este
   documento e sobe um minor em `package.json` (regra da v-h: `1.0.0` →
   `1.1.0` → …).
10. **Commit só com `PODE COMMITAR`**, seguido de `git push` e tag da versão.

## 3. Estrutura do repositório

```text
raiz/                        versão 1.2.0 (desktop, v-h)
├── AGENTS.md                instruções do agente
├── CONTRATO-VH.md           contrato de interfaces da v-h (não apagar)
├── documentacao.md          este documento
├── README.md                entrada curta
├── LICENSE                  licença MIT
├── package.json             versão 1.2.0, scripts e build
├── build.bat                gerar o .exe em um clique (Windows)
├── electron/
│   ├── main.js              janela, IPC, diálogos, instância única, dados/
│   └── preload.js           contextBridge (ler, alterarStatus, lerCompleto, projetos, instalar, ...)
├── nucleo/
│   ├── leitor.js            leitor puro: pendencias, estado + decisoes, armadilhas, log, padroes, telas, mapa
│   ├── gravador.js          única escrita em contexto: status, log, pendencias, anotacoes, decisoes, armadilhas, telas
│   ├── projetos.js          projetos salvos em dados/projetos.json
│   └── modelo.js            instalar contexto limpo (vh-2) e guia de projeto vazio
├── tela/
│   ├── index.html           estrutura + CSP
│   ├── painel.js            IPC, 8 abas, cards, filtros, status, auto-refresh
│   └── painel.css           aparência e tema
├── testes/
│   ├── leitor.test.js       testes do leitor (node:test)
│   ├── gravador.test.js     testes do gravador (node:test)
│   ├── nucleo-vh.test.js    testes das funções novas da v-h (node:test)
│   ├── smoke-electron.js    abre o app via CDP, testa e fecha
│   └── fixtures/projeto/    projeto de exemplo com contexto
├── modelo-contexto/         template vh-2 em branco (instalado em projetos novos)
│   ├── AGENTS.md            regras do contexto (cópia da vh-2)
│   └── contexto/
│       ├── mapa.md          índice do projeto, dono de cada informação
│       ├── estado-atual.md  snapshot curto, yaml null, anotações vazias
│       ├── pendencias.md    ultimo_id P-000, Ativas 0, tabelas vazias
│       ├── log.md           sem entradas
│       ├── decisoes.md      seções vazias
│       ├── armadilhas.md    seções com exemplo genérico
│       ├── padroes-projeto.md  defaults genéricos (sem stack)
│       ├── telas/_modelo-tela.md  modelo de doc de tela
│       ├── ferramentas/checar-sincronia.js  doc × código
│       └── arquivo/.gitkeep  histórico rotacionado do log
├── guia-projeto-vazio/      guia de instalação do ambiente dos projetos
│   └── Instalacaoambiente.md
├── dist/                    build gerado (ignorado)
└── node_modules/            dependências (ignorado)
```

Não existem mais na raiz: `DESKTOP.md`, `painel-contexto.md` e `old/`
(versão 0.1 web/PHP, removida na 1.1.0). O primeiro foi incorporado a este
documento.

### Dono de cada responsabilidade

| Responsabilidade | Arquivo |
|---|---|
| Janela, seletor de pasta, IPC, pasta `dados/` | `electron/main.js` |
| Ponte segura para a tela | `electron/preload.js` |
| Interpretar Markdown (tabelas, yaml, anotações, decisões, log, telas, mapa) | `nucleo/leitor.js` |
| Gravar no contexto (atômico, com revisão) | `nucleo/gravador.js` |
| Projetos salvos | `nucleo/projetos.js` |
| Instalar template e guia | `nucleo/modelo.js` |
| Template vh-2 em branco | `modelo-contexto/` |
| Estrutura da tela | `tela/index.html` |
| Buscar via IPC, desenhar abas, cards, filtros, status, auto-refresh | `tela/painel.js` |
| Aparência | `tela/painel.css` |
| Testes do leitor, do gravador e das funções novas | `testes/leitor.test.js`, `testes/gravador.test.js`, `testes/nucleo-vh.test.js` |
| Teste de fumaça do Electron | `testes/smoke-electron.js` |

## 4. Versões

### Regra de numeração

- Versão 0.1: painel web em PHP (legado).
- Versão 0.12: desktop Electron — Fase 1 + reestruturação.
- Versão 0.13: alteração manual de status + renomeação visível + rodapé.
- **Versão 1.0.0 (v-h): contexto completo + instalação + projetos salvos.**
  Deriva da 0.13.0 e do formato vh-2.
- **Cada etapa concluída sobe um minor**: `1.0.0` → `1.1.0` → `1.2.0`.
- O número aparece em `package.json`, neste documento, no `README.md` e na tag
  do Git.
- A tag `v0.1` aponta para o commit da versão web original; a `v0.12` aponta
  para o commit da reestruturação desktop; a `v0.13` para o gerenciador; a
  `v1.0` para a v-h.
- Commit e tag só são criados com `PODE COMMITAR`.

### Histórico de versões

| Versão | Data | O que mudou | Testes |
|---|---|---|---|
| 0.1 | commit `d02e86b` | Painel web em PHP: tela, API JSON, leitor de `pendencias.md`/`estado-atual.md`, `.bat`, somente leitura. | `php -l`, uso manual |
| 0.12.0 | 2026-12-05 | App desktop Electron portátil; porte do leitor para Node; janela, seletor nativo, IPC seguro, CSP, pasta `dados/`; build em pasta e `.exe` único; versão web 0.1 movida para fora da raiz; `AGENTS.md` + `documentacao.md`; README curto; versionamento por etapa. | 11 testes do leitor; smoke dev, empacotado e `.exe`; paridade PHP × Node; build `dir` e `portable` |
| 0.13.0 | 2026-12-07 | **Gerenciador de Contexto**: alteração manual de status (Opção A) em `nucleo/gravador.js`, com gravação atômica e hash de alteração externa; IPC `painel:alterarStatus` e `painel:versao`; contadores por status; confirmação para concluído/descartado; rodapé com versão; renomeação visível, `appId`, artefatos e chave de `localStorage`; 8 testes do gravador; smoke passa a alterar status em cópia temporária. | `npm test` (19); `npm run smoke`; smoke do empacotado e do `.exe` único; `node --check` em todos os arquivos |
| 1.0.0 | 2026-12-09 | **v-h**: leitura do contexto completo (`lerDecisoes`, `lerArmadilhas`, `lerLog`, `lerPadroes`, `lerTelas`, `lerMapa`, `lerContextoCompleto`); escrita em todos os arquivos do contexto (log com rotação, criar/editar pendência, capturar anotações, decisões, armadilhas, status de tela); projetos salvos (`nucleo/projetos.js`); instalação de contexto limpo vh-2 e guia de projeto vazio (`nucleo/modelo.js` + `modelo-contexto/`); 8 abas no painel; novos canais IPC; licença MIT; `appId` `br.com.gerenciadordecontexto.vh`. | `npm test` (59 testes: 19 existentes + 40 `nucleo-vh`); `npm run smoke`; smoke do empacotado e do `.exe` único; `node --check` em todos os arquivos |
| 1.1.0 | 2026-12-09 | Pasta `old/` (versão 0.1 web/PHP) removida por ordem do Dawison em 2026-12-09; a v-h é só desktop. Pasta `Insrucoes/` removida na mesma etapa, também por ordem do Dawison; `Instalacaoambiente.md` realocado para `guia-projeto-vazio/`. | `npm test` (59 testes); `node --check` em todos os arquivos |
| 1.1.1 | 2026-12-09 | **Correção (patch, não minor):** `window.prompt` não é implementado no Electron — retornava `null` e os botões "Salvar projeto atual", "Editar" (pendência) e "Trocar status" (tela) não faziam nada. Substituído por formulários embutidos: campo de nome na seção "Salvar projeto atual" (pré-preenchido com o último segmento da raiz; vazio mostra "Informe o nome do projeto."), formulário de edição dentro do cartão da pendência (título, motivo, pri, status em lista) e painel de novo status dentro do cartão da tela. `window.confirm` mantido (funciona no Electron). Fluxo IPC (`painel:salvarProjeto`, `editarPendencia`, `editarStatusTela`) inalterado. | `npm test` (59 testes); `node --check` em todos os arquivos; teste funcional no Chromium com `window.painel` simulado (10 verificações: edição, troca de status, salvar com nome, aviso de nome vazio, `window.prompt` nunca chamado) |
| 1.2.0 | 2026-12-09 | **`build.bat` — gerar o executável em um clique (Windows):** duplo clique na raiz do repo verifica Node.js/npm (mensagem clara se faltar), roda `npm install`, `npm test` e `npm run dist:portable` em etapas numeradas `[1/4]`–`[4/4]`, para com erro e pausa se qualquer etapa falhar, e mostra o `.exe` gerado em `dist\` ao final. Sem porcentagem inventada: o progresso real vem dos logs do npm/electron-builder. Usa `call` antes de cada `npm` (sem ele o `.bat` encerraria) e `%~dp0` para rodar a partir da pasta do script. | `npm test` (59 testes); revisão linha a linha do `.bat` (o build em si não foi rodado aqui — alvo Windows) |

> A tag `v1.0` marca o commit da v-h. A `v0.13` marca a alteração de status; a
> `v0.12`, a reestruturação desktop; a `v0.1`, a versão web em PHP.

## 5. Como usar

### Desktop (1.0)

1. Copie a pasta `dist\win-unpacked` inteira (ou use o release).
2. Execute `Gerenciador de Contexto v-h.exe`.
3. Clique em **Procurar…** e escolha a raiz do projeto (com `contexto/` dentro)
   ou a própria pasta do contexto.
4. **Carregar**. A última pasta fica lembrada.

Extras da tela:

- **Atualizar sozinho (10 s)**: recarrega enquanto o agente trabalha.
- **Atualizar agora**: força a leitura.
- **Abrir pasta**: abre a pasta do contexto no Explorer.
- **Alterar status**: abre as cinco opções e grava a escolha em
  `pendencias.md`; concluído/descartado pedem confirmação.
- Filtros: Ativas, Pendente, Parcial, Em análise, Origem: anotação, Concluídas,
  Descartadas, Todas.

Dados e preferências ficam em `dados/`, ao lado do executável. Não há
instalação, registro no Windows, porta ou navegador.

### Instalar um contexto limpo num projeto novo

1. Aba **Instalar**.
2. Escolha a pasta destino (raiz do projeto novo).
3. **Instalar contexto limpo (vh-2)**: copia `modelo-contexto/` para
   `<destino>/contexto/`. Recusado se já existir `contexto/pendencias.md`.
4. **Instalar guia de projeto vazio**: copia `Instalacaoambiente.md` para a
   raiz do destino. Recusado se já existir.

Depois, preencha os `[DEFINIR]` do `mapa.md` e ajuste `padroes-projeto.md`
conforme o projeto.

### Projetos salvos

Aba **Projetos**: lista os projetos guardados em `dados/projetos.json`,
abre um deles, remove da lista ou adiciona o projeto atual. Apagar o arquivo
só limpa a lista.

### Build portátil

- **Pasta** (`npm run dist`): `dist\win-unpacked`. Abre na hora; é o formato
  recomendado.
- **Arquivo único** (`npm run dist:portable`):
  `dist\GerenciadorDeContextoVH-portatil-<versão>.exe`. O NSIS extrai o app para o
  TEMP a cada abertura; por isso demora mais.
- Tamanhos observados na 0.12: pasta ~358 MB; `.exe` único ~105 MB; extração
  observada em ~30 s nesta máquina.

### Versão 0.1 (removida)

A versão 0.1 (painel web em PHP) foi removida na 1.1.0 por ordem do Dawison
em 2026-12-09; a v-h é só desktop.

## 6. Arquitetura do desktop

### Fluxo de dados

```text
tela/painel.js
  window.painel.lerCompleto(pasta)     window.painel.alterarStatus(pasta, id, status, revisao)
  window.painel.criarPendencia(...)    window.painel.adicionarLog(pasta, texto)
  window.painel.instalarContexto(pasta)  window.painel.projetos()
        │  contextBridge + IPC            │  contextBridge + IPC
        ▼                                 ▼
electron/main.js  (ipcMain.handle)  electron/main.js
        │                                 │
        ▼                                 ▼
nucleo/leitor.js                  nucleo/gravador.js (atômico)
  (lerContextoCompleto,             (alterarStatus, adicionarEntradaLog,
   lerPendencias, lerEstado,         criarPendencia, editarPendencia,
   lerDecisoes, lerArmadilhas,       adicionarAnotacao, capturarAnotacoes,
   lerLog, lerPadroes,               adicionarDecisao, adicionarArmadilha,
   lerTelas, lerMapa)               editarStatusTela)
        │                                 │
        ▼                                 ▼
{ ok, dados: { raiz, contexto,     { ok, dados: {...} }
  estado, pendencias, decisoes,
  armadilhas, log, padroes,
  telas, mapa, revisoes, lidoEm } }
```

A tela nunca recebe `fs`, `shell` ou `require`. O processo principal valida o
caminho, lê apenas os arquivos do contexto e devolve JSON (incluindo as
revisões dos arquivos, usadas para detectar alteração externa).

### Processo principal (`electron/main.js`)

- Cria a janela (1180×800, mínimo 720×520), com `show: false` até
  `ready-to-show`.
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Registra IPC: `painel:ler`, `painel:alterarStatus`, `painel:versao`,
  `painel:listar`, `painel:escolherPasta`, `painel:abrirPasta` (existentes) e
  `painel:lerCompleto`, `painel:projetos`, `painel:salvarProjeto`,
  `painel:removerProjeto`, `painel:instalarContexto`, `painel:instalarGuia`,
  `painel:adicionarLog`, `painel:criarPendencia`, `painel:editarPendencia`,
  `painel:adicionarAnotacao`, `painel:capturarAnotacoes`,
  `painel:adicionarDecisao`, `painel:adicionarArmadilha`,
  `painel:editarStatusTela`.
- Todos retornam `{ ok: true, dados }` ou `{ ok: false, erro }`. Textos de
  entrada limitados a 4096 caracteres.
- `painel:versao` devolve `app.getVersion()` para o rodapé.
- Abre o seletor nativo de pasta (`dialog.showOpenDialog`).
- Instância única: segunda execução foca a janela existente.
- Bloqueia navegação para fora; links `http(s)` abrem no navegador padrão.
- Em produção, grava em `dados/` ao lado do executável. No alvo `.exe` único,
  usa `PORTABLE_EXECUTABLE_DIR`; se a pasta não for gravável, cai no `userData`
  padrão do Electron.

### Preload (`electron/preload.js`)

Expõe somente `window.painel` com as funções dos canais IPC acima, mais
`plataforma`. Sem `fs`, `shell` ou `require` para a tela.

### Portabilidade

- Pasta portátil: copie `dist\win-unpacked` e rode o `.exe`.
- Dados: `dados/` ao lado do executável.
- Sem instalador, sem registro, sem serviço.

## 7. O que o painel lê e como interpreta

Lê **todo o contexto** (`pendencias.md`, `estado-atual.md`, `log.md`,
`decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md`, `telas/*.md`)
e escreve, por ação humana, em `pendencias.md`, `estado-atual.md`, `log.md`,
`decisoes.md`, `armadilhas.md`, `telas/*.md` e `arquivo/log-AAAA-MM.md`
(rotação do log). Não lê `arquivo/` (histórico morto).

### 7.1 Resolução da pasta

Aceita a pasta informada e testa, nesta ordem:

1. `<pasta>/contexto/pendencias.md`
2. `<pasta>/pendencias.md`

Vale a primeira que tiver `pendencias.md`. Se nenhuma tiver, a pasta é rejeitada
com mensagem clara. O caminho é resolvido com `realpath`; pastas inexistentes ou
arquivos são recusados.

### 7.2 `pendencias.md`

1. Percorre o arquivo e agrupa as **tabelas Markdown pelo título `##` mais
   próximo** (título normalizado: minúsculo, sem acento).
2. Cada linha vira um objeto com o **cabeçalho normalizado como chave**. `\|`
   dentro de célula é respeitado.
3. Seleciona as seções pelo **prefixo** do título normalizado:

| Prefixo | Resulta em | Status atribuído |
|---|---|---|
| `ativas` | `ativas` | o que está na coluna Status |
| `concluidas` | `concluidas` | fixo `concluido` |
| `descartadas` | `descartadas` | fixo `descartado` |

4. Os campos são buscados por **prefixo do nome da coluna** (normalizado):

| Campo | Prefixos de coluna aceitos |
|---|---|
| `id` | `id` |
| `pri` | `pri` |
| `status` | `status` |
| `origem` | `origem` |
| `titulo` | `titulo` |
| `dono` | `dono` (ex.: “Dono (ponteiro)”) |
| `motivo` | `motivo` |
| `evidencia` | `evidencia` (ex.: “Evidência/Commit”) |
| `atualizado` | `atualizado`, `validado`, `data` |

5. **Linhas sem ID no formato `P-###` são ignoradas** (a linha vazia do template
   não vira pendência fantasma).
6. Lê também `- Ativas: N` e `ultimo_id: P-###`.
7. Calcula `contagem` (`pendente`, `parcial`, `analise`) e
   `ativasCalculadas = soma`. **Ativas = pendente + parcial + analise**;
   concluídas e descartadas não entram.

### 7.3 `estado-atual.md`

- **Bloco yaml**: o primeiro bloco ```` ```yaml ```` do arquivo. Comentários
  (`# …`) são removidos; `null` e vazio viram `null`.
- **Anotações manuais**: começam no título `## Anotações…` e vão até a próxima
  linha de 3 ou mais traços (`---`) ou o próximo `##`. Linhas vazias e linhas
  que começam com `>` são ignoradas; marcadores `-`/`*` são removidos. Se a
  linha começar com `P-###`, o ID é separado do texto; senão `id = null`.

### 7.4 `decisoes.md`

Bullets `- D<N>: ...` viram `{ id: 'D<N>', texto, secao, altera }`; bullets
`- P-XXX (proposta...)` na seção de propostas vão com `proposta: true`.
`adicionarDecisao` anexa `- D<prox>: <texto>` na seção dada (próximo D = maior
D existente + 1); propostas vão para `## Propostas não aprovadas`.

### 7.5 `armadilhas.md`

Bullets não vazios viram `{ texto, secao }`. `adicionarArmadilha` anexa um
bullet na seção dada. Só alertas curtos e recorrentes (sintoma → causa →
ação); não é histórico de falhas.

### 7.6 `log.md`

Linhas `- **AAAA-MM-DD HH:MM** — ...` viram `{ data, texto, raw }`.
`adicionarEntradaLog` insere no topo (`- **<agora America/Fortaleza>** —
<texto>`); ao chegar a 15 entradas, move as 5 mais antigas para
`arquivo/log-AAAA-MM.md` (cria o arquivo com cabeçalho). Retorna
`{ total, rotacionado }`.

### 7.7 `padroes-projeto.md`

Texto integral + seções `##` (`{ titulo, linhas }`). Defaults fixos do
projeto, imutáveis pelo projeto: desvio ou exceção vai para `decisoes.md`
(`decisoes.md` vence `padroes-projeto.md`).

### 7.8 `telas/*.md`

Cada arquivo (exceto `_modelo-tela.md`) vira `{ nome, arquivo, yaml, corpo }`;
o yaml é o bloco `---` do topo (`tela`, `rota`, `status`, `doc_revisada_em`).
`editarStatusTela` troca só o campo `status:` no frontmatter.
`doc_revisada_em` é a data da doc da tela, distinta de `ultima_atualizacao`
(snapshot global); nunca atualizar sem revisar o conteúdo.

### 7.9 `mapa.md`

Texto integral + tabela `| Fato | Dono |` (`{ fato, dono }`). Índice do
projeto: onde está cada coisa e quem é o dono de cada informação. Um dono por
informação; fora do dono, só ponteiro de 1 linha.

### 7.10 Normalização

`normalizar()` faz `trim`, remove acentos do português (minúsculos e maiúsculos)
e aplica `toLowerCase`.

### 7.11 Leitor Node

`nucleo/leitor.js` foi portado linha a linha do leitor PHP da versão 0.1
(removida na 1.1.0):

- mesmo formato de resposta;
- mesmas seções, campos e prefixos;
- mesmo tratamento de `\|`, template vazio e linhas sem `P-###`;
- mesmo yaml, anotações e contagem;
- mesmo alerta de inconsistência.

Verificação feita na 0.12: o JSON do Node foi comparado com o do PHP nos
fixtures e no template vazio, com resultado **idêntico**.

### 7.12 Formato aceito pelo gravador

`nucleo/gravador.js` é o único que escreve em arquivos de contexto. O contrato:

1. **Status (Opção A)**: localiza a primeira tabela da seção cujo título
   começa com `Ativas`; exige as colunas `ID` e `Status`; altera **somente**
   o conteúdo da célula `Status` da linha cujo ID é `P-###`; recalcula
   `- Ativas: N` somando `pendente`, `parcial` e `analise`. Status aceitos:
   `pendente`, `parcial`, `analise`, `concluido`, `descartado`.
2. **Criar pendência**: próximo ID a partir de `ultimo_id` (+1), insere linha
   na tabela `## Ativas`, atualiza `ultimo_id` e `- Ativas: N`. Retorna o ID.
3. **Editar pendência**: edita só as células dadas na linha da seção Ativas;
   `concluido`/`descartado` só com `confirmacaoHumana: true` explícito.
4. **Anotações**: anexa `- <texto>` ao bloco `## Anotações manuais` de
   `estado-atual.md` (antes da linha de traços que fecha o bloco).
5. **Captura de anotações**: para cada anotação sem ID, prefixa `P-###` na
   linha e cria a pendência correspondente (Origem
   `estado-atual.md § Anotações manuais`); se a anotação sumiu, a pendência de
   origem `anotacao` vai para `analise` + entrada no log. Retorna
   `{ criadas: [ids], paraAnalise: [ids] }`.
6. Itens das seções Concluídas/Descartadas **não** são alteráveis: o status é
   fixado pela seção. Nada é apagado sem destino.
7. Preserva BOM e o tipo de quebra de linha (CRLF/CR/LF).
8. Gravação atômica: escreve um temporário na mesma pasta e renomeia por cima.
9. **Detecção de alteração externa**: compara o hash SHA-256 devolvido pela
   leitura (`revisaoEsperada`) antes e imediatamente antes de renomear. Se o
   arquivo mudou fora do app, recusa e pede recarga.
10. Se o status pedido é igual ao atual, não reescreve o arquivo.

### 7.13 Projetos salvos e instalação

- `nucleo/projetos.js`: `carregarProjetos` lê `dados/projetos.json` (ausente →
  lista vazia); `salvarProjetos` grava atomicamente; `adicionarProjeto`,
  `removerProjeto`, `tocarProjeto` (atualiza `ultimoAcesso` e `ultimo`).
- `nucleo/modelo.js`: `instalarContexto` copia `modelo-contexto/` para
  `<destino>/contexto/`; recusa se já existir `contexto/pendencias.md`.
  `instalarGuia` copia `guia-projeto-vazio/Instalacaoambiente.md` para
  `<destino>/Instalacaoambiente.md`; recusa se já existir.
  `modeloExiste()` diz se a pasta `modelo-contexto/` está presente.

## 8. Interface

### Abas

Pendências | Estado e Log | Decisões | Armadilhas | Telas | Padrões e Mapa |
Projetos | Instalar.

- **Pendências** (existente, manter): cards, filtros, contadores, alterar
  status, criar/editar pendência.
- **Estado e Log**: barra do estado (dia, status, jornada, checkpoint),
  anotações manuais, log com adição de entradas.
- **Decisões**: lista por seção, adicionar decisão (propostas vão para a seção
  final).
- **Armadilhas**: alertas por seção, adicionar armadilha.
- **Telas**: docs de `telas/*.md` com status do frontmatter; editar status.
- **Padrões e Mapa**: `padroes-projeto.md` por seção e tabela de donos do
  `mapa.md`.
- **Projetos**: lista de projetos salvos (de `dados/` via IPC), abrir, remover,
  adicionar o projeto atual.
- **Instalar**: escolher pasta destino, botão "Instalar contexto limpo (vh-2)"
  e "Instalar guia de projeto vazio", mostra resultado/erro.

Formulários simples embutidos na tela (sem libs). `window.prompt` **não**
pode ser usado: o Electron não o implementa (retorna `null` e o botão não faz
nada — corrigido na 1.1.1). `window.confirm` é aceitável e funciona.
Concluído/descartado sempre com `window.confirm`.

### O que a tela mostra (aba Pendências)

- **Barra do estado**: dia de trabalho, status do dia, jornada iniciada, último
  checkpoint (do yaml; `—` quando `null`).
- **Alerta de inconsistência**: aparece se “Ativas” declarado no resumo for
  diferente do calculado pela tabela.
- **Contadores**: Ativas, Pendente, Parcial, Em análise, Concluídas,
  Descartadas — contados por status, incluindo itens históricos.
- **Filtros**: Ativas (padrão), Pendente, Parcial, Em análise, Origem:
  anotação, Concluídas, Descartadas, Todas.
- **Anotações manuais**: lista do bloco de `estado-atual.md`; sem ID aparece
  marcado `[sem ID]`.
- **Cards**: ID, selo de status, `Pri N`, selo “anotação”, título, motivo e meta
  (origem, dono, evidência, data).
- **Alterar status** (só na seção Ativas): abre as cinco opções; a atual fica
  marcada; concluído/descartado pedem confirmação; o resultado recarrega a
  pasta e mostra aviso em caso de resumo ausente ou erro.
- **Rodapé fixo**: canto inferior direito, com `Gerenciador de Contexto v-h · vX.Y.Z`
  vindo de `app.getVersion()`.

### Ordenação dos cards

1. Origem `anotacao` primeiro (prioridade de análise);
2. depois `Pri` maior;
3. depois ID em ordem natural.

### Comportamentos

- Última pasta em `localStorage` (chave `gerenciador-contexto.pasta`, migrando
  de `painel-contexto.pasta`) e recarregada ao abrir.
- **Atualizar sozinho** usa `setInterval` de 10 s chamando `carregar()`.
- **Procurar…** usa o seletor nativo; ao escolher, carrega.
- **Abrir pasta** abre a pasta do contexto no Explorer.
- Tema claro/escuro automático por `prefers-color-scheme`, com variáveis CSS.

## 9. Build e distribuição

### Scripts

| Comando | O que faz |
|---|---|
| `npm start` | Abre o app em desenvolvimento |
| `npm test` | Roda os testes do leitor, do gravador e do nucleo-vh (sem Electron) |
| `npm run smoke` | Abre o app, testa o IPC, altera status em cópia temporária e fecha |
| `npm run dist` | Gera `dist\win-unpacked` (pasta portátil) |
| `npm run dist:portable` | Gera o `.exe` único |

### Gerar o executável em um clique (Windows)

No Windows, duplo clique em **`build.bat`** (na raiz do repo). Ele faz, em
etapas numeradas `[1/4]`–`[4/4]`:

1. instala as dependências (`npm install`);
2. roda os testes (`npm test`) — se algum falhar, o `.exe` **não** é gerado;
3. gera o executável portátil (`npm run dist:portable`);
4. mostra o `.exe` gerado em `dist\GerenciadorDeContextoVH-portatil-<versão>.exe`.

Antes de tudo, verifica se Node.js (20+) e npm estão instalados e avisa em
português se faltarem. Se qualquer etapa falhar, o script para com mensagem
de erro e pausa para leitura — não continua para a próxima etapa. Não há
porcentagem inventada: o progresso real aparece nos logs do npm e do
electron-builder, que o script deixa visíveis na tela. O `build.bat` não foi
rodado em Linux (alvo Windows); foi revisado linha a linha e usa só os
comandos já documentados neste repositório.

### Configuração (`package.json`)

- `main`: `electron/main.js`.
- `build.appId`: `br.com.gerenciadordecontexto.vh`.
- `build.productName`: `Gerenciador de Contexto v-h`.
- `build.files`: `electron/`, `nucleo/`, `tela/`, `modelo-contexto/`,
  `guia-projeto-vazio/Instalacaoambiente.md`, `favicon.ico`, `package.json`.
  O instalador precisa de `modelo-contexto/` e de `Instalacaoambiente.md` no
  pacote.
- `build.win.target`: `dir` x64.
- `build.portable.artifactName`:
  `GerenciadorDeContextoVH-portatil-${version}.exe`.
- `asar: true`.

### Observações

- Não há instalador. A pasta é o artefato recomendado.
- Sem assinatura de código: o Windows pode mostrar aviso do SmartScreen.
- `electron` e `electron-builder` são devDependencies; o app empacotado não
  depende de Node instalado.
- `npm audit --omit=dev` = 0 vulnerabilidades em runtime. O audit completo pode
  acusar avisos na cadeia de build; revisar antes de publicar.

## 10. Testes e verificação

### Automatizados

- `npm test`: testes do leitor (11) + do gravador (8) + `nucleo-vh` (40) = 59 testes
  (funções novas da v-h, com fixture em `testes/fixtures/projeto-vh/`,
  montada pelo próprio teste a partir do contexto vh-2 — sem copiar arquivos
  de projeto real para o repo).
- `npm run smoke`: abre o Electron com depuração remota, espera a ponte
  `window.painel`, chama `ler` no fixture, confere título, versão, rodapé,
  contexto, ativas, dia e primeiro ID; copia o fixture para uma pasta
  temporária, altera `P-001` para `concluido`, relê e confere 2 ativas; fecha
  sozinho.
- Smoke do empacotado:
  `node testes/smoke-electron.js "dist\win-unpacked\Gerenciador de Contexto v-h.exe"`.
- Smoke do `.exe` único:
  `node testes/smoke-electron.js "dist\GerenciadorDeContextoVH-portatil-1.2.0.exe"`.

### Manuais/contratuais

- pasta sem contexto ⇒ mensagem clara;
- template vazio ⇒ 0 pendências sem erro;
- título com `<script>` ⇒ exibido como texto;
- `Ativas` declarado diferente do calculado ⇒ alerta;
- instalar contexto em pasta com `contexto/pendencias.md` ⇒ recusa sem
  sobrescrever;
- abrir o app real com a pasta de um projeto e conferir as 8 abas.

## 11. Limites conhecidos

- Coluna renomeada ⇒ campo aparece vazio no card (sem erro).
- `status` ou `ID` fora do padrão ⇒ fora da contagem ou ignorado.
- O painel não calcula nada a partir do git.
- A escrita não move linhas entre Ativas/Concluídas/Descartadas (Opção A).
- Auto-refresh por polling de 10 s (será trocado por `fs.watch`).
- Build x64; não há arm64 configurado.
- Sem assinatura de código/auto-update.
- O `.exe` único extrai para o TEMP a cada abertura e demora mais.
- `dados/` precisa ser gravável ao lado do executável; senão usa `userData`.
- O painel lista qualquer pasta escolhida; não distribuir com dados reais.
- Limitações da validação vh-2 (ver §1): proxy Muse em vez de big-pickle,
  tokens estimados, git não testado no ambiente de teste.

## 12. Versão 0.1 (removida)

A versão 0.1 (painel web em PHP) foi removida na 1.1.0 por ordem do Dawison
em 2026-12-09; a v-h é só desktop. Ver o Histórico de versões.

## 13. Evolução planejada

### Fase 2 — experiência de app (próximo passo)

- trocar o polling de 10 s por `fs.watch` com debounce;
- lembrar tamanho/posição da janela;
- gerar `.zip` da pasta portátil e atalho com ícone;
- opcional: bandeja do sistema e iniciar com o Windows;
- melhorar mensagens de erro e estado vazio.

### Fase 3 — publicação

- remover qualquer caminho pessoal dos exemplos;
- documentar requisitos e release no GitHub;
- versão web 0.1: removida na 1.1.0 por ordem do Dawison;
- revisar dependências de build antes de publicar.
- Licença: **resolvido na 1.0.0 — MIT** (`LICENSE`, © 2026 Dawison Alves).

### Fase 4 — gerenciador/editor (concluído na 1.0)

Concluído na 1.0.0:

- escrita isolada em `nucleo/gravador.js` (nunca no leitor);
- gravação atômica (temporário + renomear);
- hash para detectar alteração externa;
- confirmação explícita para concluído/descartado e recálculo de “Ativas”;
- edição de outros campos (título, prioridade, motivo) via `editarPendencia`;
- registrar alterações no `log.md`;
- instalação de contexto limpo e projetos salvos.

Pendente:

- mover itens entre seções (ou decidir manter a Opção A);
- backup do `AGENTS.md` ao instalar contexto.

### Fase 5 — instalador de contexto (concluído na 1.0)

Concluído na 1.0.0:

- copiar o conteúdo do modelo (`modelo-contexto/`) para a raiz de um projeto novo;
- painel de opções por pasta (sem contexto / com contexto);
- validação de destino, não sobrescrever sem decisão;
- origem fixa no pacote, nunca caminho vindo da tela.

## 14. Protocolo de documentação e sessão

Ao concluir uma etapa:

1. atualizar **Histórico de versões**;
2. atualizar **Estado atual e próximo passo**;
3. atualizar a seção técnica afetada;
4. subir um minor em `package.json`;
5. rodar os testes mínimos;
6. aguardar `PODE COMMITAR` para commit + push + tag.

Ao iniciar uma sessão: ler `AGENTS.md`, depois este documento nas seções
“Estado atual e próximo passo”, “Histórico de versões” e “Pontos em aberto”.
Verificar `git status`/`git log` e o código relevante.

## 15. Pontos em aberto

- **Licença**: resolvido — MIT (1.0.0).
- **Nome final** do produto: adotado **Gerenciador de Contexto v-h** e
  `br.com.gerenciadordecontexto.vh` na 1.0.0; confirmar antes de publicar.
- **Plataformas**: só x64 ou também arm64?
- **`.exe` único**: continuar gerando ou apenas a pasta portátil?
- **Auto-update e assinatura de código**: quando e se serão adicionados.
- **Gerenciador/editor**: manter a Opção A (só status) ou permitir mover itens
  entre seções? Como registrar no `log.md`? (Parcialmente resolvido: edição de
  campos e log existem na 1.0.0; mover entre seções continua pendente.)
- **Instalação de contexto**: política de backup do `AGENTS.md` ao instalar.
- **Idioma**: documentação e interface só em pt-BR ou também em inglês?
