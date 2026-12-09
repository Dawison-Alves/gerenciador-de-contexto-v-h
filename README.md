# Gerenciador de Contexto v-h

App desktop que lê o contexto de um projeto (arquivos `.md` em `contexto/`)
e permite **gerenciar** esse contexto sem gastar tokens do agente: ver
pendências, estado, log, decisões, armadilhas, telas, padrões e mapa — e
alterar o que é do humano alterar. É um **app portátil** em Electron, sem
navegador, sem servidor e sem instalação.

**Versão atual:** 1.2.0

A v-h deriva da versão 0.13.0 e do formato de contexto **vh-2** (testado em
`~/workspace/teste-sistema-contexto/`, relatório `RELATORIO-V2.md` §7: nenhuma
função do contexto original foi perdida).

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
- **Instalar um contexto limpo (vh-2)** num projeto novo, a partir do template
  em `modelo-contexto/` — nunca sobrescreve um contexto existente.
- **Instalar o guia de projeto vazio** (`Instalacaoambiente.md`).
- **Projetos salvos**: guarda os projetos que você usa em `dados/projetos.json`
  para abrir de novo sem procurar a pasta.
- Lê o contexto completo: `pendencias.md`, `estado-atual.md`, `log.md`,
  `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md` e `telas/`.

## Rodar o app

1. Copie a pasta `dist\win-unpacked` inteira (ou use o release).
2. Execute `Gerenciador de Contexto v-h.exe`.
3. Escolha a pasta do projeto — a raiz com `contexto/` ou a própria pasta do
   contexto.

Não instala nada. As preferências e os projetos salvos ficam em `dados/`, ao
lado do executável.

## Desenvolver

```powershell
npm install
npm start
```

Testes e build:

```powershell
npm test                # leitor + gravador + nucleo-vh
npm run smoke           # abre o app, testa o IPC e fecha
npm run dist            # pasta portátil em dist\win-unpacked
npm run dist:portable   # um .exe único (extrai para o TEMP ao abrir)
```

> `npm install` é passo de quem desenvolve: as dependências não estão no
> repositório.

## Gerar o executável em um clique

No Windows, duplo clique em **`build.bat`** (na raiz do repo). Ele verifica
se o Node.js está instalado, instala as dependências (`npm install`), roda os
testes (`npm test` — se algum falhar, o `.exe` não é gerado) e gera o
executável portátil em `dist\GerenciadorDeContextoVH-portatil-<versão>.exe`,
mostrando cada etapa numerada (`[1/4]`–`[4/4]`). Se alguma etapa falhar, o
script para com a mensagem de erro na tela. O progresso real vem dos logs do
npm e do electron-builder; não há porcentagem inventada.

## Instalar um contexto limpo num projeto novo

1. Abra o app e vá na aba **Instalar**.
2. Escolha a pasta destino (a raiz do projeto novo, vazia ou sem `contexto/`).
3. Clique em **Instalar contexto limpo (vh-2)**. O app copia `modelo-contexto/`
   para `<destino>/contexto/` e o `AGENTS.md` do modelo para a raiz.
4. Se já existir `contexto/pendencias.md` no destino, a instalação é recusada
   — nada é sobrescrito.
5. Opcional: **Instalar guia de projeto vazio** copia `Instalacaoambiente.md`
   para a raiz do destino.

O template instalado é o formato vh-2 em branco: `AGENTS.md` com as regras do
contexto, `contexto/` com mapa, estado, pendências, log, decisões, armadilhas,
padrões, modelo de tela, ferramenta de sincronia e pasta de arquivo. Preencha
os `[DEFINIR]` do `mapa.md` e os padrões genéricos em `padroes-projeto.md`
conforme o projeto.

## Projetos salvos

Na aba **Projetos** você vê os projetos guardados, abre um deles, remove da
lista ou adiciona o projeto atual. A lista vive em `dados/projetos.json`, ao
lado do executável; apagar o arquivo só limpa a lista, não apaga os projetos.

## Os três sistemas do repositório

Este repositório reúne três sistemas independentes:

- **Gerenciador de Contexto v-h** — este app (raiz: `electron/`, `nucleo/`,
  `tela/`, `modelo-contexto/`).
- **Contexto** — modelo instalado nos projetos (`modelo-contexto/`).
- **Instalador de ambiente** — guia dos projetos
  (`guia-projeto-vazio/Instalacaoambiente.md`).

O guia de projeto vazio vive em `guia-projeto-vazio/` e o modelo em
`modelo-contexto/`.

## Documentação

- **`AGENTS.md`** — instruções e regras do agente.
- **`documentacao.md`** — arquitetura, contrato dos `.md`, interface, build,
  testes, limites, histórico de versões e próximo passo.

## Licença

MIT — ver `LICENSE` (© 2026 Dawison Alves).
