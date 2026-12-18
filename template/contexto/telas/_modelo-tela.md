---
tela: [Nome da tela/feature]
rota: /[rota]
status: em-planejamento   # em-planejamento | em-andamento | funcional | depreciada
doc_revisada_em: YYYY-MM-DD   # data da doc; distinta de `ultima_atualizacao` (estado global)
arquivos:
  - caminho/do/arquivo.ext
dependencias:
  - [Model/Service/Componente]
---

# [Nome da tela/feature]

## Objetivo

[O que esta tela/feature resolve, em 1-2 linhas.]

## Como funciona

- [Fluxo principal]
- [Estados importantes]
- [Componentes/arquivos principais e papel de cada um]

## Regras

- [Regra específica da tela. Se for permanente/reutilizável, colocar em
  `../decisoes.md` ou `../padroes-projeto.md` e deixar só ponteiro aqui.]

## Pendências

- [P-### — só ponteiro; registro, status e motivo em `../pendencias.md`]

## Histórico curto

- YYYY-MM-DD: [mudança relevante desta tela e motivo curto; rastro geral no
  `../log.md`].
