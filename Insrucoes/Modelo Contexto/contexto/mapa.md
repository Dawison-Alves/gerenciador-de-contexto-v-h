# Mapa do projeto — Laravel + Filament

> Índice do projeto. Ajuste nomes, caminhos e versões para a realidade do
> projeto. Este arquivo responde: onde está cada coisa e quem é o dono de cada
> informação. Camadas: Funcionamento (protocolo), Dados vivos, Padrões
> (defaults) e Decisões (particularidades).

## Visão geral

- **Projeto:** `[NOME DO PROJETO]` — `[1 linha do que faz]`.
- **Stack/versões:** Laravel + Filament · PHP `[versão]` · banco `[versão]` ·
  ambiente local `[Laragon/Docker/outro]` — detalhe em `decisoes.md`.
- **Áreas/painéis:** `[ex.: admin, lojista, pública]` — detalhe abaixo.
- **Ponto de partida:** Laravel + Filament (sem Vite) já instalados; o contexto
  começa na página em branco. Instalação não faz parte deste contexto.
- Dono dos fatos e escolhas: `decisoes.md`. Dono dos defaults:
  `padroes-projeto.md`.

## Onde está cada coisa

- Código principal: `app/`
- Rotas/entrada HTTP: `routes/web.php`, `routes/api.php`, `routes/console.php`
- Painéis Filament: uma linha por painel (path, guard e provider). Detalhe na
  seção **Painéis** abaixo.
- Resources/Pages/Widgets: `app/Filament/{Painel}/**`
- Models/entidades: `app/Models/`
- Observers/events/policies: `[caminho]`
- Migrations/schema: `database/migrations/`
- Seeders/factories: `database/seeders/`, `database/factories/`
- Views/UI: `resources/views/`
- Componentes reutilizáveis: `resources/views/components/`
- CSS: `public/css/`
- JS: `public/js/`
- Config/ambiente: `config/`, `.env.example`
- Storage/uploads: discos em `config/filesystems.php`; link em
  `public/storage`
- Testes: `tests/`
- Docs: `contexto/` — este mapa, `estado-atual.md`, `pendencias.md`, `telas/`,
  `decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `log.md`,
  `ferramentas/`, `arquivo/` (histórico morto, não ler).

## Painéis

| Painel | Path | Guard | Provider |
|---|---|---|---|
| `[id]` | `[/path]` | `[guard]` | `app/Providers/Filament/[Provider].php` |

## Como executar

- Dev: `[ex.: php artisan serve / host do Laragon]`
- Testes: `[ex.: php artisan test]`
- Migrations: `[ex.: php artisan migrate]`
- Requisitos: `[PHP x, banco]`; Node é opcional, só para o script de sincronia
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

Ignorar na varredura de arquivos alterados: `[vendor/, node_modules/, dist/,
build/, storage/, bootstrap/cache/, public/build/, .git/, contexto/, ...]`.
A base da varredura é `ultima_atualizacao`; se for `null`, não há o que comparar.

## Ao mudar de assunto

Abra sessão nova. Sessão longa é o maior consumo de tokens.
