# Gerenciador de Contexto v-h — documentação

> **Versão atual: 1.8.3** (desktop/Electron, v-h).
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
> `RELATORIO-V2.md`). A versão atual do contexto é a **v-o** (obediente),
> no template completo `template/`. O contrato de interfaces da v-h
> está em `CONTRATO-VH.md`.

## Os três sistemas do repositório

Este repositório reúne três sistemas independentes:

| Sistema | Papel | Onde fica |
|---|---|---|
| **Contexto** | Modelo de contexto instalado nos projetos gerenciados | `template/` (template completo v-o) |
| **Instalador de ambiente** | Guia de instalação do ambiente dos projetos | `guia-projeto-vazio/Instalacaoambiente.md` |
| **Gerenciador de Contexto v-h** | Este app desktop (Electron) | raiz (`electron/`, `nucleo/`, `tela/`, `template/`) |

- **Este documento e o `AGENTS.md` da raiz são do Gerenciador de Contexto v-h.**
- Os `AGENTS-manual.md`/`AGENTS-automatico.md` dentro de `template/`
  são o modelo vigente — é o modelo a instalar em outros projetos, não regra
  deste repositório.
- **`guia-projeto-vazio/` só é alterado em tarefa expressa** do projeto
  Instalador de ambiente. A regra de precedência está no `AGENTS.md` da raiz.
- **`template/` é o template completo de onde o Gerenciador puxa
  tudo.** Ele é o formato v-o em branco, com todos os arquivos e variações
  (dois AGENTS e contexto inteiro com fila e
  `biblioteca-padroes/` dentro de `contexto/`, no lugar do
  `padroes-projeto.md`); a única diferença para o aplicado é
  que o template tem os dois AGENTS e a biblioteca. Nenhuma função do
  contexto original pode ser perdida nele (ver “Origem vh-2 e regressão
  funcional”).

## Estado atual e próximo passo

| Campo | Valor |
|---|---|
| Versão | **1.10.0** |
| Natureza | Desktop (Electron), sem instalador (atalho direto no Electron), leitura + **gerenciamento completo do contexto** + **área do git com versionamento SemVer** |
| Última etapa concluída | 1.10.0 — trava manual do contexto (botão por projeto; travado, `contexto/` recursivo + `AGENTS.md` somente leitura com negação de escrita, segurador contra apagar/renomear enquanto o app está aberto, estado e snapshot SHA-256 em `dados/travas.json`, reverificação ao abrir; arquivo sem dono do usuário degrada para somente leitura + segurador + vigia, com aviso de trava degradada), notificações de alteração externa no contexto (Windows + marcação na barra de tarefas; ação na tela continua toast; mudança com trava ligada também notifica, inclusive ao reabrir), contexto v-o com template completo em `template/` (dois AGENTS por modo, biblioteca de padrões dentro de `template/contexto/biblioteca-padroes/`) |
| Testes | `npm test` (leitor + gravador + nucleo-vh + padroes + atualizacao + modelo + painel + secoes + preferencias + git + configuracao-agente + eol-rastro + trava-contexto; 219 testes), `npm run smoke`, smoke do app empacotado |
| Próximo passo | **1.10.0 publicada em 2026-12-18** (tag `v1.10.0`, Release com instalador). Dawison confirmou a trava no projeto de teste; travar o Imob de verdade (esperado aviso de trava degradada nos arquivos com dono Administradores) e conferir notificação do Windows/marcação na barra na tela dele. Fase 2: polling de 10 s da tela continua opcional |
| Bloqueios | Nenhum |
| Commit | **1.10.0 publicada** (main + tag `v1.10.0` + Release, 2026-12-18, com aprovação do Dawison). Endereço de trabalho: modificações direto na máquina dele, commit/push só depois de aprovado. Uso diário pelo atalho direto no Electron; o instalador continua saindo na Release de cada versão |

O que já funciona:

- janela desktop com seletor nativo de pasta;
- leitura do **contexto completo** (`pendencias.md`, `estado-atual.md`,
  `log.md`, `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md`,
  `telas/`) com o mesmo contrato da 0.1 para pendências e estado;
- cards, filtros, contadores, anotações, alerta de inconsistência e
  **temas customizáveis de 2 cores** (primária + fundo, o resto derivado;
  padrão Neutro, claro, sem roxo) com **variação clara e escura por tema**;
  o tema escolhido é salvo em `dados/preferencias.json` (sobrevive a
  reinícios e atualizações) e no `localStorage` como fallback;
- **sidebar de navegação** à esquerda e **barra de ações fixa no topo** —
  toda interação abre em **modal** (criar/editar/excluir, aplicar padrão,
  instalar, salvar projeto) e todo resultado avisa por **toast**; nenhum
  botão de interação fica no fim da página;
- **alteração manual de status** de uma pendência, com gravação
  atômica e detecção de alteração externa; concluir/descartar move a linha
  para Concluídas/Descartadas e reabrir move de volta para Ativas (mesmo ID);
- **criar e editar pendências**, capturar anotações manuais como pendências;
- **adicionar entradas ao log** (com rotação automática), **decisões
  (adicionar, editar e excluir por item, como os padrões)**, **armadilhas**
  e **anotações**; editar o status de telas; renomear a seção de
  `decisoes.md` / `armadilhas.md` ou de um padrão (só o título);
- **instalar contexto limpo (v-o)** e **guia de projeto vazio** em projetos
  novos, sem sobrescrever contexto existente — a instalação puxa tudo do
  template completo com filtro (AGENTS do modo, contexto, padrão escolhido
  da biblioteca do template com a tag no `padroes-projeto.md`);
- **projetos salvos** em `dados/projetos.json` (formato versionado,
  `versao: 1`): a pasta carregada já é salva sozinha e aparece no seletor
  de projetos no topo da sidebar;
- **biblioteca de padrões** em `template/contexto/biblioteca-padroes/` (um
  `.md` por padrão, dentro do template), com identificação do padrão em uso
  pela tag `<!-- padrão: ... -->` e aplicação a um projeto com confirmação,
  registro no log e aviso de referências a `padroes-projeto.md §N`; o padrão
  base **"Laravel sem Vite - Tailwind"** já vem na biblioteca do template,
  sem semeadura, então a biblioteca nunca começa vazia;
- rodapé fixo com a versão em uso;
- pasta `dados/` ao lado do executável ou em `%APPDATA%` (instalado);
- build em pasta (`npm run dist`, desenvolvimento/smoke) e instalador
  (`npm run dist:instalador`);
- **instalador Windows (NSIS)** com atalho no menu Iniciar e desinstalador;
- **aba Sobre** com versão, log de alterações e **atualização automática pelo
  GitHub** (verificar, baixar com progresso, instalar e reiniciar).
- gerar o instalador em um clique no Windows (`build.bat`: `npm install` +
  testes + `npm run dist:instalador`);
- **área do git** (aba Git, tela meio a meio): fila de tarefas
  `contexto/fila-git.md` preparadas pelo agente no checkpoint, selo na aba e
  na barra de tarefas do Windows, terminal embutido com cores ANSI e
  histórico, árvore de comandos com variações, comandos salvos, tarefa
  clicável que pré-configura a janela (publicar em um clique; versão abre
  modal) e painel de versionamento SemVer com histórico de tags/commits e
  diff;
- **configuração do projeto e do agente**: tipo por arquivo de
  pré-configuração (`preconfiguracoes/`), estágio do produto e **modo do
  agente** (só Automático — padrão — e Manual) como primeira opção da
  configuração do agente, salvo em `dados/configuracao-projetos.json`.
  Tela do agente com três seções (Modo do agente, Perfil, Comandos;
  Permissões só muda pelo modo e Funcionamento não aparece). A
  configuração adapta o contexto inteiro a ela
  (`nucleo/coerencia-contexto.js`): Permissões e checkpoint do AGENTS
  conforme o modo, sem seção separada; Automático sem `fila-git.md` e
  sem linha no mapa; Manual cria fila (cabeçalho só com os tipos que o
  projeto permite) e linha no mapa; voltar apaga, bloqueado com tarefa
  esperando; tudo pelo modal de aviso com a lista completa do que será
  criado, apagado e editado.
- **trava manual do contexto + vigia de alterações** (2026-12-18,
  aguardando aprovação): botão na barra lateral, junto dos projetos.
  Travado, `contexto/` inteiro e o `AGENTS.md` ficam somente leitura
  para todo mundo — Dawison manualmente, agente e o próprio
  Gerenciador (que recusa gravar com erro claro). Destrava para o
  checkpoint e trava de volta. Alteração externa (a IA no checkpoint)
  vira notificação do Windows + marcação na barra de tarefas; o que
  o Dawison faz na tela continua toast. Mudança com a trava ligada
  também notifica, inclusive comparando ao reabrir o app. Ver
  “Trava do contexto e vigia de alterações” na §6.

O que **não** existe ainda:

- mover linhas entre Ativas/Concluídas/Descartadas (a Opção A não move);
- `fs.watch` (hoje o auto-refresh é polling de 10 s);
- assinatura de código (o SmartScreen avisa na primeira instalação).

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

O formato de contexto da v-h nasceu **vh-2**, 2ª rodada do teste do sistema de
contexto (`RELATORIO-V2.md`). A regressão funcional item por item (§7 do
relatório, por `grep` no `AGENTS.md` de cada versão + árvore de arquivos)
concluiu: **nenhuma função foi perdida em vh-1 nem em vh-2** — autorização,
protocolos de sessão, abrir/fechar dia, checkpoint, rotação do log, captura de
anotações, ID/prioridade/status de pendências, `concluido`/`descartado` só do
usuário, decisões, armadilhas, padrões, checagem de sincronia, um dono por
informação, `AGENTS.md` intocável, auto-preenchimento, aviso antes de executar
e git. O template `template/` nasceu como o vh-2 em branco e hoje é o
template completo **v-o** (obediente): dois AGENTS por modo, contexto inteiro
e a biblioteca de padrões dentro dele.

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
   `nucleo/padroes.js` só escreve na biblioteca
   (`template/contexto/biblioteca-padroes/*.md`); a
   aplicação de um padrão ao `padroes-projeto.md` de um projeto passa por
   `nucleo/gravador.js`.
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
   documento e sobe a versão em `package.json` conforme a regra de
   versionamento (§4: MAJOR = funcionalidade nova, MINOR = funcionalidade
   existente retrabalhada/melhorada/expandida, PATCH = correção de bug).
10. **Commit só com `PODE COMMITAR`**, seguido de `git push` e tag da versão.

## 3. Estrutura do repositório

```text
raiz/                        versão 1.8.3 (desktop, v-h)
├── AGENTS.md                instruções do agente
├── CONTRATO-VH.md           contrato de interfaces da v-h (não apagar)
├── documentacao.md          este documento
├── README.md                entrada curta
├── CHANGELOG.md             log de alterações (empacotado e exibido na aba Sobre)
├── LICENSE                  licença MIT
├── package.json             versão 1.8.3, scripts e build
├── build.bat                gerar o instalador em um clique (Windows)
├── .github/workflows/
│   └── release.yml          GitHub Actions: gera o instalador na tag e anexa na Release
├── electron/
│   ├── main.js              janela, IPC, diálogos, instância única, dados/
│   ├── atualizador.js       atualização automática (electron-updater, GitHub)
│   └── preload.js           contextBridge (ler, alterarStatus, lerCompleto, projetos, instalar, padroes, sobre, ...)
├── nucleo/
│   ├── leitor.js            leitor puro: pendencias, estado + decisoes, armadilhas, log, padroes, telas, mapa, tag do padrão em uso
│   ├── gravador.js          única escrita em contexto: status, log, pendencias, anotacoes, decisoes, armadilhas, telas, gravar arquivo de contexto
│   ├── projetos.js          projetos salvos em dados/projetos.json
│   ├── padroes.js           biblioteca de padrões em template/contexto/biblioteca-padroes/
│   ├── atualizacao.js       comparar versões e ler o CHANGELOG (puro, sem Electron/rede)
│   ├── preconfiguracoes.js  tipos de projeto (arquivos em preconfiguracoes/)
│   ├── configuracao-projeto.js  configuração por projeto (modo do agente) + Permissões/checkpoint do AGENTS.md
│   ├── coerencia-contexto.js  configuração × contexto inteiro (cria/apaga/edita AGENTS, mapa e fila)
│   ├── fila-git.js          fila de tarefas do git (contexto/fila-git.md)
│   ├── versionamento.js     SemVer, onde a versão mora, CHANGELOG, consistência
│   ├── git.js               estado do repo, execução, árvore de comandos, tarefas
│   └── modelo.js            instalar contexto limpo (v-o) e guia de projeto vazio
├── preconfiguracoes/        um arquivo JSON por tipo de projeto (laravel, electron, unity, android-studio, generico)
├── assets/                  selos numerados da barra de tarefas (selo-1.png ... selo-9mais.png)
├── tela/
│   ├── index.html           estrutura + CSP
│   ├── painel.js            IPC, 11 abas (incl. Git), cards, filtros, status, auto-refresh, terminal
│   └── painel.css           aparência e tema
├── testes/
│   ├── leitor.test.js       testes do leitor (node:test)
│   ├── gravador.test.js     testes do gravador (node:test)
│   ├── nucleo-vh.test.js    testes das funções novas da v-h (node:test)
│   ├── padroes.test.js      testes da biblioteca de padrões (node:test)
│   ├── atualizacao.test.js  testes de comparação de versão e CHANGELOG (node:test)
│   ├── modelo.test.js       testes da instalação de contexto limpo e do padrão base (node:test)
│   ├── painel.test.js       testes da ordem e dos rótulos das abas (node:test, via vm)
│   ├── secoes.test.js       testes de agrupamento de entradas multi-linha, edição de seção e edição do dia (node:test)
│   ├── preferencias.test.js testes das preferências/tema salvo (node:test)
│   ├── git.test.js          testes da fila, pré-configurações, configuração, SemVer e comandos (node:test)
│   ├── smoke-electron.js    abre o app via CDP, testa e fecha
│   └── fixtures/projeto/    projeto de exemplo com contexto
├── template/         template completo v-o (instalado em projetos novos)
│   ├── AGENTS-manual.md     regras do contexto, modo manual (marcador v-o-manual)
│   ├── AGENTS-automatico.md regras do contexto, modo automático (marcador v-o-automatico)
│   └── contexto/
│       ├── mapa.md          índice do projeto, dono de cada informação
│       ├── estado-atual.md  snapshot curto, yaml null, anotações vazias
│       ├── fila-git.md      fila do git (só modo manual; cabeçalho gerado por nucleo/fila-git.js)
│       ├── biblioteca-padroes/  biblioteca de padrões (a verdade; padrão base Laravel sem Vite - Tailwind)
│       ├── pendencias.md    ultimo_id P-000, Ativas 0, tabelas vazias
│       ├── log.md           sem entradas
│       ├── decisoes.md      seções vazias
│       ├── armadilhas.md    seções com exemplo genérico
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
| Preferências (tema) | `nucleo/preferencias.js` |
| Biblioteca de padrões (`template/contexto/biblioteca-padroes/`) | `nucleo/padroes.js` |
| Atualização automática (comparar versão, ler CHANGELOG) | `nucleo/atualizacao.js` |
| Atualização automática (electron-updater, GitHub) | `electron/atualizador.js` |
| Log de alterações exibido na aba Sobre | `CHANGELOG.md` |
| Instalar template e guia | `nucleo/modelo.js` |
| Tipos de projeto (pré-configurações) | `preconfiguracoes/*.json` + `nucleo/preconfiguracoes.js` |
| Configuração do projeto, modo do agente e Permissões/checkpoint do AGENTS.md | `nucleo/configuracao-projeto.js` |
| Coerência da configuração com o contexto inteiro | `nucleo/coerencia-contexto.js` |
| Fila de tarefas do git | `nucleo/fila-git.js` |
| Versionamento SemVer e CHANGELOG | `nucleo/versionamento.js` |
| Estado/execução do git, árvore de comandos | `nucleo/git.js` |
| Padrão base da biblioteca | `template/contexto/biblioteca-padroes/Laravel sem Vite - Tailwind.md` |
| Template completo v-o | `template/` |
| Estrutura da tela | `tela/index.html` |
| Buscar via IPC, desenhar abas, cards, filtros, status, auto-refresh | `tela/painel.js` |
| Aparência | `tela/painel.css` |
| Testes do leitor, do gravador, das funções novas, da biblioteca de padrões, da atualização, da instalação, das abas e das seções | `testes/leitor.test.js`, `testes/gravador.test.js`, `testes/nucleo-vh.test.js`, `testes/padroes.test.js`, `testes/atualizacao.test.js`, `testes/modelo.test.js`, `testes/painel.test.js`, `testes/secoes.test.js` |
| Teste de fumaça do Electron | `testes/smoke-electron.js` |

## 4. Versões

### Regra de numeração

- Versão 0.1: painel web em PHP (legado).
- Versão 0.12: desktop Electron — Fase 1 + reestruturação.
- Versão 0.13: alteração manual de status + renomeação visível + rodapé.
- **Versão 1.0.0 (v-h): contexto completo + instalação + projetos salvos.**
  Deriva da 0.13.0 e do formato vh-2.
- **Regra de versionamento — SemVer de mercado (adotada pelo Dawison em
  2026-12-11, substitui a regra própria de 2026-12-09):**
  - **MAJOR** (`1.0.0` → `2.0.0`): mudança que quebra compatibilidade.
  - **MINOR** (`1.0.0` → `1.1.0`): funcionalidade nova, sem quebrar.
  - **PATCH** (`1.1.0` → `1.1.1`): correção de bugs e reformulação sem quebra.
  - O critério é compatibilidade, não o tipo de trabalho: reformulação que
    quebra é MAJOR (em `0.x`, antes do lançamento, quebra sobe o MINOR).
  - Estágios do produto: pré-alfa (interno, não público, sem tag/versão),
    alfa, beta, estável (`1.0.0`); sufixo `-alpha.N`/`-beta.N` quando público.
  - Versões já publicadas não são renumeradas (número publicado nunca volta
    atrás — a atualização automática compara os números).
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
| 1.3.0 | 2026-12-09 | **Biblioteca de padrões de projeto:** novo `nucleo/padroes.js` — a biblioteca vive em `dados/padroes/`, um `.md` por padrão, no mesmo formato do `padroes-projeto.md` (nome do padrão = nome do arquivo sem `.md`); listar, ler, criar, excluir, renomear (arquivo + tag), copiar (`<nome>-copia.md`) e criar/editar/excluir item por seção (cria a seção se preciso); nomes validados (sem `/`, `\`, `..`). **Tag de identificação:** primeira linha `<!-- padrão: <nome> -->`, só um comentário — não vira seção nem quebra o leitor; `lerContextoCompleto` devolve `padraoEmUso` (ou `null`, nunca inventa nome) e a revisão de `padroes-projeto.md`; o painel mostra "Padrão em uso" na aba Padrões, na aba Padrões e Mapa e na barra do estado. **Aplicar padrão:** copia o arquivo da biblioteca para `<projeto>/contexto/padroes-projeto.md` com a tag na primeira linha, só com `window.confirm` (a tela checa antes as referências a `padroes-projeto.md §N` no `decisoes.md` e avisa na confirmação e no resultado); gravação atômica com detecção de alteração externa (`gravador.gravarArquivoContexto`) e entrada no `log.md` do projeto ("Padrão <nome> aplicado pelo Gerenciador"); pode escolher o projeto aberto ou um projeto salvo. **Interface:** nova aba "Padrões" (9ª aba), com formulários embutidos (sem `window.prompt`). O formato vh-2 não muda: não há vh-3 e nada em `modelo-contexto/` foi tocado. | `npm test` (79 testes: 59 existentes + 20 `padroes`); `node --check` em todos os arquivos; teste funcional no Chromium com `window.painel` simulado (26 verificações: 9 abas, criar/ver/editar/renomear/copiar/excluir padrão, itens por seção, aplicar com `window.confirm` e aviso de §3, "Padrão em uso", `window.prompt` nunca chamado) |
| 1.4.0 | 2026-12-09 | **Instalador Windows (NSIS) + aba Sobre com atualização automática pelo GitHub:** `electron-updater` (dependência de runtime) com provider GitHub (`Dawison-Alves/gerenciador-de-contexto-v-h`); `build.win.target` passa a ter `dir` + `nsis`; `build.nsis` com `oneClick: false` (escolher pasta, atalho no menu Iniciar, desinstalador, instalação por usuário sem admin), `artifactName` `GerenciadorDeContextoVH-setup-${version}.exe`; novo script `npm run dist:instalador`. **Atualização:** novo `electron/atualizador.js` (só funciona no app empacotado; em dev devolve erro claro) — `autoDownload: false`, download manual com progresso, `autoInstallOnAppQuit: true`, eventos repassados à tela por `atualizacao:estado`; novo `nucleo/atualizacao.js` (puro: `compararVersoes`, `ehAtualizacaoDisponivel`, `lerChangelog`); novos IPC `painel:sobre`, `painel:verificarAtualizacao`, `painel:instalarAtualizacao`. **Aba Sobre (10ª aba):** versão (`app.getVersion()`), log de alterações (`CHANGELOG.md` novo, empacotado em `build.files` e exibido como texto) e botões "Verificar atualizações" / "Instalar atualização e reiniciar" (só habilitado com download pronto); sem internet ou sem release, mensagem clara em pt-BR. **Publicação por Release:** subir o código no `main` e criar a tag `vX.Y.Z` — o GitHub Actions (`.github/workflows/release.yml`, runner `windows-latest`) roda `npm ci`, `npm test` e `npm run dist:instalador` (`--publish never`, para o electron-builder não criar a Release como rascunho) e anexa o instalador + `latest.yml` (+ `.blockmap`) na Release da tag, sem upload manual (repositório público: Actions gratuito). Sem assinatura de código: o SmartScreen avisa na primeira instalação. **Versão portátil removida nesta etapa, por ordem do Dawison:** sem script `dist:portable`, sem `build.portable`, sem `.exe` único; o `build.bat` passa a gerar o instalador (`npm run dist:instalador`) e o alvo `dir` (`npm run dist`) continua só para desenvolvimento e smoke tests. Nada em `modelo-contexto/` foi tocado e a biblioteca de padrões da 1.3.0 não muda. | `npm test` (88 testes: 79 existentes + 9 `atualizacao`); `node --check` em todos os arquivos; o primeiro build do instalador e o primeiro teste de atualização só podem ser feitos no PC Windows do Dawison (alvo win, sem Electron com display aqui) |
| 1.8.3 | 2026-12-11 | **Fim da contradição no AGENTS + tela do agente enxuta (PATCH, correção e reformulação sem quebra):** teste real com DeepSeek na 1.8.2 fechou o ciclo (agente gerou tarefa de commit, Gerenciador executou), mas Autorização e checklist de checkpoint diziam "agente commita/push direto" contra a seção gerenciada da fila. Sem seção separada: a configuração reescreve os dois lugares que já falam de git — **Permissões** (antiga Autorização; quem executa conforme o modo + tipo/estágio/versionamento; só muda pelos modos, nunca à mão) e **checklist de checkpoint** (cada alteração é um commit, push no fim; Automático o agente faz, Manual vira tarefa e o push fecha a última como `commit+push`); seção gerenciada antiga removida na aplicação; resto byte a byte, Funcionamento incluído. Modo do agente só **Automático/Manual** (Personalizado e campos individuais removidos, ficam para depois; migração: qualquer operação manual salva vira Manual, nenhuma vira Automático). **Comandos e Protocolos uma coisa só** (nome único Comandos, um espaço no Gerenciador, template sem título Protocolos). Tela do agente só com **Modo do agente, Perfil e Comandos** — Permissões e Funcionamento fora da tela. Cabeçalho da fila só com os tipos que o projeto permite (sem `release` sem release com anexo; sem `tag`/`release` em pré-alfa; estágio/tipo mudou, coerência atualiza o cabeçalho preservando tarefas). `CHANGELOG.md` entra no mapa do template (raiz, nasce na primeira versão). Fora da versão: Genérico × padrão Laravel, aguardando teste em instalação limpa. | `npm test` (183 testes) no repo, cópia limpa e cópia CRLF; smoke Electron; UI real via CDP |
| 1.9.0 | 2026-12-15 | **Contexto coerente + instalação limpa completa + memória de janela (MINOR, função nova):** revisão do Byte nas três variantes do AGENTS aplicada — no Manual, início de sessão lê a fila e avisa git pendente, git somente de leitura (`status`/`diff`/`log`) permitido e dito, parte de versão convertida (tarefa de versão definida: número + CHANGELOG + tag; push como fechamento da última tarefa; "não preparar tarefa" sem repositório); nas três variantes, escritas finais do encerrar o dia entram no commit/tarefa de fechamento; marcador de versão diz o modo (`vh-2-automático`/`vh-2-manual`, template nasce `vh-2`). **Instalação limpa completa:** instalar o contexto reaplica a configuração salva do projeto logo em seguida — AGENTS nasce no modo escolhido, com fila e mapa coerentes. **Janela lembra** posição, formato, monitor e maximizada (`janela.json` nos dados; monitor que não existe mais cai no padrão). Botão **"Todas"** das pendências removido. Botão de aplicar formulário no **início do formulário** (configuração do projeto e do agente). Direção de distribuição (Dawison, 2026-12-15): sem versão instalável — uso pelo atalho direto no Electron, sistema pessoal antes de tudo, instruções para outros usuários aos poucos. Endereço de trabalho novo: modificações aplicadas direto na máquina do Dawison, push só depois da aprovação dele. | `npm test` (183 testes); `node --check` nos arquivos alterados |
| 1.10.0 | 2026-12-18 | **Trava manual do contexto + notificações de alteração externa + contexto v-o/template completo (MINOR, função nova):** botão "Travar contexto" por projeto — travado, `contexto/` recursivo e `AGENTS.md` ficam somente leitura com negação de escrita para o usuário, pasta fechada para editar/apagar/renomear, o próprio Gerenciador recusa gravar; segurador mantém os arquivos abertos para leitura enquanto o app está aberto (apagar/renomear barrado mesmo para administrador); estado e snapshot SHA-256 em `dados/travas.json`, reverifica e reaplica ao abrir. Alteração externa no contexto vira notificação do Windows + marcação na barra de tarefas nomeando projeto/arquivos (gravações do próprio app suprimidas; ação na tela continua toast); mudança com a trava ligada também notifica, inclusive detectada ao reabrir. Correções do teste real do Dawison: destravar não declara mais sucesso com lista parcial (remove a negação antes de listar, listagem parcial vira erro explícito, lista de arquivos guardada no registro, verificação final de somente leitura) e arquivo de contexto com dono Administradores não aborta mais o travar (degrada para somente leitura + segurador + vigia, sem a camada de negação, com aviso de trava degradada na tela). Contexto **v-o** (obediente): `modelo-contexto/` e `biblioteca-padroes/` viraram o template completo `template/` (AGENTS-manual e AGENTS-automatico, contexto inteiro, biblioteca dentro de `template/contexto/biblioteca-padroes/`); o contexto aplicado recebe o AGENTS do modo escolhido e o padrão escolhido como `padroes-projeto.md`, sem a biblioteca. | `npm test` (219 testes) no repo, cópia limpa e cópia CRLF |
| 1.8.2 | 2026-12-11 | **Modo de agente + coerência da configuração (PATCH, correção e reformulação sem quebra — não é função nova, já existia bagunçado):** granularidade desceu para a configuração do agente como primeira opção, dropdown **Modo de agente** (Automático padrão — uso de hoje, agente commita direto; Manual; Personalizado abre as opções individuais); migração pela granularidade salva, sem mudar comportamento. Coerência com o contexto inteiro (`nucleo/coerencia-contexto.js` + IPC `painel:configuracaoPrevia`): Automático sem `contexto/fila-git.md`, sem linha no `mapa.md` (Docs e donos) e sem regra de fila no AGENTS; qualquer operação manual cria a fila com cabeçalho de formato, a linha no mapa e a regra em Comandos; voltar apaga os resíduos, **bloqueado com tarefa esperando**; modal de aviso com a lista completa ao salvar o projeto e ao aplicar mudanças do agente; abrir o projeto continua sem escrever nada. Template coerente: sem `fila-git.md`, lista de exclusão fechada, sem linhas de tabela vazias em `pendencias.md`, ponteiro da stack corrigido (default em `padroes-projeto.md`, desvio em `decisoes.md`), sem-git no mapa e na seção gerenciada. Bug da fila: excluir tarefa apagava o cabeçalho e embaralhava texto — escrita cirúrgica por bloco, resto byte a byte, exemplo em blockquote nunca é tarefa (regressão do caso real do Dawison). Atualizar: botão no topo, só a caixinha de 10s nas Configurações, atualização do Gerenciador de volta ao Sobre. | `npm test` (181 testes) no repo, cópia limpa e cópia CRLF; smoke Electron; UI real via CDP |
| 1.8.1 | 2026-12-11 | **Contrato do AGENTS corrigido (PATCH, correção de bug):** a 1.8.0 podia modificar o `AGENTS.md` do projeto sem o usuário pedir — adicionar projeto salvava a configuração e criava um AGENTS só com a seção gerenciada (38 linhas), e a instalação depois nunca trazia o template. Agora: instalar traz o AGENTS do template inteiro, palavra por palavra, uma única vez, sem sobrescrever existente; abrir e adicionar projeto nunca escrevem no AGENTS (novo IPC `painel:adicionarProjeto`, só cadastro); salvar configuração só mexe na seção gerenciada se já houver AGENTS — sem ele, `aplicada: false`, nenhum arquivo criado e aviso discreto na tela; área do agente só nas seções editadas, após o modal de aviso, e recusa sem AGENTS. Template reorganizado nas três áreas — Posicionamento (Perfil, Autorização), Comandos (REGRA NÚMERO 1, Protocolos), Funcionamento do contexto (Leitura, Sessão × dia, Documentação, Camadas) — mover e agrupar, textos das regras preservados, único texto novo são os três títulos de área; seção gerenciada mora em Comandos. Funcionamento é a única parte que o Gerenciador não altera (somente leitura na tela; renomear comando e aplicar mudanças não tocam nesse trecho). Configuração do agente na parte de baixo das Configurações, junto do AGENTS. | `npm test` no repo, cópia limpa e cópia CRLF; smoke Electron; UI real via CDP |
| 1.8.0 | 2026-12-11 | **Correção do AGENTS + regra de UI + configurações do agente (MINOR, função nova):** template `modelo-contexto/AGENTS.md` e `mapa.md` restaurados ao conteúdo da 1.6.1 (o AGENTS existente não se altera; `fila-git.md` continua no template, sem regra nova por padrão); `AGENTS.md` da raiz com versão atual e regra SemVer; lateral só com contexto (Projetos em lista sem dropdown, Pendências, Estado e Log, Padrões, Decisões, Armadilhas, Telas, Mapa, Git) e topo só com Gerenciador (Instalar, Tema, Configurações, Sobre) com ícones SVG; atualização automática dentro de Configurações; botões abrir pasta/procurar/carregar removidos, conteúdo carrega ao abrir o projeto, "Atualizar" no lugar de "Atualizar agora"; adicionar projeto em modal menor (nome, pasta, tipo) redirecionando para a tela de configurações independente; área do agente (`nucleo/configuracao-agente.js`): renomear comandos preservando caixa, comandos customizados na REGRA NÚMERO 1 + protocolo, nova sessão, edição do AGENTS seção por seção, aplicar só com modal de aviso e diff; configuração padrão é a de hoje. | `npm test` no repo, cópia limpa e cópia CRLF; smoke Electron; UI real via CDP |
| 1.7.0 | 2026-12-11 | **Área do git + configuração de projeto (MINOR, função nova no SemVer):** aba Git meio a meio (tarefas + versionamento à esquerda, terminal + comandos à direita); fila `contexto/fila-git.md`; selo na aba e na barra de tarefas; terminal embutido com ANSI/histórico e botão de terminal externo; árvore de comandos + salvos; tarefa clicável pré-configura a janela (publicar em um clique, versão em modal, excluir); painel SemVer (versão atual, última tag, commits desde a tag, não commitados, estado do push, sugestão `feat:`/`fix:`/quebra, sequência por tipo, histórico com commits e diff, consistência entre arquivos); tela de configuração (adicionar vazio, engrenagem com dados salvos, lixeira SVG com confirmação); pré-configurações por arquivo em `preconfiguracoes/`; granularidade automático/manual por operação; configuração do Gerenciador reescrevendo a seção gerenciada do `AGENTS.md`; template com `fila-git.md` e regra de git/versionamento. Sem API do GitHub. | `npm test` (159 testes) no repo, cópia limpa e cópia CRLF; smoke Electron; UI real via CDP |
| 1.6.1 | 2026-12-10 | **Correção de feedback do Dawison sobre a 1.6.0 (PATCH, só correção de UI):** tema salvo em `dados/preferencias.json` (novo `nucleo/preferencias.js` + IPC `painel:preferencias`/`painel:salvarPreferencias`), não só no `localStorage`; variação clara e escura por tema (seletor de modo na sidebar; Personalizado deriva a escura); botões `sec` com fundo preenchido neutro (terceira cor `--sec-fundo`); modais centralizados e toasts a 58% da altura; nenhum aviso fixo no topo — todo aviso vira toast uma só vez (`estado.aviso`/`avisoTipo` no `desenhar`); decisões ponto a ponto verificadas e edição da seção inteira removida; "Editar seção" virou só "Renomear seção" (`decisoes.md`, `armadilhas.md`, padrões — o modal antigo quebrava o layout); modais de botões do meio da tela ancorados perto do botão (`calcularPosicaoAncora`, fecha ao rolar); Instalar em janela pequena no centro e botões de atualização dentro da tela Sobre; listas longas com balões; painéis de contagem das pendências são os botões de filtro (sem botões separados); aba Projetos removida — virou seletor na sidebar e a pasta carregada já é salva sozinha; `projetos.json` e `preferencias.json` com formato versionado (`versao: 1`, formato antigo lido como v1). Consequência registrada: armadilhas sem edição por item na tela (só adicionar e renomear a seção). | `npm test` (145 testes: 131 existentes + 14 novos/atualizados — 3 `preferencias`, 1 versionamento de `projetos`, 10 em `painel.test.js`) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `npm run smoke` no repo e nas duas cópias (com `ELECTRON_DISABLE_SANDBOX=1` + `xvfb-run`, contorno só da VM Linux sem display); verificação da UI no app real via CDP (9 abas, seletor de projetos, modo claro/escuro, toast a 58%, modal centrado, painéis-botão com filtro, tema Azul escuro aplicado e persistido em `preferencias.json`, projeto auto-salvo em `projetos.json`, nenhum erro de JS); `node --check` em todos os arquivos (incl. `nucleo/preferencias.js`) |
| 1.6.0 | 2026-12-10 | **Retrabalho da UI (MINOR, funcionalidade existente retrabalhada) — feedback do Dawison sobre a 1.5.0 (2026-12-10): "quando eu falei que queria no estilo do filament, estava falando da estrutura da ui, não das cores. O roxo brilhante com o fundo mais escuro tornou o uso mais cansativo."** Filament = estrutura, não cores: a 1.5.0 usava primária indigo (`#4f46e5`/`#6366f1`) com fundo `#09090b` no escuro; a 1.6.0 tira o roxo e o escuro e põe a estrutura que faltava. **Layout:** sidebar de navegação à esquerda (`.lateral`, abas verticais com indicador lateral, marca + versão mini + seletor de tema) e barra de ações fixa no topo (`#barra-acoes`, dentro do `.topo` fixo) — `desenharBarraAcoes()`/`acoesDaAba()` desenham os botões da aba atual; o conteúdo (`#conteudo`) não tem mais nenhum botão de interação no fim da página. **Modais:** novo sistema de modal (`#modal`, `abrirModal`/`fecharModal`, fecha com ✕, Esc ou clique fora) — toda interação abre nele: criar pendência, editar pendência, alterar status, anotação/log, decisão, armadilha, status de tela, criar/renomear padrão, adicionar item, criar seção, editar item/seção de padrão, aplicar padrão, salvar projeto, instalar. **Confirmação:** novo `confirmarModal(mensagem)` (Promise, Confirmar/Cancelar) substitui **todos** os `window.confirm` (aplicar padrão, excluir padrão/item, remover projeto, concluir/descartar pendência) — a confirmação continua humana, só muda o mecanismo; `window.prompt` já não existia desde a 1.1.1. **Toast estendido:** `mostrarToast` em toda interação (antes só em parte das ações). **Temas customizáveis de 2 cores:** cada tema tem só primária + fundo (`TEMAS`: Neutro `#475569`/`#f4f4f5` — padrão —, Azul, Verde, Âmbar, Personalizado com 2 seletores de cor); `temaDerivado` calcula card/texto/suave/borda a partir do fundo (texto escuro em fundo claro e vice-versa); escolha salva em `localStorage` (`gerenciador-contexto.tema`) e reaplicada ao abrir; o tema padrão é Neutro, claro — **o Dawison ainda vai dizer qual cor fica melhor como padrão**. **Decisões gerenciáveis como os padrões:** aba Decisões agora tem Adicionar (modal, com checkbox de proposta), Editar por item (modal, `painel:editarDecisao` — corrige também um bug da 1.4.4: o `painel:adicionarDecisao` ignorava o flag `proposta` e salvava propostas como `D<n>`), Excluir por item (modal de confirmação, `painel:excluirDecisao`) e "Editar seção" por grupo (modal, `painel:editarSecao`); a aba Armadilhas ganhou "Editar seção" por seção e o formulário virou modal. **Correções de revisão junto:** `adicionarDecisao` e `adicionarArmadilha` usavam `revisaoDe('pendencias')` — agora usam `revisaoDe('decisoes')`/`revisaoDe('armadilhas')`. O template `modelo-contexto/AGENTS.md` segue com `<!-- Versão do contexto: vh-2 -->` na primeira linha; nada em `modelo-contexto/` foi tocado. **Git/GitHub NÃO implementado nesta versão**, por ordem do Dawison — só notas na §15. | `npm test` (131 testes: 121 existentes + 10 novos/atualizados em `painel.test.js`) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `npm run smoke` no repo e na cópia limpa (com `ELECTRON_DISABLE_SANDBOX=1` + `xvfb-run`, contorno só da VM Linux sem display); `node --check` em todos os arquivos |
| 1.5.0 | 2026-12-09 | **Redesenho da UI (MINOR, funcionalidade existente retrabalhada) + correção do "Editar seção" na aba Padrões (reportado pelo Dawison ao testar a 1.4.5: o botão não fazia nada):** causa raiz — o formulário de edição da seção era anexado no fim da caixa do padrão inteiro (`caixa.append(painel)`), depois de todas as seções e do formulário "Criar seção", sem rolar a tela e sem nenhum feedback; trocar de seção exigia dois cliques (o primeiro só fechava o painel aberto). Agora o formulário abre logo abaixo do botão clicado (`botaoEditar.after(painel)` + `scrollIntoView`), trocar de seção abre a nova direto, e validação vazia/erro de gravação avisam por toast. **Toast:** novo `mostrarToast(mensagem, 'ok'|'erro')` (4 s, canto inferior) para confirmação/negação — gravações (`aposGravar`), criar/renomear/copiar/excluir padrão, editar/adicionar item, criar/editar seção e aplicar padrão; o aviso inline continua como registro persistente. **Voltar ao topo:** botão flutuante "↑ Topo" (`#btn-topo`, aparece após 400 px de rolagem). **Botões no topo:** o botão "Aplicar padrão" passa para o topo do formulário de aplicação (antes ficava abaixo da dobra). **Filament escuro como referência (só `painel.css`):** primária indigo (`#4f46e5` claro / `#6366f1` escuro), fundo `#09090b`, painel `#18181b`, borda `#27272a` no escuro; abas ativas com underline (sombra interna indigo) e anel de foco indigo (`:focus-visible`). Sem sidebar, sem Tailwind/CDN, sem fonte externa. O template `modelo-contexto/AGENTS.md` já traz `<!-- Versão do contexto: vh-2 -->` na primeira linha e segue assim na 1.5.0; nada em `modelo-contexto/` foi tocado. O plugin do OpenCode para tokens continua só ideia (não é do Gerenciador, não foi construído). | `npm test` (121 testes: 117 existentes + 4 novos em `painel.test.js`) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `node --check` nos arquivos alterados |
| 1.4.5 | 2026-12-09 | **Correção (patch) de publicação incompleta da 1.4.4:** a Release `v1.4.4` foi criada, mas o GitHub Actions falhou no `npm test` (110 de 117 testes; 7 falharam: `leitor.test.js` 1, `nucleo-vh.test.js` 3, `padroes.test.js` 3) porque o `main` ainda tinha as versões antigas desses 3 arquivos de teste, que afirmam o formato antigo de itens (strings simples), enquanto o `nucleo/leitor.js` já publicado devolve o novo formato de entradas agrupadas (objetos com `indice`/`linhas`/`texto`). Causa raiz: o relatório da 1.4.4 não listou `testes/leitor.test.js`, `testes/nucleo-vh.test.js` e `testes/padroes.test.js` como alterados — mas eles foram atualizados localmente — e por isso ficaram fora do upload. Esta 1.4.5 publica os 3 arquivos de teste atualizados; nenhum código muda. Conferência por hash de blob (`git hash-object` local × `sha` da API do GitHub) confirmou que os 3 arquivos diferem e que todos os demais arquivos da 1.4.4 já estão iguais no `main`. | `npm test` (117 testes) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `node --check` nos arquivos alterados |
| 1.4.4 | 2026-12-09 | **Correção (patch) de edição das seções, de cada-linha-virou-um-item e de concluir/descartar pendência (reportados pelo Dawison ao testar a versão instalada):** "sessões" eram as seções `## 0`, `## 1`, etc. Novo `leitor.agruparEntradas` — um bullet com suas linhas de continuação é **uma** entrada (linha em branco encerra a entrada); `lerDecisoes`, `lerArmadilhas`, `lerPadroes` e `lerEstado` (anotações) devolvem entradas agrupadas; `editarItemPadrao`/`excluirItemPadrao` operam na entrada inteira; regex de `D#`/proposta corrigidos para atravessar quebra de linha. Novo `gravador.editarSecao` (seção inteira de `decisoes.md`/`armadilhas.md`, com renome) e `padroes.editarSecaoPadrao`, com IPC `painel:editarSecao`/`painel:editarSecaoPadrao`; na aba Padrões, rótulo "Seção N — título" e botão "Editar seção" com formulário embutido (título + textarea por item); blocos `##` passam a se chamar "Seções" (nunca "sessões"). Novos `gravador.abrirDia`/`encerrarDia`/`editarSessao` (núcleo + IPC `painel:abrirDia`/`painel:encerrarDia`/`painel:editarSessao`, sem fiação de UI). **`gravador.alterarStatus` agora move a linha** para Concluídas/Descartadas ao concluir/descartar (antes só trocava a célula e a linha ficava em Ativas, então o item não saía da lista nem entrava no histórico); reabrir move de volta para Ativas com o mesmo ID; sem seção de destino, troca só a célula. Dois testes antigos que afirmavam o comportamento bugado foram atualizados. UI mantida como é, por decisão do Dawison (estudo de UI fica para depois); edição de seção de decisões/armadilhas e do dia na tela ficam para esse estudo. O formato vh-2 não muda; nada em `modelo-contexto/` foi tocado. Novo `testes/secoes.test.js` (18 testes). | `npm test` (117 testes) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `node --check` nos arquivos alterados; teste funcional no Chromium com `window.painel` simulado (18 verificações: editar pendência, alterar status, editar item/seção de padrão, excluir item, renomear padrão, remover projeto) |
| 1.4.3 | 2026-12-09 | **Correção (patch) de quebra de linha nos testes:** a Release `v1.4.2` foi criada, mas o GitHub Actions falhou no `npm test` no runner Windows (96 de 97 testes; só `semearPadraoBase copia a semente na primeira vez e nunca sobrescreve` falhou — ele comparava o arquivo semeado, já normalizado para LF pelo `comTag`, com o conteúdo bruto da semente, que no checkout Windows vem com CRLF). Novo `padroes.normalizarQuebrasDeLinha(texto)` (CRLF/CR → LF), usado por `comTag` — a semeadura (e toda escrita de padrão) agora é determinística em qualquer plataforma — e pela comparação do teste, que normaliza os dois lados. Auditoria nos demais testes: nenhum outro compara conteúdo de arquivo contra um arquivo do checkout; os demais comparam arquivos escritos pelo próprio app (já LF) ou o mesmo arquivo com ele mesmo. | `npm test` (97 testes) no repo original, em cópia limpa em /tmp e em cópia em /tmp com todos os arquivos convertidos para CRLF (simulando o checkout Windows, com `node_modules` linkado); `node --check` nos arquivos alterados |
| 1.4.2 | 2026-12-09 | **Correção (patch) do padrão base, reportada pelo Dawison ao testar a versão instalada:** o `padroes-projeto.md` do template não tinha a tag de identificação, então o app mostrava "não identificado" no projeto que ele mesmo instalava; e a biblioteca começava vazia numa instalação limpa (`dados/padroes/` não existe no instalador). Novo `biblioteca-padroes/Laravel sem Vite - Tailwind.md` (semente versionada, com a tag `<!-- padrão: Laravel sem Vite - Tailwind -->`, incluída em `build.files` para ir no instalador): `padroes.semearPadraoBase(dadosDir)` copia a semente para a biblioteca na primeira execução (na abertura do app e antes de listar; nunca sobrescreve), e `modelo.instalarContexto(destino, dadosDir)` copia o padrão base da biblioteca (ou da semente, no caso extremo) para `<projeto>/contexto/padroes-projeto.md` com a tag — o projeto instalado já abre como "Padrão em uso: Laravel sem Vite - Tailwind". Sem biblioteca e sem semente, a instalação segue sem o padrão (`padrao: null`) e não quebra. O `padroes-projeto.md` saiu do `modelo-contexto/`; o conteúdo genérico virou a semente (o nome só reflete a stack padrão: Laravel sem Vite/Tailwind). **Aba "Padrões e Mapa" virou só "Mapa"** (só a tabela de donos do `mapa.md`, sem a seção de padrões) e foi para logo antes da aba Sobre (`desenharPadroesMapa` → `desenharMapa`). Projetos antigos, sem tag, continuam "não identificado". | `npm test` (97 testes: 88 existentes + 3 `padroes` de semeadura/validação + 5 `modelo` + 1 `painel` de ordem/rótulos das abas) no repo original e em cópia limpa em /tmp (com `node_modules` linkado); `node --check` nos arquivos alterados |
| 1.4.1 | 2026-12-09 | **Correção (patch, não minor):** a fixture dos testes copiava o contexto vh-2 de `teste-sistema-contexto/vh-2/contexto`, diretório que só existe na máquina de desenvolvimento — no GitHub Actions o `npm test` falhava (os testes de `padroes.test.js` e de `nucleo-vh.test.js` dependiam dele) e o instalador da 1.4.0 nunca foi gerado nem anexado à Release. Novo `testes/fixture-veiculo.js`: monta a fixture a partir do template do próprio repositório (`modelo-contexto/`, formato vh-2 em branco) com o conteúdo do projeto-veículo embutido (decisões D1–D5, P-CPF, pendências P-001–P-003, log, mapa, padrões, telas/clientes.md); `testes/padroes.test.js` e `testes/nucleo-vh.test.js` passam a usar o helper. Duas linhas do conteúdo que citavam caminhos da máquina de desenvolvimento foram adaptadas para comandos genéricos (nenhum teste afirma o conteúdo delas). Nenhum teste depende mais de arquivos fora do repo. | `npm test` (88 testes) no repo original e em cópia limpa em /tmp (sem o diretório externo, com `node_modules` linkado); `node --check` nos arquivos alterados |

> A tag `v1.0` marca o commit da v-h. A `v0.13` marca a alteração de status; a
> `v0.12`, a reestruturação desktop; a `v0.1`, a versão web em PHP.

## 5. Como usar

### Desktop (1.0)

**Instalado (recomendado):** baixe o `GerenciadorDeContextoVH-setup-<versão>.exe`
da aba Releases do GitHub e instale (escolha a pasta; o atalho vai para o menu
Iniciar). Depois:

1. Clique em **Procurar…** e escolha a raiz do projeto (com `contexto/` dentro)
   ou a própria pasta do contexto.
2. **Carregar**. A última pasta fica lembrada.

**Atualizar o app instalado:** aba **Sobre** → "Verificar atualizações" — o app
baixa a versão nova e instala ao reiniciar. Sem `git pull`, sem `npm install`,
sem gerar `.exe` na mão.

Extras da tela:

- **Atualizar sozinho (10 s)**: recarrega enquanto o agente trabalha.
- **Atualizar agora**: força a leitura.
- **Abrir pasta**: abre a pasta do contexto no Explorer.
- **Alterar status**: abre as cinco opções e grava a escolha em
  `pendencias.md`; concluído/descartado pedem confirmação.
- Filtros: Ativas, Pendente, Parcial, Em análise, Origem: anotação, Concluídas,
  Descartadas, Todas.

Dados e preferências ficam em `dados/`, ao lado do executável, ou
em `%APPDATA%\Gerenciador de Contexto` (instalado). Não há porta ou navegador.

### Instalar um contexto limpo num projeto novo

1. Aba **Instalar**.
2. Escolha a pasta destino (raiz do projeto novo).
3. **Instalar contexto limpo (v-o)**: puxa tudo do template completo
   `template/` com filtro — contexto para `<destino>/contexto/`,
   AGENTS do modo como `<destino>/AGENTS.md`, padrão escolhido da biblioteca
   do template (padrão base **"Laravel sem Vite - Tailwind"**) no
   `padroes-projeto.md` com a tag; variantes e biblioteca não vão para o
   destino e, no automático, a fila não entra e o mapa sai sem resíduo dela.
   Recusado se já existir `contexto/pendencias.md` (e, no automático, se a
   fila pré-existente tiver tarefas esperando).
4. **Instalar guia de projeto vazio**: copia `Instalacaoambiente.md` para a
   raiz do destino. Recusado se já existir.

Depois, preencha os `[DEFINIR]` do `mapa.md` e ajuste `padroes-projeto.md`
conforme o projeto.

### Projetos salvos

Aba **Projetos**: lista os projetos guardados em `dados/projetos.json`,
abre um deles, remove da lista ou adiciona o projeto atual. Apagar o arquivo
só limpa a lista.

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
  `painel:editarStatusTela`, `painel:listarPadroes`, `painel:lerPadrao`,
  `painel:criarPadrao`, `painel:excluirPadrao`, `painel:renomearPadrao`,
  `painel:copiarPadrao`, `painel:adicionarItemPadrao`,
  `painel:editarItemPadrao`, `painel:excluirItemPadrao`,
  `painel:referenciasPadroes`, `painel:aplicarPadrao`.
- Todos retornam `{ ok: true, dados }` ou `{ ok: false, erro }`. Textos de
  entrada limitados a 4096 caracteres.
- `painel:versao` devolve `app.getVersion()` para o rodapé.
- Abre o seletor nativo de pasta (`dialog.showOpenDialog`).
- Instância única: segunda execução foca a janela existente.
- Bloqueia navegação para fora; links `http(s)` abrem no navegador padrão.
- Em produção, grava em `dados/` ao lado do executável; se a pasta não for
  gravável, cai no `userData` padrão do Electron.

### Trava do contexto e vigia de alterações (`nucleo/trava-contexto.js`)

Desenho fechado com o Dawison em 2026-12-18, simples de propósito:
sem rascunho, sem solicitação, sem pop-up de aprovação. Um
interruptor por projeto, ativado/desativado à mão na barra lateral.

- **Travado**: todos os arquivos de `contexto/` (recursivo) e o
  `AGENTS.md` da raiz ficam somente leitura, sempre. A pasta inteira
  fecha: não edita, não cria arquivo novo, não apaga, não renomeia.
  No Windows: atributo somente leitura em cada arquivo + ACE de
  negação identificável na ACL (`icacls /deny` para o usuário atual,
  direitos `W,D,DC,WA`, com herança na pasta `contexto/`).
  `WDAC`/`RC` nunca são negados, então o dono sempre consegue
  destravar. Destravar remove exatamente essa ACE
  (`icacls /remove:d`) **antes** de listar os arquivos — com a
  negação ativa, `contexto/` pode não listar no token do app e a
  lista parcial fazia o destravar declarar sucesso deixando
  `contexto/` somente leitura (bug do teste real de 2026-12-18) —
  e restaura o somente leitura só onde ele já existia antes de
  travar, conferindo no fim que nenhum outro arquivo ficou somente
  leitura: se ficou, o destravar falha alto e a trava continua
  registrada. Permissões anteriores voltam como eram.
- **Degradação por alvo sem dono do usuário** (2026-12-18 19:37,
  travar o Imob): arquivo de contexto criado pelo agente com token
  de administrador tem dono `BUILTIN\Administradores` e o
  Gerenciador, sem elevação, não altera a DACL dele — `icacls`
  devolve acesso negado. Travar não aborta por isso: nesse item
  valem somente leitura (`attrib` funciona com o Modify de
  usuários autenticados, verificado no PC) + segurador +
  vigia/snapshot, sem a camada de negação. `/remove:d` só é
  chamado onde a consulta de ACL mostra negação explícita do
  usuário (era um `/remove:d` à toa que derrubou o travar do
  Imob). Os itens degradados ficam em `semNegacao` no registro da
  trava: o destravar remove negação só onde ela foi aplicada
  (falha removendo onde existe de verdade coleta, restaura o
  somente leitura de todos e falha alto no fim, mantendo o
  registro), reaplicar na abertura atualiza o conjunto sem erro,
  e a tela mostra a degradação no rótulo da trava e no toast ao
  travar. Registro antigo sem `semNegacao` mantém a remoção em
  bloco de antes.
- **Estado persistido** em `dados/travas.json` (formato versionado,
  `versao: 1`): projeto, quando travou, snapshot de hashes
  (SHA-256) de todos os arquivos, a lista de arquivos/pastas
  travados, quais já eram somente leitura e quais ficaram sem a
  camada de negação (`semNegacao`). Listagem de `contexto/`
  que falha nunca vira lista parcial silenciosa: é erro explícito,
  e snapshot/segurador/reaplicar enquanto travado usam a lista
  guardada (registro antigo sem a lista cai para as chaves do
  snapshot).
  Ao abrir, o Gerenciador reverifica cada projeto travado, reaplica
  o fechamento e notifica o que mudou enquanto estava fechado.
- **O próprio Gerenciador não grava travado**: os canais IPC que
  escrevem no contexto (pendências, log, decisões, configuração do
  agente, fila do git, comandos de git etc.) devolvem erro claro
  pedindo para destravar.
- **Vigia de alterações externas** (`fs.watch` em `contexto/`
  recursivo + `AGENTS.md`, com debounce e comparação de hashes):
  projetos salvos e travados são vigiados. Mudança que não veio da
  tela — a IA no checkpoint (abrir dia, fechar dia, novas
  pendências, qualquer mudança) — vira **notificação do Windows +
  marcação no ícone da barra de tarefas** (selo somado aos de git e
  análise; limpa ao focar a janela), e a tela recarrega o projeto
  aberto sem toast. Gravação do próprio Gerenciador é marcada como
  própria e a linha de base é ressincronizada: não notifica a si
  mesmo; o que o Dawison faz na tela continua toast. De fora não dá
  para distinguir IA de edição manual externa — a notificação diz
  “alterado fora do Gerenciador”.
- **Mudança com a trava ligada** (arquivo alterado, novo ou sumido)
  notifica como alerta (“contexto alterado com a trava ligada”),
  nomeando projeto e arquivos. Tentativa barrada pelo somente
  leitura não muda arquivo nenhum e **não é detectável** sem
  auditoria do Windows — nível simples aceito pelo Dawison em
  2026-12-18: detectar mudança real, sem auditoria.
- **Segurador enquanto o Gerenciador está aberto**: ferramenta Node
  com token de administrador abre arquivo com backup semantics e
  fura a ACL (verificado no PC do Dawison em 2026-12-18) — o
  somente leitura barra a escrita, mas apagar passava. Por isso o
  processo principal mantém um processo PowerShell
  (`dados/segurador-trava.ps1`) com cada arquivo travado aberto em
  leitura compartilhada (`FileShare.Read`, via `CreateFile` nativo
  com backup semantics, porque a ACL barra a abertura comum): ler
  continua liberado, escrever/apagar/renomear barra para qualquer
  processo. O segurador morre com o app; com o app fechado valem
  somente leitura + ACL, e o snapshot acusa o que for forçado.
- **Limites honestos**: quem entra como administrador pode forçar
  (tirar o somente leitura, mudar a ACL, tomar posse, matar o
  segurador) — a trava barra acidente e proatividade, não teimosia
  deliberada. Criar arquivo novo em `contexto/` com a trava ligada
  não dá para barrar contra backup semantics; o vigia detecta e
  notifica na hora, e o arquivo novo entra na trava ao reaplicar.
  O git não guarda o atributo somente leitura: no GitHub não existe
  esse estado por arquivo. `git pull`/`checkout` com a trava ligada
  pode falhar ao gravar nos arquivos travados — destravar antes.

### Preload (`electron/preload.js`)

Expõe somente `window.painel` com as funções dos canais IPC acima, mais
`plataforma`. Sem `fs`, `shell` ou `require` para a tela.

### Dados locais

- Instalador NSIS (formato de uso): instala, cria atalho no menu Iniciar e
  desinstalador. A pasta `dist\win-unpacked` (`npm run dist`) serve só para
  desenvolvimento e smoke tests.
- Dados: `dados/` ao lado do executável (se gravável), senão `userData`.
- Sem servidor, sem porta de rede, sem serviço.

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
  Formato versionado (`versao: 1`); o formato antigo (sem `versao`, ou array
  solto) é lido como versão 1, então a atualização não perde os projetos salvos.
- `nucleo/preferencias.js` (1.6.1): `lerPreferencias`/`salvarPreferencias`/
  `salvarTema` guardam o tema em `dados/preferencias.json`, formato versionado
  (`versao: 1`, formato antigo lido como versão 1); arquivo ausente → tema nulo.
- `nucleo/modelo.js`: `instalarContexto(destino, {modoAgente, padrao,
  pastaModelo})` puxa tudo do template completo `template/` com
  filtro: `AGENTS-<modo>.md` vira `<destino>/AGENTS.md` (só se não
  pré-existia), variantes e `biblioteca-padroes/` nunca vão para o destino,
  `contexto/` é copiado sem sobrescrever `padroes-projeto.md` nem
  `fila-git.md` pré-existentes, no automático a fila não é instalada e o
  mapa recém-copiado sai sem resíduo dela. O padrão escolhido (padrão:
  padrão base) vem de `template/contexto/biblioteca-padroes/` com a tag,
  gravado como `contexto/padroes-projeto.md` no aplicado. Pré-voo antes de
  escrever: recusa se já existir `contexto/pendencias.md` e, no automático,
  se a fila pré-existente tiver tarefas esperando (sem tocar em nada).
  Devolve `{ contexto, padrao, modoAgente }` (`padrao` é o nome do padrão
  instalado, ou `null` quando um `padroes-projeto.md` pré-existente foi
  preservado). `instalarGuia` copia `guia-projeto-vazio/Instalacaoambiente.md`
  para `<destino>/Instalacaoambiente.md`; recusa se já existir.
  `modeloExiste()` diz se a pasta `template/` está presente.

### 7.14 Biblioteca de padrões (`template/contexto/biblioteca-padroes/`)

A biblioteca guarda padrões de projeto reutilizáveis — um arquivo `.md` por
padrão, no mesmo formato do `padroes-projeto.md` (seções `##` + linhas). O
nome do padrão é o nome do arquivo sem `.md`
(`template/contexto/biblioteca-padroes/laravel.md` → `laravel`). As funções
recebem a pasta da biblioteca; sem pasta informada, vale a do template
(`pastaPadroes()`), sem fallback para `dados/padroes`. Nomes são validados:
sem `/`, `\`, `..`, caracteres de controle ou nomes reservados do sistema.
No template não existe `padroes-projeto.md`: no lugar dele, dentro de
`contexto/`, mora a `biblioteca-padroes/`; o `padroes-projeto.md` só
nasce no contexto aplicado, com o padrão escolhido.

- **Tag de identificação:** primeira linha do arquivo,
  `<!-- padrão: <nome> -->`. É só um comentário HTML: as linhas antes do
  primeiro `##` não viram seção em `lerPadroes`, então não quebra o leitor
  nem o agente. `lerTagPadrao(texto)` lê a tag da primeira linha (`null` se
  ausente); `lerPadraoEmUso(caminho)` lê a tag do `padroes-projeto.md` de um
  projeto (`null` se o arquivo não existe ou não tem tag — ex.: projetos
  antigos em vb-p — nunca inventa um nome). `lerContextoCompleto` devolve o
  campo `padraoEmUso` e a revisão de `padroes-projeto.md` em
  `revisoes.padroes`.
- **Operações (`nucleo/padroes.js`):** `listarPadroes` (nome, nº de seções e
  de itens), `lerPadrao` (texto + seções, na mesma interpretação de
  `lerPadroes`), `criarPadrao` (esqueleto com a tag na primeira linha; recusa
  duplicata), `excluirPadrao` (só com `window.confirm` na tela),
  `renomearPadrao` (renomeia o arquivo **e** a tag dentro dele; recusa destino
  existente), `copiarPadrao` (duplica como `<nome>-copia.md`, `-copia-2`, ...
  com a tag já no nome novo), `adicionarItemPadrao` / `editarItemPadrao` /
  `excluirItemPadrao` (item = linha bullet de uma seção; cria a seção se
  preciso). A gravação é atômica (temporário + renomear), no padrão de
  `nucleo/projetos.js`.
- **Padrão base:** mora na biblioteca do template,
  `template/contexto/biblioteca-padroes/Laravel sem Vite - Tailwind.md`, sem
  semeadura — a biblioteca já nasce dentro do template completo e a aba
  Padrões nunca abre vazia. Na instalação, o padrão escolhido é gravado como
  `contexto/padroes-projeto.md` no aplicado, com a tag, sem levar a
  biblioteca. O nome
  do padrão base é **"Laravel sem Vite - Tailwind"** (só reflete a stack
  padrão do Dawison: Laravel sem Vite/Tailwind). A validação de nomes permite
  espaços e hífen, então a convenção "nome do padrão = nome do arquivo" vale
  para ele sem sanitização — o arquivo se chama exatamente como o padrão, e
  a tag é `<!-- padrão: Laravel sem Vite - Tailwind -->`.
- **Aplicar padrão (`aplicarPadrao`):** copia o arquivo da biblioteca para
  `<projeto>/contexto/padroes-projeto.md` com a tag do padrão na primeira
  linha. Só com `confirmacaoHumana: true` (a tela pede `window.confirm` antes
  de chamar). A escrita passa por `gravador.gravarArquivoContexto` (atômica +
  detecção de alteração externa, com a revisão de `revisoes.padroes` quando o
  projeto é o aberto). Registra no `log.md` do projeto a entrada "Padrão
  <nome> aplicado pelo Gerenciador." (com rotação, como as demais entradas).
  `referenciasPadroesProjeto` procura no `decisoes.md` referências a
  `padroes-projeto.md §N`: a tela checa antes de confirmar e avisa na
  confirmação e no resultado, pois a troca pode deixar esses ponteiros
  apontando para a seção errada. O projeto pode ser o aberto ou um projeto
  salvo (da lista em `dados/projetos.json`).
- `nucleo/padroes.js`: biblioteca de padrões em `template/contexto/biblioteca-padroes/` — ver §7.14.
  `lerContextoCompleto` devolve também `padraoEmUso` (a tag do
  `padroes-projeto.md` do projeto, ou `null`) e a revisão de
  `padroes-projeto.md` em `revisoes.padroes`.
- `nucleo/gravador.js`: `gravarArquivoContexto(caminho, novoTexto,
  revisaoEsperada)` grava o conteúdo inteiro de um `.md` de contexto com
  gravação atômica e detecção de alteração externa (preserva BOM e EOL;
  cria o arquivo se não existir). Usado para aplicar um padrão ao
  `padroes-projeto.md` de um projeto.

## 8. Interface

### Abas

Pendências | Estado e Log | Decisões | Armadilhas | Telas |
Padrões | Projetos | Instalar | Mapa | Sobre.

- **Pendências** (existente, manter): cards, filtros, contadores, alterar
  status, criar/editar pendência.
- **Estado e Log**: barra do estado (dia, status, jornada, checkpoint),
  anotações manuais, log com adição de entradas.
- **Decisões**: lista por seção, adicionar decisão (propostas vão para a seção
  final).
- **Armadilhas**: alertas por seção, adicionar armadilha.
- **Telas**: docs de `telas/*.md` com status do frontmatter; editar status.
- **Mapa**: só a tabela de donos do `mapa.md` (antes "Padrões e Mapa", que
  também mostrava os padrões do projeto — removido na 1.4.2, porque os
  padrões moram na aba Padrões e na barra do estado). Fica logo antes da aba
  Sobre.
- **Padrões**: biblioteca de padrões em `template/contexto/biblioteca-padroes/` — padrão em uso no
  projeto aberto, lista da biblioteca (criar, renomear, copiar, excluir),
  visualização e edição dos itens por seção (com criação de seção) e aplicação
  do padrão selecionado a um projeto (aberto ou salvo), com confirmação.
- **Projetos (na sidebar, 1.6.1 — não é mais aba):** seletor compacto no topo
  da navegação com os projetos salvos; a pasta carregada já é salva sozinha
  (sem modal) e aparece no seletor; "＋ Salvar atual" (também renomeia) e
  "✕ Remover".
- **Instalar**: escolher pasta destino, botão "Instalar contexto limpo (v-o)"
  e "Instalar guia de projeto vazio", mostra resultado/erro.
- **Sobre**: versão atual (`app.getVersion()`), log de alterações
  (`CHANGELOG.md`, exibido como texto) e atualização automática: botão
  "Verificar atualizações" (consulta a latest release do GitHub, mostra o
  progresso do download) e botão "Instalar atualização e reiniciar" (só
  habilitado com o download pronto; fecha o app e instala). Não precisa de
  projeto aberto. Em desenvolvimento, a verificação devolve erro claro: só
  funciona no app instalado.

Formulários simples embutidos na tela (sem libs). `window.prompt` **não**
pode ser usado: o Electron não o implementa (retorna `null` e o botão não faz
nada — corrigido na 1.1.1). `window.confirm` é aceitável e funciona.
Concluído/descartado sempre com `window.confirm`.

### O que a tela mostra (aba Pendências)

- **Barra do estado**: dia de trabalho, status do dia, jornada iniciada, último
  checkpoint (do yaml; `—` quando `null`) e padrão em uso (`Padrão em uso:
  <nome>` ou "não identificado", quando a leitura completa traz o campo).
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
- **Temas customizáveis de 2 cores** (`tela/painel.js`: `TEMAS`, `temaDerivado`,
  `aplicarTema`, `carregarTema`, `configurarTema`; seletor na sidebar com
  escolha de cores no tema Personalizado; escolha salva em `localStorage`,
  chave `gerenciador-contexto.tema`).

## 9. Build e distribuição

### Scripts

| Comando | O que faz |
|---|---|
| `npm start` | Abre o app em desenvolvimento |
| `npm test` | Roda os testes do leitor, do gravador, do nucleo-vh e dos padrões (sem Electron) |
| `npm run smoke` | Abre o app, testa o IPC, altera status em cópia temporária e fecha |
| `npm run dist` | Gera `dist\win-unpacked` (pasta desempacotada, desenvolvimento/smoke) |
| `npm run dist:instalador` | Gera o instalador NSIS (`setup.exe`) + `latest.yml` |

### Instalador (NSIS) e publicação por Release

O formato de uso é o instalador: `dist\GerenciadorDeContextoVH-setup-<versão>.exe`.

- `build.win.target`: `dir` x64 + `nsis` x64. `npm run dist` continua gerando
  só a pasta desempacotada (o comando passa `--win dir`); o instalador só sai
  com `npm run dist:instalador` (`--win nsis`).
- `build.nsis`: `oneClick: false` — o instalador pergunta a pasta, cria atalho
  no menu Iniciar e desinstalador; `perMachine: false` (instalação por usuário,
  sem pedir admin); sem atalho na área de trabalho.
- `build.publish`: provider `github`, `Dawison-Alves/gerenciador-de-contexto-v-h`.
  O `electron-updater` consulta a latest release desse repositório e usa o
  `latest.yml` da Release para saber que há versão nova; o download é
  diferencial (só os blocos mudados, via `.blockmap`) quando os arquivos
  `.blockmap` também estão na Release.
- Publicar uma versão nova (sem upload manual de artefatos):
  1. subir o código no `main` e criar a tag `v<versão>` (ex.: `v1.4.0`) e
     empurrar a tag para o GitHub;
  2. o **GitHub Actions** (`.github/workflows/release.yml`, runner
     `windows-latest`) roda `npm ci`, `npm test` e
     `npm run dist:instalador` (`--publish never` — o electron-builder não
     cria a Release sozinho) e anexa na Release da tag o instalador, o
     `latest.yml` e os `.blockmap` (passo `softprops/action-gh-release`, com
     `fail_on_unmatched_files: true`; se algum artefato faltar, o workflow
     falha em vez de publicar Release incompleta). Leva alguns minutos. O
     repositório é público, então o Actions é gratuito. `workflow_dispatch`
     também dispara o workflow (nesse caso só o build, sem anexar nada).
  3. No app instalado, aba **Sobre** → "Verificar atualizações".
- Toda versão sai também como Release com tag `vX.Y.Z` (decisão do Dawison em
  2026-12-09; já existem tags `v1.0.0`, `v1.1.0` e `v1.2.0`, com a `v1.2.0`
  marcada como Latest) — é a Release que o app consulta para se atualizar.
- A atualização automática **só funciona no app instalado**: o `app-update.yml`
  (gerado pelo electron-builder no empacotamento) não existe em desenvolvimento
  nem na pasta desempacotada — nesses casos a aba Sobre mostra erro claro em pt-BR.
- Sem assinatura de código: o Windows mostra o aviso do SmartScreen na
  primeira instalação (uso pessoal: "executar assim mesmo").

### Gerar o instalador em um clique (Windows)

No Windows, duplo clique em **`build.bat`** (na raiz do repo). Ele faz, em
etapas numeradas `[1/4]`–`[4/4]`:

1. instala as dependências (`npm install`);
2. roda os testes (`npm test`) — se algum falhar, o instalador **não** é gerado;
3. gera o instalador (`npm run dist:instalador`);
4. mostra o instalador gerado em `dist\GerenciadorDeContextoVH-setup-<versão>.exe`.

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
- `build.files`: `electron/`, `nucleo/`, `tela/`, `template/`,
  `guia-projeto-vazio/Instalacaoambiente.md`, `CHANGELOG.md`, `favicon.ico`,
  `package.json`. O instalador precisa de `template/` e de
  `Instalacaoambiente.md` no pacote; a aba Sobre precisa do `CHANGELOG.md`.
- `build.win.target`: `dir` x64 + `nsis` x64.
- `build.nsis.artifactName`:
  `GerenciadorDeContextoVH-setup-${version}.exe`.
- `build.publish`: provider `github`, owner `Dawison-Alves`, repo
  `gerenciador-de-contexto-v-h`.
- `asar: true`.

### Observações

- O instalador é o formato de uso (o portátil foi removido na 1.4.0); a pasta
  `dist\win-unpacked` (`npm run dist`) é só para desenvolvimento e smoke tests.
- Sem assinatura de código: o Windows pode mostrar aviso do SmartScreen.
- `electron` e `electron-builder` são devDependencies; `electron-updater` é
  dependência de runtime (o processo principal usa ela); o app empacotado não
  depende de Node instalado.
- `npm audit --omit=dev` = 0 vulnerabilidades em runtime. O audit completo pode
  acusar avisos na cadeia de build; revisar antes de publicar.

## 10. Testes e verificação

### Automatizados

- `npm test`: testes do leitor (11) + do gravador (8) + `nucleo-vh` (40) +
  `padroes` (23) + `atualizacao` (9) + `modelo` (5) + `painel` (1) = 97 testes
  (funções novas da v-h, com fixture autocontida em
  `testes/fixture-veiculo.js`, montada pelo próprio teste a partir do template `template/`
  (v-o em branco) com o conteúdo do projeto-veículo embutido — nenhum teste depende de arquivos
  fora do repositório; os testes de atualização são puros — comparação de versão e leitura do
  CHANGELOG — sem Electron nem rede; o teste de `painel` carrega `tela/painel.js` num contexto
  `vm` sem DOM e confere a ordem e os rótulos das abas).
- `npm run smoke`: abre o Electron com depuração remota, espera a ponte
  `window.painel`, chama `ler` no fixture, confere título, versão, rodapé,
  contexto, ativas, dia e primeiro ID; copia o fixture para uma pasta
  temporária, altera `P-001` para `concluido`, relê e confere 2 ativas; fecha
  sozinho.
- Teste funcional da aba Sobre no Chromium com `window.painel` simulado
  (script em `/tmp`, não versionado): 12 verificações — 10 abas, aba Sobre com
  versão e changelog, botão "Verificar atualizações" com estado de erro claro
  (sem release simulada), botão "Instalar atualização" desabilitado sem
  download pronto e habilitado pelo evento "pronta", `window.prompt` nunca chamado.
- Teste funcional da aba Padrões no Chromium com `window.painel` simulado
  (script em `/tmp`, não versionado): 26 verificações — 9 abas, criar/ver/
  editar/renomear/copiar/excluir padrão, itens por seção, aplicar com
  `window.confirm` e aviso de referência a `§3`, "Padrão em uso" na barra do
  estado e na aba Padrões e Mapa, `window.prompt` nunca chamado.
- Smoke do empacotado:
  `node testes/smoke-electron.js "dist\win-unpacked\Gerenciador de Contexto v-h.exe"`.
- Smoke do instalador (depois de instalar no Windows):
  `node testes/smoke-electron.js "C:\Program Files\Gerenciador de Contexto v-h\Gerenciador de Contexto v-h.exe"`.

### Manuais/contratuais

- pasta sem contexto ⇒ mensagem clara;
- template vazio ⇒ 0 pendências sem erro;
- título com `<script>` ⇒ exibido como texto;
- `Ativas` declarado diferente do calculado ⇒ alerta;
- instalar contexto em pasta com `contexto/pendencias.md` ⇒ recusa sem
  sobrescrever;
- abrir o app real com a pasta de um projeto e conferir as 10 abas;
- instalar o `setup.exe` no Windows e conferir a aba Sobre (versão, changelog)
  e a verificação de atualizações contra uma Release publicada.

## 11. Limites conhecidos

- Coluna renomeada ⇒ campo aparece vazio no card (sem erro).
- `status` ou `ID` fora do padrão ⇒ fora da contagem ou ignorado.
- O painel não calcula nada a partir do git.
- A escrita não move linhas entre Ativas/Concluídas/Descartadas (Opção A).
- Auto-refresh por polling de 10 s (será trocado por `fs.watch`).
- Build x64; não há arm64 configurado.
- Sem assinatura de código: o Windows mostra o aviso do SmartScreen na
  primeira instalação do `setup.exe`.
- A atualização automática só funciona no app instalado: precisa do
  `app-update.yml` (gerado no empacotamento) e de internet; em desenvolvimento
  e na pasta desempacotada, a aba Sobre mostra erro claro. A primeira atualização baixa o
  instalador inteiro; as seguintes baixam só os blocos mudados (via `.blockmap`,
  se ele estiver na Release).
- `dados/` precisa ser gravável ao lado do executável; senão usa `userData`.
- O painel lista qualquer pasta escolhida; não distribuir com dados reais.
- Limitações da validação vh-2 (ver §1): proxy Muse em vez de big-pickle,
  tokens estimados, git não testado no ambiente de teste.
- Trava do contexto: administrador pode forçar o fechamento; tentativa
  barrada pelo somente leitura não gera notificação (sem auditoria do
  Windows); `git pull`/`checkout` travado pode falhar — destravar antes.
  Ver “Trava do contexto e vigia de alterações” na §6.

## 12. Versão 0.1 (removida)

A versão 0.1 (painel web em PHP) foi removida na 1.1.0 por ordem do Dawison
em 2026-12-09; a v-h é só desktop. Ver o Histórico de versões.

## 13. Evolução planejada

### Fase 2 — experiência de app (próximo passo)

- trocar o polling de 10 s por `fs.watch` com debounce;
- lembrar tamanho/posição da janela;
- atalho com ícone;
- opcional: bandeja do sistema e iniciar com o Windows;
- melhorar mensagens de erro e estado vazio.

### Fase 3 — publicação

- remover qualquer caminho pessoal dos exemplos;
- documentar requisitos e release no GitHub;
- versão web 0.1: removida na 1.1.0 por ordem do Dawison;
- revisar dependências de build antes de publicar.
- Publicação automática por GitHub Actions (a partir da 1.4.0): subir o código
  no `main` e criar a tag `vX.Y.Z` — o workflow `.github/workflows/release.yml`
  (runner `windows-latest`) roda `npm ci`, `npm test` e `npm run dist:instalador`
  e anexa o instalador + `latest.yml` (+ `.blockmap`) na Release da tag, sem
  upload manual. O portátil foi removido na 1.4.0 (só instalador).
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

- copiar o conteúdo do modelo (`template/`) para a raiz de um projeto novo;
- painel de opções por pasta (sem contexto / com contexto);
- validação de destino, não sobrescrever sem decisão;
- origem fixa no pacote, nunca caminho vindo da tela.

## 14. Protocolo de documentação e sessão

Ao concluir uma etapa:

1. atualizar **Histórico de versões**;
2. atualizar **Estado atual e próximo passo**;
3. atualizar a seção técnica afetada;
4. subir a versão em `package.json` (MAJOR, MINOR ou PATCH, conforme a regra de versionamento em §4);
5. rodar os testes mínimos;
6. aguardar `PODE COMMITAR` para commit + push + tag.

Ao iniciar uma sessão: ler `AGENTS.md`, depois este documento nas seções
“Estado atual e próximo passo”, “Histórico de versões” e “Pontos em aberto”.
Verificar `git status`/`git log` e o código relevante.

## 15. Pontos em aberto

- **Modo Personalizado** (operação por operação): removido na 1.8.3 por
  ordem do Dawison — só Automático e Manual por enquanto; volta depois
  se fizer falta.
- **Genérico × padrão Laravel** (apontado pelo DeepSeek em 2026-12-11):
  tipo Genérico com `padroes-projeto.md` abrindo no padrão Laravel —
  pode ter sido instalação antiga; aguardando teste em instalação
  limpa antes de mexer.

- **Licença**: resolvido — MIT (1.0.0).
- **Nome final** do produto: adotado **Gerenciador de Contexto v-h** e
  `br.com.gerenciadordecontexto.vh` na 1.0.0; confirmar antes de publicar.
- **Plataformas**: só x64 ou também arm64?
- **`.exe` único (portátil)**: removido na 1.4.0 por ordem do Dawison — só o
  instalador; a pasta `dist\win-unpacked` (`npm run dist`) continua para
  desenvolvimento e smoke tests.
- **Auto-update**: resolvido na 1.4.0 (electron-updater + GitHub Releases).
  **Assinatura de código**: quando e se será adicionada (sem ela, o SmartScreen
  avisa na primeira instalação).
- **Gerenciador/editor**: manter a Opção A (só status) ou permitir mover itens
  entre seções? Como registrar no `log.md`? (Parcialmente resolvido: edição de
  campos e log existem na 1.0.0; na 1.4.4, concluir/descartar/reabrir pendência
  move a linha entre as seções de `pendencias.md`; mover itens entre seções em
  outros arquivos continua pendente.)
- **Estudo futuro de UI** (decisão do Dawison, 2026-12-09 — a UI não foi
  redesenhada na 1.4.4): fiar na tela a edição de seção de `decisoes.md` /
  `armadilhas.md` (`gravador.editarSecao` já existe no núcleo + IPC) e a
  edição do dia/jornada (`gravador.abrirDia`/`encerrarDia`/`editarSessao` já
  existem no núcleo + IPC); avaliar a amigabilidade geral das telas.
  **Parcialmente feito na 1.6.0:** a edição de seção de `decisoes.md` /
  `armadilhas.md` agora está fiada na tela (botão "Editar seção" por grupo,
  em modal); a edição do dia/jornada na tela continua pendente.
- **Anotações acumuladas para a próxima versão** (Dawison, 2026-12-09 —
  **regra de cadência: só UMA versão do Gerenciador por dia**. Durante o
  dia, anotar todas as pendências aqui; no dia seguinte, implementar e
  publicar no GitHub. Por hoje chega de trabalhar no contexto):
  - 1.4.5 testada: pendências funcionam (concluir/descartar), mas **editar
    as seções do contexto não funciona — foi na aba Padrões** (o "Editar
    seção" da biblioteca, fiado na 1.4.4). Investigar na próxima versão.
    **Resolvido na 1.5.0** — causa raiz na tela (não no núcleo, que já
    funcionava): o formulário era anexado no fim da caixa do padrão
    inteiro, sem rolar a tela e sem feedback. Agora abre logo abaixo do
    botão clicado, com rolagem e toast.
  - Os botões de envio/aplicação costumam ficar na parte de baixo da UI
    — **jogar eles pra parte de cima**. **Feito na 1.5.0:** o botão
    "Aplicar padrão" foi para o topo do formulário de aplicação; e um
    botão flutuante "↑ Topo" aparece quando a lista está rolada.
  - **Usar um toast para notificar** quando qualquer ação for confirmada
    ou negada. **Feito na 1.5.0:** `mostrarToast` nas gravações e nas
    ações da aba Padrões (o aviso inline continua como registro).
  - **Estudar a possibilidade de uma UI inspirada no design padrão do
    Laravel** (estudo concluído 2026-12-09, só estudo, sem mudar código):
    viável e vale a pena como **inspiração por tokens, não cópia**. A
    referência certa é Filament/Breeze (fundo cinza-100, card branco,
    primária indigo, badges de status, toast), não o vermelho do
    laravel.com (marca, não UI de app). O Gerenciador já está a ~70% do
    visual. **Dawison gosta do padrão escuro do Filament** (2026-12-09) —
    o redesenho deve priorizar o tema escuro do Filament como referência
    (o Gerenciador já tem dark mode por `prefers-color-scheme`). Esforço: fácil = só `painel.css` (tokens, raio, sombra, abas
    com underline, anel de foco); médio = botões de ação no topo das
    seções + toast nos callbacks. Não adotar: sidebar no lugar das abas,
    vermelho como primária, Tailwind/CDN, fonte externa (CSP bloqueia).
    Recomendação do estudo: primeiro corrigir o bug "Editar seção" na
    aba Padrões; depois, numa versão MINOR (seria a 1.5.0), aplicar
    tokens + botões no topo + toast num único redesenho. **Aplicado na
    1.5.0, como recomendado. Correção do Dawison em 2026-12-10:** "quando
    eu falei que queria no estilo do filament, estava falando da estrutura
    da ui, não das cores. O roxo brilhante com o fundo mais escuro tornou
    o uso mais cansativo." Ou seja: Filament = estrutura (sidebar,
    topbar, modais, toasts), não cores. **Aplicado na 1.6.0:** sidebar de
    navegação, barra de ações fixa no topo, modais para toda interação,
    toasts em tudo, e o indigo/escuro da 1.5.0 trocado por temas
    customizáveis de 2 cores com padrão Neutro claro. O Dawison ainda vai
    dizer qual cor fica melhor como padrão.
  - **Criar um plugin pro OpenCode pra gerenciar o uso dos tokens dele**
    (Dawison, 2026-12-09 — ideia, não é do Gerenciador): ele instalou o
    `quota`, mas não sabe usar e acha ineficiente. Avaliar amanhã se vale
    criar um plugin próprio ou só aprender/usar melhor o `quota`.
    **Não construído na 1.5.0** — continua só ideia, fora do Gerenciador.
- **Integração com Git/GitHub — estudo concluído e mínimo implementado na
  1.7.0 (2026-12-11):** o desenho foi fechado ponto a ponto com o Dawison
  (fila de tarefas no contexto, selos sem toast, terminal embutido, árvore
  de comandos + salvos, versionamento SemVer por tipo de projeto,
  configuração com granularidade) e entrou na 1.7.0 sem API do GitHub.
  O que ficou de fora, como pendência futura:
  - configurar os comandos do contexto pelo Gerenciador — **feito na
    1.8.0** (área do agente nas Configurações: renomear comandos, comandos
    customizados, nova sessão, AGENTS seção por seção, aplicar com aviso);
  - sistema de instalação (ainda não começado) — porta de entrada para
    outras pessoas usarem o Gerenciador em outros projetos;
  - integrar o OpenCode dentro do Gerenciador, ou transformar o Gerenciador
    em plugin do OpenCode;
  - issues e quadro de tasks do GitHub, status do Actions dentro do
    Gerenciador (exige API/token do GitHub);
  - branches e pull requests;
  - deploy no servidor (ex.: VPS gratuita da Oracle, ainda sem conta) como
    passo da sequência de publicação dos projetos Laravel;
  - terminal de verdade (xterm + módulo nativo) se o terminal embutido
    atual ficar pequeno — a interface já está desenhada para a troca;
  - modularização completa: hoje a área do git já nasce modular por
    pré-configuração; o resto do Gerenciador ainda é amarrado a projeto
    Laravel e deve virar pacotes de pré-configuração aos poucos.

- **Instalação de contexto**: política de backup do `AGENTS.md` ao instalar.
- **Idioma**: documentação e interface só em pt-BR ou também em inglês?
- **Feedback do Dawison sobre a 1.6.0 (2026-12-10, noite) — implementado na
  1.6.1:** 13 pontos — (1) tema personalizado salvo em memória (arquivo
  `dados/preferencias.json`, não só `localStorage`); (2) variação clara e
  escura por tema; (3) botões `sec` com fundo preenchido (terceira cor
  neutra); (4) modais no centro, toasts um pouco abaixo do centro;
  (5) nenhum aviso fixo no topo — tudo por toast (os alertas de estado
  dos dados continuam na tela, ver CHANGELOG); (6) decisões ponto a ponto
  (adicionar/editar/excluir por item, já existiam — verificado);
  (7) "Editar seção" virou só "Renomear seção"; (8) modais de botões do
  meio da tela como caixinha discreta perto do botão; (9) telas simples
  (Instalar, Sobre) em janela pequena com os botões dentro; (10) separação
  visual nas listas longas (balões); (11) painéis de contagem das
  pendências são os botões de navegação; (12) Projetos virou seletor na
  sidebar e a pasta carregada já é salva sozinha; (13) formatos de dados
  versionados (`versao: 1`) para persistir entre updates. **Pendente
  disso:** edição por item de armadilha na tela — o núcleo ainda não tem
  `editarArmadilha`/`excluirArmadilha`; hoje a armadilha só é adicionada
  e sua seção só é renomeada.

- **Atualizações de contexto prontas para a próxima versão — APLICADAS na 1.9.0** (revisão do
  Byte, 2026-12-14; Dawison pediu deixar prontas para aplicar): as três
  variantes do AGENTS — clássica (a mesma do Imob), automática (atualização
  da clássica: bloco de versionamento com mensagens `feat:`/`fix:`/`quebra`,
  SemVer, tag e `CHANGELOG.md` — acréscimo intencional, não desvio) e
  manual (git via tarefas em `contexto/fila-git.md`). Veredito do Byte,
  linha a linha: nada da clássica ficou de fora em nenhuma das duas; o
  formato da fila mora no próprio `fila-git.md`, o gerenciador é manual e
  tarefa cumprida sai da fila. O que aplicar na próxima versão:
  - **Manual — início de sessão ler a fila:** o protocolo de início de
    sessão não manda olhar `contexto/fila-git.md`. Como tarefa cumprida é
    removida, fila não vazia = git pendente; a sessão deve ler a fila e
    avisar antes de qualquer tarefa, para não duplicar tarefa nem falar
    como se estivesse commitado.
  - **Manual — git só de leitura:** "não executa git", ao pé da letra,
    inclui leitura, mas o texto herdado ainda cita "data de commit" na
    conferência de sincronia e "reler ou diff" no checklist do checkpoint.
    Adicionar uma frase explícita dizendo se git somente de leitura
    (`status`, `diff`, `log`) é permitido no modo manual.
  - **Manual — converter a parte de versão:** o bloco de versionamento
    ainda fala em "tarefa de versão da fila" sem definir essa tarefa e
    mantém frases da automática ("push pode ser quantas vezes quiser",
    "não inventar commit, tag ou push") onde deveria ser "não preparar
    tarefa".
  - **Três versões — escritas finais do encerrar o dia:** encerrar o dia
    roda o checkpoint e só depois grava `status_dia: fechado` e a entrada
    no log; essas escritas finais não ganham commit (clássica/automática)
    nem tarefa (manual). Fazer as escritas finais entrarem no commit/tarefa
    de fechamento.
  - **Aplicar modo manual sobre o contexto clássico deixa a linha antiga**
    (alerta do Byte, 2026-12-14; causa reproduzida e localizada): num
    AGENTS em modo manual aplicado sobre o clássico, o bloco manual dizia
    "não executa git", mas em Permissões sobrou a linha antiga "o agente
    controla o repositório. Commit no fim de tarefa coerente...". Causa:
    o clássico não tem os marcadores `gerenciador:`, então
    `aplicarPermissoesGit` (`nucleo/configuracao-projeto.js`) cai no
    caminho alternativo — e a busca do fim da seção
    (`resto.slice(1).search(/^#{1,2} /m)`) casa com o resto do próprio
    cabeçalho renomeado (`# Permissões`), tratando a seção como se fosse
    só o primeiro `#`. Resultado: o bloco manual entra depois de um `#`
    órfão e a seção renomeada mantém a linha antiga intacta. Reproduzido
    rodando `montarAgentsGerenciado` sobre o AGENTS clássico do Imob em
    modo manual: bloco manual presente, linha antiga sobrevivendo.
    Correção: procurar o próximo cabeçalho depois da linha do cabeçalho
    da seção, não depois do primeiro caractere. **Decisão do Dawison
    (2026-12-14): ele vai reinstalar o AGENTS do zero e este ponto não
    entra na próxima versão** — registro mantido só caso o caminho de
    aplicar sobre o clássico volte a ser usado. (Relacionado, menor: o
    template também nasce com o texto da automática dentro dos marcadores
    e o instalador copia como está; os blocos só são reescritos ao
    salvar/aplicar a configuração — instalação limpa em modo manual
    carrega a linha da automática até a configuração ser aplicada.)

- **Remover o botão "Todas" das pendências — FEITO na 1.9.0** (Dawison, 2026-12-14): estava
  sobrando e ele considera inútil. É o botão de contagem/filtro
  `['Todas', todas.length, 'todas']` em `tela/painel.js` (linha 903).
  Entra na próxima versão, junto com as atualizações de contexto acima.

- **Instalação limpa não nasce consistente com o modo manual — CORRIGIDO na 1.9.0** (Dawison
  bateu nisso em 2026-12-14 ao reinstalar o AGENTS do zero; verificado por
  simulação): o instalador (`nucleo/modelo.js`) copia o template como
  está — blocos `permissoes-git` e `checkpoint-git` com o texto da
  automática e sem `contexto/fila-git.md`. O arquivo só vira manual de
  verdade quando a configuração é salva/aplicada DEPOIS da instalação
  (`aplicarCoerencia` reescreve os dois blocos, cria a fila e edita o
  mapa — aí sim fica consistente, fora as frases de versionamento já
  anotadas acima). Se o modo manual foi configurado ANTES de instalar,
  a aplicação é pulada (`aplicada: false`, motivo `sem-agents`) e nada
  reaplica depois: o projeto fica com modo Manual na configuração, mas
  AGENTS da automática e sem fila. Princípio do Dawison (2026-12-14):
  **uma instalação limpa deve ser completa**. Correção para a próxima
  versão: ao instalar o contexto, reaplicar a configuração salva do
  projeto logo em seguida, para o AGENTS já nascer no modo escolhido.

- **Botão de aplicar formulário no início do formulário — FEITO na 1.9.0** (Dawison,
  2026-12-14): o botão de aplicar (ex.: "Aplicar mudanças" da área do
  agente, `tela/painel.js` linha 3026) fica no fim da página e ele quer
  todos os botões na parte de cima, dentro da página. Regra refinada por
  ele: qualquer botão de aplicar formulário vai no início do formulário.
  Entra na próxima versão.

- **Sem versão instalável** (Dawison, 2026-12-15): o Byte fez uma versão
  do cliente dele sem instalador e sem build, com atalho chamando o
  Electron direto — pequeno, simples e rápido. Decisão final do Dawison
  no mesmo dia: **não precisamos de uma versão instalável**. Os usuários
  desse sistema não são necessariamente leigos; aos poucos criamos
  instruções para facilitar a vida deles, mas é um sistema pessoal antes
  de qualquer coisa. Uso pelo atalho direto no Electron, sem gerar
  instalador a cada atualização e sem depender do GitHub/Actions. O que
  se perde: atualização automática pelo botão da aba Sobre (depende do
  app empacotado + `latest.yml`), distribuição para leigo (o atalho
  exige o projeto com `node_modules`/Electron na máquina) e identidade
  de app instalado (Menu Iniciar, desinstalador) — nada disso pesa para
  o Dawison. Atalho do Menu Iniciar criado e dados migrados da
  instalação antiga em 2026-12-15; instalação removida pelo Dawison.
- **Mudança do endereço de trabalho** (Dawison, 2026-12-15): o Hex não
  constrói mais o Gerenciador na VM para subir ao GitHub e o Dawison
  baixar. Com o acesso à máquina dele (Tailscale/SSH), as modificações
  são aplicadas diretamente no computador dele, na pasta do projeto; só
  depois de aprovadas por ele é que o Hex dá `git push` e sobe para o
  GitHub. A cópia canônica passa a ser a da máquina do Dawison.
- **Janela lembrar a última posição — FEITO na 1.9.0** (Dawison, 2026-12-15): ao reabrir,
  a janela volta onde estava — posição, formato (tamanho), monitor e se
  estava maximizada ou não. Entra na próxima versão. (Salvar posição,
  tamanho e estado maximizado ao mover/redimensionar/fechar, junto aos
  dados do app; restaurar na criação da janela, validando se o monitor
  ainda existe — se não existir, abrir no monitor principal.)
- **Nada fora da pasta do projeto** (Dawison, 2026-12-15): quando o
  assunto é o Gerenciador, o mundo é a pasta do projeto — leitura e
  salvamento, tudo ali dentro. A biblioteca de padrões é a pasta
  `template/contexto/biblioteca-padroes/` (ela é a verdade; o Dawison faz as atualizações
  nela) e os dados do app ficam em `dados/`. Nada em AppData. Aplicado
  na 1.9.0: `dadosDir()` e a biblioteca resolvem dentro do projeto, e o
  padrão base foi unificado com a versão do Imob. O Dawison vai analisar
  e reescrever partes do padrão e depois reaplicar no Imob, movendo o
  que for específico de lá para `decisoes.md`.
- **Notificações no botão e na barra de tarefas — FEITO na 1.9.0**
  (Dawison, 2026-12-15): pendências em análise viram notificação —
  no botão de navegação e na barra de tarefas do Windows. Qualquer
  notificação do app (tarefas do git esperando, pendências em análise)
  deve aparecer também na barra de tarefas. Bug junto: o botão de
  navegação do git fica exibindo notificação de 0 tarefas mesmo sem
  tarefas — sem notificação, sem selo.

- **Versionamento automático com acompanhamento do usuário** (Dawison,
  2026-12-16 — anotado para depois, não implementar agora): no modo
  automático, o versionamento deve acontecer com o acompanhamento do
  usuário; a IA no máximo sugere a versão, nunca decide sozinha.
  Estudar como aplicar (quando sugerir, como o usuário aprova e o que
  fica registrado) antes de implementar.

- **Notificação de toda alteração da IA** (Dawison, 2026-12-18 —
  anotação feita de manhã e **implementada na noite do mesmo dia**,
  junto com a trava manual do contexto, por ordem dele; aguardando
  teste/aprovação, sem commit/push e sem versão decidida): toda e qualquer
  alteração executada pela IA no contexto — abrir dia, fechar dia,
  novas pendências, qualquer mudança nos arquivos — deve virar
  notificação no Windows, além de marcação no ícone da barra de
  tarefas, como as tarefas do git já fazem. Regra de distinção
  (Dawison, 2026-12-18): o que o usuário acabou de fazer na tela
  vira toast; o que a IA fizer é notificação. (Observação para a
  implementação: o Gerenciador precisa detectar a mudança nos
  arquivos de contexto — `fs.watch`, Fase 2 — e distinguir alteração
  da IA de edição feita pelo próprio usuário na tela.)

- **Trava cegava a leitura do próprio Gerenciador — CORRIGIDO em
  2026-12-29** (bug real, Dawison travou o Imob, trocou de projeto
  e não conseguiu voltar nem destravar): a negação era aplicada
  com `icacls /deny ...:(W,D,DC,WA)`, e o icacls soma
  **Synchronize** à máscara; toda abertura de arquivo pede
  Synchronize, inclusive para ler, então o app sem elevação não
  lia, não listava e não vigiava o contexto travado. Processo
  elevado (SSH do Hex, Byte) fura a negação e mascarava o defeito
  — teste de trava tem que ser sem elevação. Correção em
  `nucleo/trava-contexto.js`: negação via PowerShell em lote, um
  processo para todos os alvos, máscara exata de escrita/apagar
  (WriteData, AppendData, WriteExtendedAttributes,
  WriteAttributes, Delete, DeleteSubdirectoriesAndFiles), sem
  Synchronize/ReadControl; remove a negação anterior no mesmo
  Set-Acl (migra a máscara antiga ao reaplicar). Degradação por
  alvo sem dono continua igual (`semNegacao`). Validado sem
  elevação em projeto descartável: travado lê/lista/vigia e
  barra escrever/criar/apagar; destrava e volta a escrever.
  Testes 219/219 na máquina do Dawison. Sem commit/push —
  aguardando o teste dele no app (fechar e reabrir para carregar
  o código novo) e a decisão de versão.
