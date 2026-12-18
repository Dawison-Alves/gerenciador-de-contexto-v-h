# Pendências

> Registro único de pendências do projeto: aqui fica o índice; detalhe no
> arquivo dono (ponteiro). Transições, contagem e captura de anotações:
> `AGENTS.md` ("Pendências — ID, prioridade e status").

```yaml
ultimo_id: P-000
```

## Regras

- `P-###` nunca muda e nunca é reutilizado. `ultimo_id` incrementa a cada
  nova pendência; reabrir usa o mesmo ID.
- `Pri` é mutável; maior = mais urgente.
- Status: `pendente` · `parcial` · `analise` · `concluido` · `descartado`
  (`analise` = o usuário precisa verificar; pode ter vários motivos).
- Quem pode marcar cada status, contagem de ativas, destino de concluída e
  registro de bug/tarefa/bloqueio: `AGENTS.md`. Bug conhecido entra aqui;
  alerta recorrente também vai para `armadilhas.md` — um não substitui o
  outro.

## Resumo

- Ativas: 0

## Ativas

| ID | Pri | Status | Origem | Título | Dono (ponteiro) | Motivo | Atualizado |
|---|---:|---|---|---|---|---|---|

## Concluídas sem dono (somente após validação do usuário)

| ID | Pri | Título | Origem | Evidência/Commit | Validado em |
|---|---:|---|---|---|---|

## Descartadas (somente por decisão do usuário)

| ID | Pri | Título | Motivo | Data |
|---|---:|---|---|---|
