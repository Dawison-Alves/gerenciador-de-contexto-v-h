# Gerenciador de Contexto v-h

App desktop que lê o contexto de um projeto (arquivos `.md` em `contexto/`)
e permite **gerenciar** esse contexto sem gastar tokens do agente: ver
pendências, estado, log, decisões, armadilhas, telas, padrões e mapa — e
alterar o que é do humano alterar. É um app desktop em Electron, sem
navegador e sem servidor. O formato é o **instalável** (`setup.exe`,
com atalho no menu Iniciar e atualização automática).

**Versão atual:** 1.10.0

A v-h deriva da versão 0.13.0 e do formato de contexto **vh-2** (testado em
`~/workspace/teste-sistema-contexto/`, relatório `RELATORIO-V2.md` §7: nenhuma
função do contexto original foi perdida). A versão atual do contexto é a
**v-o** (obediente), no template completo `template/`.

## O que ele faz

- Mostra as pendências por status, prioridade, origem e seção, com filtros e
  contadores.
- **Alterar status** de pendência (Ativas), com gravação atômica e aviso de
  alteração externa. `concluido`/`descartado` só com confirmação do usuário.
- **Criar e editar pendências**, e capturar anotações manuais de
  `estado-atual.md` como pendências.
- **Adicionar entradas ao log** (com rotação automática: 15 entradas, as 5
  mais antigas vão para `arquivo/log-AAAA-MM.md`).
- **Adicionar decisões, armadilhas e anotações**; editar o status de telas
  (`telas/*.md`).
- **Instalar um contexto limpo (v-o)** num projeto novo, a partir do template
  completo em `template/` (os dois AGENTS, o contexto inteiro e a
  biblioteca de padrões dentro dele) — nunca sobrescreve um contexto
  existente. O AGENTS do modo escolhido vira o `AGENTS.md` do projeto e o
  padrão base da biblioteca (**"Laravel sem Vite - Tailwind"**) vai para o
  `padroes-projeto.md`, com a tag de identificação.
- **Instalar o guia de projeto vazio** (`Instalacaoambiente.md`).
- **Projetos salvos**: a pasta carregada já é salva como projeto em
  `dados/projetos.json` (formato versionado, `versao: 1`) e aparece na
  lista de projetos da barra lateral — clicar abre o projeto e o conteúdo
  carrega sozinho.
- **Temas com variação clara e escura**: cada tema tem as duas variações; o
  tema escolhido é salvo em `dados/preferencias.json` (sobrevive a
  reinícios e atualizações) e no `localStorage` como fallback.
- **Painéis de contagem clicáveis**: na aba Pendências, clicar num painel
  de contagem filtra a lista por aquele tipo — não há mais botões de
  filtro separados.
- **Modais ancorados**: botões no meio da tela abrem uma caixinha discreta
  perto do botão; ações da barra do topo abrem o modal centralizado. Todos
  os avisos chegam por toast (um pouco abaixo do centro); nenhum aviso
  fica fixo no topo da página.
- **Renomear seção**: a seção de `decisoes.md`, `armadilhas.md` ou de um
  padrão só é renomeada (título); a edição é item a item, na tela — o
  modal antigo de edição da seção inteira foi removido.
- **Biblioteca de padrões**: guarda padrões de projeto em
  `template/contexto/biblioteca-padroes/` (um `.md` por padrão, dentro do
  template) e aplica um deles ao `padroes-projeto.md` de um projeto, com
  confirmação e aviso se o `decisoes.md` referencia `padroes-projeto.md §N`.
  O padrão base, **"Laravel sem Vite - Tailwind"**, já vem na biblioteca do
  template — sem semeadura, a biblioteca nunca começa vazia.
- **Sobre** (barra superior): mostra a versão e o log de alterações. A
  atualização automática fica no **Sobre**, com o botão
  **Verificar atualizações** (só funciona no app instalado).
- Lê o contexto completo: `pendencias.md`, `estado-atual.md`, `log.md`,
  `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md` e `telas/`.
- **Área do git** (1.7.0): fila de tarefas preparadas pelo agente no
  checkpoint (`contexto/fila-git.md`), terminal embutido, árvore de comandos
  com variações, comandos salvos e painel de versionamento SemVer — quem
  commita, dá push, taggeia e publica é você, pelo Gerenciador, no modo
  Manual do agente. Selo na aba e na barra de tarefas
  avisa tarefa esperando, sem toast.
- **Configuração do projeto** (1.7.0): tipo de projeto por arquivo de
  pré-configuração (`preconfiguracoes/` — Laravel, Electron, Unity, Android
  Studio, Genérico; tipo novo é arquivo novo), estágio do produto
  (pré-alfa/alfa/beta/estável). Na configuração do agente, o **Modo do
  agente** é a primeira opção: Automático (padrão — o agente commita e
  dá push direto e não existe fila do git) ou Manual (ele prepara as
  tarefas na fila e você executa pelo Gerenciador). A configuração
  adapta o contexto inteiro a ela — Permissões e checkpoint do AGENTS
  conforme o modo, sem seção separada, mapa e fila — sempre com modal
  de aviso listando o que será criado, apagado e editado.
- **UI por função** (1.8.0): gerenciamento do contexto na barra lateral
  (Projetos em lista, Pendências, Estado e Log, Padrões, Decisões,
  Armadilhas, Telas, Mapa, Git); configuração do Gerenciador na barra
  superior (Instalar, Tema, Configurações, Sobre), com ícones.
- **Configurações do agente**: na tela de configurações, só três seções —
  **Modo do agente**, **Perfil** e **Comandos** (comandos e protocolos são
  uma coisa só). Perfil e Comandos são editáveis manualmente (renomear
  comandos, comando novo, nova sessão, texto dos comandos); Permissões só
  muda pelo modo e o Funcionamento do contexto o Gerenciador não altera —
  os dois nem aparecem na tela. A configuração padrão é a de hoje — nada
  muda sem editar e clicar em **Aplicar mudanças**, com modal de aviso
  mostrando o diff antes de gravar. Adicionar projeto é um modal menor
  (nome, pasta, tipo) e cai direto nas configurações. O Gerenciador nunca
  cria nem altera o `AGENTS.md` ao abrir ou adicionar um projeto: o AGENTS
  entra inteiro na instalação do contexto.

## Rodar o app

**Instalado (recomendado):** baixe o `GerenciadorDeContextoVH-setup-<versão>.exe`
da aba Releases do GitHub, instale (escolha a pasta; o atalho vai para o menu
Iniciar) e abra o app. As atualizações chegam pelo **Sobre** — não é
preciso baixar nada na mão. As preferências e os projetos salvos ficam em
`%APPDATA%\Gerenciador de Contexto`.

Depois, o passo seguinte é o mesmo:

1. Escolha a pasta do projeto — a raiz com `contexto/` ou a própria pasta do
   contexto.

## Desenvolver

```powershell
npm install
npm start
```

Testes e build:

```powershell
npm test                # leitor + gravador + nucleo-vh
npm run smoke           # abre o app, testa o IPC e fecha
npm run dist            # pasta desempacotada em dist\win-unpacked (desenvolvimento / smoke tests)
npm run dist:instalador # instalador setup.exe (NSIS) + latest.yml
```

> `npm install` é passo de quem desenvolve: as dependências não estão no
> repositório.

## Gerar o executável em um clique

No Windows, duplo clique em **`build.bat`** (na raiz do repo). Ele verifica
se o Node.js está instalado, instala as dependências (`npm install`), roda os
testes (`npm test` — se algum falhar, o instalador não é gerado) e gera o
instalador em `dist\GerenciadorDeContextoVH-setup-<versão>.exe`,
mostrando cada etapa numerada (`[1/4]`–`[4/4]`). Se alguma etapa falhar, o
script para com a mensagem de erro na tela. O progresso real vem dos logs do
npm e do electron-builder; não há porcentagem inventada.

## Instalador e atualização automática

O formato de uso é o **instalador NSIS** (`GerenciadorDeContextoVH-setup-<versão>.exe`):
instala no PC, cria atalho no menu Iniciar e desinstalador.

A **aba Sobre** do app mostra a versão instalada, o log de alterações
(`CHANGELOG.md`) e o botão **Verificar atualizações**. Ele consulta a latest
release do GitHub, baixa a versão nova (com progresso) e, com o botão
**Instalar atualização e reiniciar**, fecha o app e instala. Não precisa de
`git pull`, `npm install` nem gerar `.exe` na mão.

Para publicar uma versão nova, não há upload manual de artefatos:

1. Suba o código no `main` e crie a tag `v<versão>` (ex.: `v1.4.0`) e empurre
   a tag para o GitHub.
2. O **GitHub Actions** (`.github/workflows/release.yml`) gera o instalador
   e anexa na Release da tag sozinho — `setup.exe`, `latest.yml` e `.blockmap`
   (o `latest.yml` é o que o app usa para saber que há versão nova). Leva
   alguns minutos. O repositório é público, então o Actions é gratuito.
3. Sem certificado de assinatura, o Windows mostra o aviso do SmartScreen na
   primeira instalação — uso pessoal: "executar assim mesmo".

## Instalar um contexto limpo num projeto novo

1. Abra o app e vá na aba **Instalar**.
2. Escolha a pasta destino (a raiz do projeto novo, vazia ou sem `contexto/`).
3. Clique em **Instalar contexto limpo (v-o)**. O app puxa tudo do template
   completo `template/` com filtro: o contexto vai para
   `<destino>/contexto/` e o AGENTS do modo do agente para a raiz como
   `AGENTS.md` (as variantes e a biblioteca não vão para o destino).
4. Se já existir `contexto/pendencias.md` no destino, a instalação é recusada
   — nada é sobrescrito.
5. Opcional: **Instalar guia de projeto vazio** copia `Instalacaoambiente.md`
   para a raiz do destino.

O template é completo, no formato v-o em branco: `AGENTS-manual.md` e
`AGENTS-automatico.md` com as regras do contexto por modo, `contexto/` com
mapa, estado, pendências, log, decisões, armadilhas, fila do git,
modelo de tela, ferramenta de sincronia, pasta de arquivo e
`biblioteca-padroes/` dentro de `contexto/`, no lugar do
`padroes-projeto.md` (que só nasce no aplicado, com o padrão escolhido). No projeto aplicado
só muda isto: um AGENTS só (o do modo) e sem a biblioteca; no automático, sem
a fila e com o mapa sem resíduo dela. Preencha os `[DEFINIR]` do `mapa.md` e
ajuste o padrão conforme o projeto.

## Projetos salvos

Os projetos salvos ficam no seletor no topo da sidebar: **Adicionar projeto**
abre a tela de configuração, a lixeira ao lado do seletor exclui o projeto da
lista (com confirmação) e a engrenagem na barra de cima abre a configuração
do projeto aberto. A lista vive em `dados/projetos.json` e a configuração de
cada projeto em `dados/configuracao-projetos.json`; apagar os arquivos só
limpa a lista/configuração, não apaga os projetos.

## Biblioteca de padrões

Na aba **Padrões** você guarda padrões de projeto (ex.: Laravel, PHP puro) em
`template/contexto/biblioteca-padroes/`, um arquivo `.md` por padrão, no mesmo formato do
`padroes-projeto.md`. O nome do padrão é o nome do arquivo sem `.md`. Dá para
criar, renomear, copiar, excluir e editar os itens de cada seção — e aplicar
um padrão ao `padroes-projeto.md` de um projeto (o aberto ou um salvo), com
confirmação. A aplicação registra uma entrada no `log.md` do projeto e avisa
se o `decisoes.md` referencia `padroes-projeto.md §N`, porque a troca pode
deixar esses ponteiros apontando para a seção errada.

Cada arquivo da biblioteca começa com a tag `<!-- padrão: <nome> -->` na
primeira linha. Ao aplicar, a tag vai junto para o `padroes-projeto.md` do
projeto, e o painel mostra "Padrão em uso: <nome>" na aba Padrões e na barra
do estado. Sem a tag (projetos antigos), mostra "não identificado" — o app
nunca inventa um nome.

## Os três sistemas do repositório

Este repositório reúne três sistemas independentes:

- **Gerenciador de Contexto v-h** — este app (raiz: `electron/`, `nucleo/`,
  `tela/`, `template/`).
- **Contexto** — modelo instalado nos projetos (`template/`).
- **Instalador de ambiente** — guia dos projetos
  (`guia-projeto-vazio/Instalacaoambiente.md`).

O guia de projeto vazio vive em `guia-projeto-vazio/` e o modelo em
`template/`.

## Documentação

- **`AGENTS.md`** — instruções e regras do agente.
- **`documentacao.md`** — arquitetura, contrato dos `.md`, interface, build,
  testes, limites, histórico de versões e próximo passo.

## Licença

MIT — ver `LICENSE` (© 2026 Dawison Alves).
