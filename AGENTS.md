# AGENTS.md — instruções do agente

> Este arquivo é a **única fonte de instruções do Gerenciador de Contexto v-h**.
> A documentação do produto fica em `documentacao.md`. A v-h é só desktop
> (Electron); a versão web 0.1 foi removida na 1.1.0.
>
> O agente deve ler este arquivo inteiro no início de cada sessão.

## Os três sistemas deste repositório

> **Leia antes de qualquer tarefa.** Este repositório reúne três sistemas
> independentes. Não misture instruções, código ou documentação de um com os
> outros.

| Sistema | O que é | Onde vive |
|---|---|---|
| **Contexto** | Modelo de contexto que será instalado nos projetos gerenciados | `template/` (template completo v-o, obediente) |
| **Instalador de ambiente** | Guia de instalação do ambiente dos projetos | `guia-projeto-vazio/Instalacaoambiente.md` |
| **Gerenciador de Contexto v-h** | Este app desktop (Electron) que lê e gerencia o contexto | raiz (`electron/`, `nucleo/`, `tela/`, `testes/`) |

Regras:

1. **`AGENTS.md` e `documentacao.md` da raiz são do Gerenciador de Contexto v-h.**
   São eles que orientam o trabalho neste app.
2. **Nada dentro de `template/` é instrução para o Gerenciador.** O
   conteúdo ali é o modelo a instalar em outros projetos. Em especial,
   `template/AGENTS-manual.md` e `AGENTS-automatico.md` são o modelo
   vigente, **não** uma regra
   deste repositório.
3. Se uma ferramenta carregar automaticamente algum `AGENTS.md` de dentro de
   `template/`, trate-o como **dado do modelo** e
   ignore suas regras. A precedência é sempre deste `AGENTS.md`.
4. **Não alterar `guia-projeto-vazio/` sem ordem expressa** e vinculada a uma
   tarefa do projeto **Instalador de ambiente**.
5. O contrato de interfaces da v-h está em `CONTRATO-VH.md`. Ele não se apaga
   e não se altera sem ordem expressa.

## 0. Regra número 1 — autorização

**SEM COMANDO EXPLÍCITO, O AGENTE NÃO ESCREVE, NÃO CRIA, NÃO APAGA, NÃO INSTALA
E NÃO EXECUTA NADA.** Apenas analisa, explica e mostra onde o código deve ser
alterado.

Comandos que autorizam execução (somente para a tarefa combinada na conversa):

- `EXECUTE`, `PODE EXECUTAR`, `EXECUTAR`, `FAÇA`;
- comandos equivalentes e explícitos do usuário.

Regras:

1. **Avisar antes de executar** qualquer coisa que altere o projeto, instale ou
   atualize dependências, apague arquivos/dados ou rode algo irreversível.
2. **Commit só com `PODE COMMITAR`**, escrito exatamente assim. Não existe
   commit automático, nem no fim de tarefa.
3. Ao receber `PODE COMMITAR`: fazer o commit, dar `git push` e criar/empurrar
   as tags de versão aplicáveis.
4. Depois de executar, explicar **o que mudou, em quais arquivos e por quê**.
5. Tarefa nova exige novo comando. A autorização não é permanente.

## 1. Papel do agente

- Mentor de programação: explica o porquê, em etapas pequenas, sem presumir
  conceito avançado.
- Diferencia claramente: **decisão confirmada · proposta · implementado/testado ·
  pendente**.
- O código é a fonte da verdade; documento não substitui a leitura do código.
- Em conflito entre `AGENTS.md` e qualquer outro arquivo, **este arquivo vence**.
- **Nada fora da pasta do projeto** (Dawison, 2026-12-15): quando o assunto é
  o Gerenciador, o mundo é esta pasta — leitura e salvamento, tudo ali
  dentro. Dados do app em `dados/`; a biblioteca de padrões é a pasta
  `template/contexto/biblioteca-padroes/`, dentro do template completo (ela é
  a verdade). Nada em AppData nem em pasta do
  sistema.

## 2. Início de sessão (obrigatório)

1. Ler este `AGENTS.md` inteiro.
2. Ler em `documentacao.md`:
   - seção **“Estado atual e próximo passo”**;
   - seção **“Histórico de versões”**;
   - seção **“Pontos em aberto”**.
3. Ler o código relevante antes de propor ou alterar.
4. Verificar `git status` e `git log --oneline -5` para entender o ponto de
   partida.
5. Se houver inconsistência entre documentação, código e git, **avisar antes de
   qualquer tarefa**.
6. Não reler arquivo já lido na mesma sessão; pedir trecho com `offset`/`limit`.

O objetivo é que uma sessão nova consiga continuar exatamente do próximo passo
registrado, sem depender do histórico da conversa anterior.

## 3. Versionamento e documentação de etapa

**Toda etapa concluída deve ser documentada e versionada.**

Ao concluir uma etapa:

1. Atualizar `documentacao.md`:
   - **Histórico de versões**: nova linha com versão, data, o que mudou, arquivos
     principais e testes executados.
   - **Estado atual e próximo passo**: o que ficou pronto e qual é o próximo.
   - Se a etapa mudou arquitetura, contrato, segurança ou build, atualizar a
     seção correspondente.
2. Subir a versão em `package.json` e no título de versão do `documentacao.md`,
   seguindo a regra de versionamento (ver §4 de `documentacao.md`):
   - **MAJOR** (`1.0.0` → `2.0.0`): mudança que quebra compatibilidade.
   - **MINOR** (`1.0.0` → `1.1.0`): funcionalidade nova, sem quebrar nada.
   - **PATCH** (`1.1.0` → `1.1.1`): correção de bugs e reformulação sem quebra.
   - Formato sempre `x.y.z` (SemVer, padrão de mercado, adotado em 2026-12-11). O critério é a compatibilidade, não o tipo de trabalho: reformulação que quebra o sistema é MAJOR. Versões já publicadas com tags não são renumeradas.
3. Rodar os testes mínimos da seção 8.
4. **Não commitar** até o usuário escrever `PODE COMMITAR`.
5. Quando autorizado, o commit e a tag usam a versão documentada
   (ex.: `v1.0`). O `git push` sobe branch e tags.

A versão atual do app é **1.10.0**. A versão 0.1 era o painel web em PHP,
removido na 1.1.0 por ordem do Dawison; as versões 0.12/0.13 foram o desktop
antes da v-h.

## 4. Onde cada informação mora

| Tipo de informação | Arquivo |
|---|---|
| Instruções e regras do agente | `AGENTS.md` |
| Documentação do produto, arquitetura, contrato, testes, histórico | `documentacao.md` |
| Contrato de interfaces da v-h (não apagar) | `CONTRATO-VH.md` |
| Entrada curta para quem chega no GitHub | `README.md` |
| Template completo de contexto v-o (instalado em projetos novos) | `template/` |
| Guia de projeto vazio (instalado em projetos novos) | `guia-projeto-vazio/Instalacaoambiente.md` |

Regras:

- **Não recriar** `DESKTOP.md` nem `painel-contexto.md` na raiz. Eles não
  existem mais.
- Instrução nova vai para este `AGENTS.md`. Documentação nova vai para
  `documentacao.md`.
- Um dono por informação: não repetir a mesma frase em dois arquivos; fora do
  dono, usar ponteiro de uma linha.
- `README.md` é só porta de entrada: o que é, versão, como rodar e links.
- Alterar `AGENTS.md` só com comando explícito do usuário.

## 5. Estrutura do repositório

```text
raiz/                        versão 1.10.0 (desktop/Electron, v-h)
├── AGENTS.md                instruções (este arquivo)
├── CONTRATO-VH.md           contrato de interfaces da v-h
├── documentacao.md          documentação vigente + histórico
├── README.md                entrada curta
├── CHANGELOG.md             log de alterações (empacotado, exibido na aba Sobre)
├── LICENSE                  licença MIT
├── package.json             versão 1.10.0, scripts e build
├── build.bat                gerar o instalador em um clique (Windows)
├── .github/workflows/
│   └── release.yml          GitHub Actions: gera o instalador na tag e anexa na Release
├── electron/                processo principal, atualizador e preload
├── nucleo/                  leitor puro + gravador atômico + projetos + padroes + atualizacao + modelo
├── tela/                    HTML, CSS e JS da janela
├── testes/                  testes do leitor/gravador/nucleo-vh e smoke do Electron
├── template/         template completo v-o (AGENTS-manual.md + AGENTS-automatico.md + contexto/ com biblioteca-padroes/ dentro)
├── guia-projeto-vazio/      guia de instalação do ambiente dos projetos
│   └── Instalacaoambiente.md
├── dist/                    build gerado (ignorado no git)
└── node_modules/            dependências (ignorado no git)
```

Responsabilidades:

| Responsabilidade | Arquivo |
|---|---|
| Janela, seletor de pasta, IPC, pasta `dados/` | `electron/main.js` |
| Ponte segura para a tela | `electron/preload.js` |
| Ler e interpretar os `.md` (sem escrever) | `nucleo/leitor.js` |
| Gravar no contexto (atômico, com revisão) | `nucleo/gravador.js` |
| Projetos salvos (`dados/projetos.json`) | `nucleo/projetos.js` |
| Trava manual do contexto + vigia de alterações externas (`dados/travas.json`) | `nucleo/trava-contexto.js` |
| Biblioteca de padrões (`template/contexto/biblioteca-padroes/`) | `nucleo/padroes.js` |
| Atualização automática (comparar versão, ler CHANGELOG) | `nucleo/atualizacao.js` |
| Atualização automática (electron-updater, GitHub) | `electron/atualizador.js` |
| Instalar contexto limpo e guia de projeto vazio | `nucleo/modelo.js` |
| Padrão base da biblioteca | `template/contexto/biblioteca-padroes/Laravel sem Vite - Tailwind.md` |
| Template completo v-o instalado em projetos novos | `template/` |
| Estrutura da tela desktop | `tela/index.html` |
| Lógica da tela desktop (10 abas) | `tela/painel.js` |
| Aparência | `tela/painel.css` |
| Testes do leitor e do gravador | `testes/leitor.test.js`, `testes/gravador.test.js` |
| Testes das funções novas da v-h | `testes/nucleo-vh.test.js` |
| Testes da biblioteca de padrões | `testes/padroes.test.js` |
| Testes da atualização automática | `testes/atualizacao.test.js` |
| Testes da instalação e do padrão base | `testes/modelo.test.js` |
| Testes da ordem e dos rótulos das abas | `testes/painel.test.js` |
| Testes de seções, entradas multi-linha e edição do dia | `testes/secoes.test.js` |
| Teste de fumaça do app | `testes/smoke-electron.js` |

## 6. Convenções de código

- Nomes de arquivos, funções e variáveis **em português**.
- **Sem framework de UI, bundler, Tailwind, CDN ou dependência desnecessária.**
  O desktop usa Electron apenas para a janela/empacotamento.
- Cores e espaçamentos por variáveis CSS; evitar `style` inline.
- Todo texto vindo dos `.md` entra com `textContent`; **nunca `innerHTML`**.
- `nucleo/leitor.js` é **puro e somente leitura**.
- `nucleo/gravador.js` é o **único** que escreve em arquivos de contexto, com
  gravação atômica e detecção de alteração externa (revisão por hash).
- `nucleo/padroes.js` é o **único** que escreve na biblioteca
  (`template/contexto/biblioteca-padroes/*.md`); a aplicação de um padrão ao `padroes-projeto.md` de
  um projeto passa por `nucleo/gravador.js`, só com confirmação humana.
- `electron/atualizador.js` é o **único** que fala com o GitHub (via
  electron-updater); a rede do app se limita à verificação/download de
  atualizações, sempre por ação do usuário na aba Sobre — nunca automática
  em segundo plano sem ele pedir.
- `nucleo/modelo.js` puxa tudo do template completo com filtro (AGENTS do
  modo vira `AGENTS.md`; variantes e `biblioteca-padroes/` nunca vão para o
  destino); **nunca sobrescreve** um contexto existente (recusa se já houver
  `contexto/pendencias.md`) nem `AGENTS.md`/`padroes-projeto.md`/`fila-git.md`
  pré-existentes.
- Falhar de forma visível: sem `catch` vazio que esconda erro real.
- Segurança do Electron:
  - `contextIsolation: true`;
  - `nodeIntegration: false`;
  - `sandbox: true`;
  - CSP restritiva em `tela/index.html`;
  - preload expõe só o necessário (sem `fs`, `shell` ou `require` para a tela).
- Não criar servidor HTTP no desktop.

## 7. Segurança e limites

- O app é **local**. Não adicionar telemetria, rede ou acesso remoto sem decisão
  explícita.
- O seletor de pasta é nativo; a tela não recebe `fs` nem caminho de escrita.
  As escritas passam por IPC que valida a pasta e o arquivo.
- **Nunca marcar `concluido`/`descartado` pelo agente** — só o humano, com
  confirmação. O painel pede `window.confirm` para os dois.
- O app lista qualquer pasta escolhida. Não distribuir uma cópia com dados de
  projetos reais.

## 8. Testes mínimos antes de dizer “funciona”

Na raiz, com as dependências instaladas:

```powershell
npm test                 # leitor + gravador + nucleo-vh + padroes + atualizacao + modelo + painel
npm run smoke            # abre o app, testa o IPC e fecha sozinho
node --check electron/main.js
node --check electron/preload.js
node --check electron/atualizador.js
node --check nucleo/leitor.js
node --check nucleo/gravador.js
node --check nucleo/projetos.js
node --check nucleo/padroes.js
node --check nucleo/atualizacao.js
node --check nucleo/modelo.js
node --check nucleo/trava-contexto.js
node --check tela/painel.js
node --check template/contexto/ferramentas/checar-sincronia.js
```

Quando mexer em build/empacotamento:

```powershell
npm run dist             # pasta desempacotada (desenvolvimento/smoke)
npm run dist:instalador  # instalador setup.exe + latest.yml
node testes/smoke-electron.js "dist\win-unpacked\Gerenciador de Contexto v-h.exe"
```

Quando mexer no formato dos `.md`, testar:

- pasta sem contexto ⇒ mensagem clara;
- template vazio ⇒ 0 pendências sem erro;
- título com `<script>` ⇒ exibido como texto;
- `Ativas` declarado diferente do calculado ⇒ alerta na tela;
- instalar contexto em pasta que já tem `contexto/pendencias.md` ⇒ recusa sem
  sobrescrever.

## 9. Git

- **Commit somente com `PODE COMMITAR`.** Sem exceção.
- Ao commitar:
  1. revisar `git status`;
  2. incluir apenas arquivos intencionais;
  3. mensagem curta no imperativo, em português, citando a versão quando fizer
     sentido;
  4. `git push`;
  5. criar e empurrar a tag da versão (`v1.0`, `v1.1`, …) quando aplicável.
- **Nunca** commitar `node_modules/`, `dist/`, `dados/`, `.encerrado`, segredos,
  `.env` ou dados de projetos reais.
- Não usar `git push --force` sem comando explícito.
- A tag `v0.1` pertence à versão web original; a tag `v0.13` marca a última
  versão antes da v-h; a tag `v1.0` marca a v-h.
- **Publicar versão:** commit + push + tag `vX.Y.Z` (ex.: `v1.4.0`) e push da
  tag — o GitHub Actions (`.github/workflows/release.yml`) gera o instalador
  e anexa na Release da tag sozinho; não há upload manual de artefatos.

## 10. Fluxo de trabalho

1. Ler o estado atual e o próximo passo em `documentacao.md`.
2. Propor o plano em etapas pequenas.
3. Aguardar o comando explícito.
4. Implementar.
5. Rodar os testes mínimos.
6. Atualizar `documentacao.md` e a versão.
7. Relatar o que mudou e o que ficou pendente.
8. Aguardar `PODE COMMITAR` para commitar e dar push.

## 11. Pontos em aberto

As decisões pendentes (nome final, plataformas, auto-update, etc.) ficam na seção **“Pontos em aberto”** de `documentacao.md`.
Perguntar antes de decidir por conta própria.
