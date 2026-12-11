# Mapa do projeto — [NOME DO PROJETO]

> Índice do projeto. Ajuste nomes, caminhos e versões para a realidade do
> projeto. Este arquivo responde: onde está cada coisa e quem é o dono de cada
> informação. Camadas: Funcionamento (protocolo), Dados vivos, Padrões
> (defaults) e Decisões (particularidades).

## Visão geral

- **Projeto:** [NOME DO PROJETO] — [1 linha do que faz].
- **Stack/versões:** [linguagem, framework, banco e versões] — default em
  `padroes-projeto.md`; desvio ou particularidade em `decisoes.md`.
- **Áreas:** [ex.: pública, administrativa] — detalhe abaixo.
- **Ponto de partida:** [ex.: projeto existente / projeto novo em branco]. Instalação não faz parte deste contexto.
- Dono dos fatos e escolhas: `decisoes.md`. Dono dos defaults:
  `padroes-projeto.md`.

## Onde está cada coisa

- Código principal: [caminho]
- Entrada HTTP / ponto de entrada: [caminho]
- Controladores / lógica: [caminho]
- Modelos/entidades: [caminho]
- Views/UI: [caminho]
- CSS: [caminho]
- JS: [caminho]
- Dados: [caminho e formato — detalhe em `decisoes.md`]
- Testes: [caminho e como rodar]
- Versões: `CHANGELOG.md` na raiz do projeto — nasce na primeira versão a
  registrar (não vem na instalação); cada versão ganha uma entrada nele.
- Docs: `contexto/` — este mapa, `estado-atual.md`, `pendencias.md`, `telas/`,
  `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `log.md`,
  `ferramentas/`, `arquivo/` (histórico morto, não ler).

## Como executar

- Dev: [comando]
- Testes: [comando]
- Sem repositório git na pasta: avisar o usuário e não inventar commit,
  tag ou push; seguir o trabalho sem git até ele inicializar o repositório.
- Requisitos: [versões]; Node é opcional, só para o script de sincronia
  (há conferência manual sem Node).

## Dono de cada informação

| Fato | Dono |
|---|---|
| default técnico fixo e como aplicar (imutável) | `padroes-projeto.md` |
| decisão particular deste projeto (exceção ou adição ao padrão) | `decisoes.md` |
| como algo quebra (sintoma → causa → ação) | `armadilhas.md` |
| como a tela/feature funciona hoje | `telas/<tela>.md` |
| onde estamos agora (snapshot curto, próximo passo) | `estado-atual.md` (não backlog) |
| anotações manuais (ideias brutas do usuário) | `estado-atual.md` § Anotações manuais |
| registro, ID, prioridade e status das pendências | `pendencias.md` (registro único) |
| quando mudou e por quê | `log.md` |
| o que mudou em cada versão | `CHANGELOG.md` (raiz; criado na primeira versão) |

Fora do dono, só ponteiro de 1 linha. **Nunca repetir a mesma frase em 2
arquivos**: quando um muda, o outro passa a mentir.

`[DEFINIR]`/placeholder só pode existir enquanto a informação não for
confirmável; ao confirmar, preencher o dono.

**Fonte única de verdade é o código.** A doc guarda intenção, história e
armadilha — não substitui abrir o arquivo antes de alterar.

## Regras que não podem ser esquecidas

- Uma linha por regra, sempre com ponteiro para o dono. Ex.: `[regra crítica — decisoes.md]`.
- Não repetir aqui a regra completa: ela passa a mentir quando o dono muda.
- Depois do primeiro preenchimento, registrar aqui as regras críticas reais.

## Leitura no início de sessão

Ignorar na varredura de arquivos alterados: `node_modules/`, `vendor/`,
`dist/`, `build/`, `coverage/`, `.git/` e `contexto/` (pastas geradas ou de
dependência; outra pasta gerada do projeto entra nesta lista ao ser criada).
A base da varredura é `ultima_atualizacao`; se for `null`, não há o que comparar.

## Ao mudar de assunto

Abra sessão nova. Sessão longa é o maior consumo de tokens.
