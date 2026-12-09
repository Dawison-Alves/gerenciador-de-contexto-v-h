# Pendências

> Registro único de pendências do projeto. ID nunca muda; prioridade muda.
> `analise` significa: o usuário precisa verificar (pode ter vários motivos).
> O agente **nunca** marca `concluido` ou `descartado`.
> Detalhe da pendência fica no arquivo dono; aqui fica o índice.

```yaml
ultimo_id: P-000
```

## Regras

- `P-###` nunca muda. `ultimo_id` incrementa a cada nova pendência.
- Reabrir uma pendência usa o mesmo ID.
- `Pri` é mutável; maior = mais urgente.
- Status: `pendente` · `parcial` · `analise` · `concluido` · `descartado`.
- O agente pode marcar `pendente`, `parcial` ou `analise`.
- O agente nunca marca `concluido` ou `descartado`.
- Contagem: um único número "Ativas", somando `pendente` + `parcial` +
  `analise`. Concluídas e descartadas não entram.
- Origem `anotacao` tem prioridade de análise (não necessariamente de execução).
- Concluída com dono vai para o histórico do dono; sem dono fica na seção
  Concluídas.
- Pendência confirmada como decisão sai daqui e vira decisão em `decisoes.md`.
- Nada é apagado sem destino.
- Transições e captura de anotações: `AGENTS.md`.
- Todo bug/tarefa/bloqueio conhecido entra aqui (ou vira armadilha). Não fica
  solto em `estado-atual.md`.

## Resumo

- Ativas: 0

## Ativas

| ID | Pri | Status | Origem | Título | Dono (ponteiro) | Motivo | Atualizado |
|---|---:|---|---|---|---|---|---|
| | | | | | | | |

## Concluídas sem dono (somente após validação do usuário)

| ID | Pri | Título | Origem | Evidência/Commit | Validado em |
|---|---:|---|---|---|---|
| | | | | | |

## Descartadas (somente por decisão do usuário)

| ID | Pri | Título | Motivo | Data |
|---|---:|---|---|---|
| | | | | |
