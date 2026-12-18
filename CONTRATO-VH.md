# CONTRATO v-h — interfaces entre as partes (não apagar)

Repositório de trabalho: `~/workspace/gerenciador-contexto-v-h/` (base 0.13 copiada; NÃO tocar o repo original nem `~/workspace/teste-sistema-contexto/`).

## Regras para todos
- Português em nomes, funções, UI e docs. Sem framework de UI, bundler, Tailwind, CDN.
- Todo texto vindo dos .md entra via `textContent`, nunca `innerHTML`.
- `nucleo/leitor.js` é puro e SOMENTE LEITURA. `nucleo/gravador.js` é o ÚNICO que escreve em arquivos de contexto (gravação atômica + detecção de alteração externa por hash, como o `alterarStatus` existente).
- Nada de telemetria/rede. Electron: contextIsolation, sandbox, nodeIntegration false, CSP restritiva.
- Nunca marcar `concluido`/`descartado` pelo agente — só o humano, com confirmação. Nunca apagar nada sem destino.
- Não commitar `node_modules/`, `dist/`, `dados/`, segredos, `.env`.

## nucleo/leitor.js — acrescentar (manter tudo o que existe)
- `lerDecisoes(caminho)` → `[{id:'D1'|null, texto, secao, altera}]` — bullets `- D1: ...` / `- P-XXX (proposta...)`; propostas vão com `proposta:true`.
- `lerArmadilhas(caminho)` → `[{texto, secao}]` — bullets não vazios.
- `lerLog(caminho)` → `{entradas:[{data, texto, raw}], total}` — linhas `- **AAAA-MM-DD HH:MM** — ...`.
- `lerPadroes(caminho)` → `{texto, secoes:[{titulo, linhas}]}` — títulos `##`.
- `lerTelas(pastaContexto)` → `[{nome, arquivo, yaml:{tela,rota,status,doc_revisada_em}, corpo}]` — lê `telas/*.md` exceto `_modelo-tela.md`; yaml = bloco `---` do topo.
- `lerMapa(caminho)` → `{texto, dono:[{fato, dono}]}` — tabela `| Fato | Dono |`.
- `lerContextoCompleto(contextoDir)` → `{raiz, contexto, estado, pendencias, decisoes, armadilhas, log, padroes, telas, mapa, revisoes:{pendencias, estado, log}}` — usa as funções existentes para estado/pendencias.

## nucleo/gravador.js — acrescentar (manter `alterarStatus` e `revisao`)
- `adicionarEntradaLog(contextoDir, texto)` — insere no topo do log (`- **<agora America/Fortaleza>** — <texto>`); se chegar a 15 entradas, move as 5 mais antigas para `arquivo/log-AAAA-MM.md` (cria o arquivo com cabeçalho). Retorna `{total, rotacionado}`. Usa `escreverAtomico`.
- `criarPendencia(contextoDir, {titulo, motivo, pri, origem, dono})` — próximo ID a partir de `ultimo_id` (+1), insere linha na tabela `## Ativas`, atualiza `ultimo_id` e `- Ativas: N`. Retorna o ID.
- `editarPendencia(contextoDir, id, {titulo, motivo, pri, status})` — edita só as células dadas na linha da seção Ativas; status segue as mesmas regras de `alterarStatus` (concluido/descartado só com `confirmacaoHumana:true` explícito; sem isso, recusar).
- `adicionarAnotacao(contextoDir, texto)` — anexa `- <texto>` ao bloco `## Anotações manuais` de `estado-atual.md` (antes da linha de traços que fecha o bloco).
- `capturarAnotacoes(contextoDir)` — para cada anotação sem ID: prefixa `P-###` na linha (sem alterar texto/ordem) e cria a pendência correspondente em `pendencias.md` (Origem `estado-atual.md § Anotações manuais`, motivo = texto). Se a anotação sumiu, a pendência de origem `anotacao` vai para `analise` + entrada no log. Retorna `{criadas:[ids], paraAnalise:[ids]}`.
- `adicionarDecisao(contextoDir, texto, secao)` — anexa `- D<prox>: <texto>` na seção dada de `decisoes.md` (próximo D = maior D existente + 1); propostas vão para `## Propostas não aprovadas` com `proposta:true`.
- `adicionarArmadilha(contextoDir, texto, secao)` — anexa bullet na seção dada de `armadilhas.md`.
- `editarStatusTela(contextoDir, arquivoTela, status)` — troca só o campo `status:` no frontmatter yaml da tela.
- Todas as funções de escrita recebem e conferem `revisaoEsperada` (hash) quando o arquivo já foi lido, como `alterarStatus` faz.

## nucleo/projetos.js (novo)
- `carregarProjetos(dadosDir)` → `{projetos:[{nome, caminho, ultimoAcesso}], ultimo}` — lê `dados/projetos.json`; arquivo ausente → lista vazia.
- `salvarProjetos(dadosDir, lista)` — gravação atômica.
- `adicionarProjeto(dadosDir, nome, caminho)` / `removerProjeto(dadosDir, caminho)` / `tocarProjeto(dadosDir, caminho)` (atualiza ultimoAcesso e ultimo).

## nucleo/modelo.js (novo)
- `instalarContexto(destinoRaiz, {modoAgente, padrao, pastaModelo})` — puxa tudo do template completo `template/` (v-o: `AGENTS-manual.md`, `AGENTS-automatico.md`, `contexto/` inteiro e `biblioteca-padroes/`) com filtro: `AGENTS-<modo>.md` vira `<destino>/AGENTS.md`, variantes e biblioteca nunca vão para o destino, automático não instala a fila e o mapa sai sem resíduo dela; recusa se já existir `contexto/pendencias.md` e, no automático, se a fila pré-existente tiver tarefas (não sobrescrever, não tocar em nada). Retorna `{contexto, padrao, modoAgente}`.
- `instalarGuia(destinoRaiz)` — copia `guia-projeto-vazio/Instalacaoambiente.md` para `<destino>/Instalacaoambiente.md`; recusa se já existir. Retorna o caminho.
- `modeloExiste()` → boolean (pasta `template/` presente).

## IPC (electron/main.js + preload.js) — nomes exatos
`painel:ler` e `painel:alterarStatus` (existentes, manter), mais:
`painel:lerCompleto`, `painel:projetos`, `painel:salvarProjeto`, `painel:removerProjeto`,
`painel:instalarContexto`, `painel:instalarGuia`,
`painel:adicionarLog`, `painel:criarPendencia`, `painel:editarPendencia`,
`painel:adicionarAnotacao`, `painel:capturarAnotacoes`,
`painel:adicionarDecisao`, `painel:adicionarArmadilha`, `painel:editarStatusTela`.
Todos retornam `{ok:true, dados}` ou `{ok:false, erro}`. Textos de entrada limitados a 4096 chars (como `texto()` já faz).

## tela/painel.js — abas
Pendências (existente, manter) | Estado e Log | Decisões | Armadilhas | Telas | Padrões e Mapa | Projetos | Instalar.
- Projetos: lista de projetos salvos (da pasta `dados/` via IPC), abrir, remover, adicionar o projeto atual.
- Instalar: escolher pasta destino, botão "Instalar contexto limpo (v-o)" e "Instalar guia de projeto vazio", mostra resultado/erro.
- Formulários simples (prompt/confirm do navegador são aceitáveis; sem libs). Concluído/descartado sempre com `window.confirm`.

## Testes
`testes/leitor.test.js` e `testes/gravador.test.js` existentes devem continuar passando; acrescentar `testes/nucleo-vh.test.js` cobrindo as funções novas, com fixture autocontida em `testes/fixture-veiculo.js` (montada a partir do template `template/` do próprio repo — nenhum teste depende de arquivo fora do repositório).
`npm test` = todos os testes. `node --check` em todos os .js.
