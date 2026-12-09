# Estado atual

```yaml
ultima_atualizacao: null   # vira data no primeiro checkpoint
dia_de_trabalho: null      # primeira vez: abrir o dia
jornada_iniciada_em: null
status_dia: null           # aberto | fechado (da jornada; o projeto não termina)
```
---------------------------------------------------------------------------------------------
## Anotações manuais

> Inbox de ideias do usuário. O agente pode inserir **apenas o prefixo `P-###`**
> na linha, em comando autorizado. Não altera o texto, não reordena, não
> remove. Se a linha desaparecer, a pendência com o mesmo ID vai para
> `analise` (nunca é excluída). Regra completa em `AGENTS.md`.

> Adicione aqui ideias/observações rápidas.

---------------------------------------------------------------------------------------------

> Snapshot curto do estado atual. **Não é backlog.**
> Não criar seção "Conhecido/a resolver" nem listar bugs/pendências aqui.
> Problema/tarefa acionável → `pendencias.md` (P-###). Alerta recorrente →
> `armadilhas.md`. Detalhe de tela → `telas/<tela>.md`. Decisão → `decisoes.md`.
> Resumo curto do último checkpoint (o quê / por quê / o que ficou pendente como
> ponteiro). O rastro curto continua no `log.md`.

## Funciona

- [Feature/tela] — resumo curto do comportamento atual.

## Pendências

- Registro único em `pendencias.md` (contagem e fila ativa). Este arquivo não
  conta, não repete contagem e não lista itens.

## Próximo passo

1. [Uma ação concreta. Se virar lista, o resto vai para `pendencias.md`.]

## Documentação

- Base por sessão: `mapa.md` + este arquivo + `pendencias.md` (resumo e fila
  ativa).
- `telas/`, `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`: só se for o assunto.
- `log.md`: só o topo (~15 entradas). `contexto/arquivo/`: não se lê.
- Checar doc × código: `node contexto/ferramentas/checar-sincronia.js`.
