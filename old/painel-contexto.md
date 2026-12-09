# Painel de contexto — documentação para o agente

> **Versão 0.1 (legada).** Documentação original da versão web em PHP,
> preservada em `old/`. A versão atual é a desktop (Electron); a documentação
> vigente fica em `documentacao.md` na raiz.
>
> Documento de referência para o agente de IA (OpenCode). Descreve o que o painel
> é, como funciona por dentro, o que ele lê, o que ele nunca faz e como alterá-lo
> com segurança. **Não é um arquivo de regras do projeto**: as regras de
> comportamento do agente continuam em `AGENTS.md`, que vence este documento em
> qualquer conflito.
>
> **Pontos centrais:**
> 1. O painel é uma **ferramenta externa**: nunca fica dentro de um projeto.
> 2. **Hoje é somente leitura. No futuro será um gerenciador do contexto**: lerá e
>    também **editará ativamente** os arquivos do contexto.
> 3. Ele também vai **instalar** o contexto em projetos novos (copiando o conteúdo
>    de um modelo para a raiz do projeto) e colar um guia de instalação de ambiente.
> 4. O projeto será **publicado no GitHub como código aberto**, para outras pessoas
>    usarem. Isso pesa nas decisões de código, segurança e conteúdo.
>
> Os itens 2, 3 e 4 estão descritos na seção 12 e **ainda não foram implementados**.

## 1. O que é

Interface web **somente leitura** que mostra, de forma visual, o estado do
sistema de contexto de um projeto: as pendências (`pendencias.md`) e o resumo da
jornada (`estado-atual.md`).

- Stack: **PHP + CSS + JS puros**. Sem framework, sem build, sem Composer, sem npm,
  sem CDN.
- Roda localmente, no servidor embutido do PHP (`php -S`).
- **É uma ferramenta externa.** Não faz parte do projeto Laravel/Filament e **nunca
  é colocada dentro de um projeto** (nem em `contexto/`, nem em `public/`, nem no
  git do projeto). Existe uma única cópia, em pasta própria do computador do
  usuário, que aponta para qualquer projeto pelo campo de pasta.
- Não substitui o agente nem os `.md`: os arquivos continuam sendo a fonte da
  verdade. **Na versão atual** o painel é só um espelho visual (somente leitura).
- **Evolução planejada:** vira um **gerenciador do contexto** (lê e edita os
  arquivos) e um **instalador** de módulos em pastas de projeto (ver seção 12).
- **Projeto aberto:** será publicado no GitHub para uso público (seção 12.8).

| Capacidade | Estado |
|---|---|
| Escolher pasta e ler `pendencias.md` + `estado-atual.md` | Implementado |
| Mostrar pendências formatadas, filtros, atualização automática | Implementado |
| Iniciar por `.bat` e encerrar pelo botão | Implementado |
| Pasta `instrucoes/` como armazenamento dos arquivos futuros | Criada pelo usuário (conteúdo não analisado aqui; ainda não faz parte do projeto real) |
| Gerenciador: editar ativamente os arquivos de contexto | **Futuro** |
| Painel de opções por pasta (detectar o que existe) | **Planejado** |
| "Colar instruções de instalação de ambiente" | **Planejado** |
| "Instalar ferramenta de contexto" (copia o conteúdo do modelo para a raiz) | **Planejado** |

### Por que existe

O sistema de contexto é baseado em texto, e a fila de pendências fica difícil de
enxergar em Markdown. O painel dá ao usuário um quadro visual (status, prioridade,
origem, filtros) **sem custo de tokens**: quem lê é o PHP, não o agente.

## 2. Regras que não podem ser quebradas

1. **Hoje: somente leitura.** Na versão atual nenhuma função grava em
   `pendencias.md`, `estado-atual.md` ou em qualquer arquivo do projeto. Não existe
   botão de "concluir", "descartar" ou "editar". **No futuro isso muda de forma
   deliberada**: o painel será gerenciador e passará a editar os arquivos (seção
   12). Até essa evolução ser autorizada e implementada, vale somente leitura.
   Quando a escrita existir, ela ficará **isolada em arquivos próprios**
   (`leitor.php` continua sem escrever).
2. **`concluido` e `descartado` são exclusivos do usuário** (regra de `AGENTS.md`).
   Hoje o painel não oferece essas transições. No futuro, como o painel é operado
   pelo usuário, ele poderá oferecê-las **como ação humana explícita (clique)**. O
   **agente** continua proibido de marcá-las, inclusive por meio do painel.
3. **Só uso local.** A API recusa qualquer acesso que não venha de `127.0.0.1` ou
   `::1`. Não publicar este painel em servidor público: ele lista pastas do
   computador.
4. **Todo texto vindo dos `.md` é inserido com `textContent`**, nunca com
   `innerHTML` (os arquivos são escritos por IA e por pessoas; tratar como não
   confiável, conforme `padroes-projeto.md` §4 e §6).
5. **Na versão atual, o único arquivo que o painel cria** é `.encerrado` (vazio), na
   pasta do próprio painel, usado pelo `.bat` para distinguir "encerrei pelo botão"
   de "caiu por erro". Ele é apagado pelo `.bat`. Nada é criado na pasta do projeto.
   (A instalação e a edição planejadas, seção 12, criarão e alterarão arquivos na
   pasta escolhida, mas só por ação explícita do usuário.)
6. **Não depender de `mbstring`.** O PHP do usuário (Laragon) estava com a extensão
   desligada e o painel quebrou com `mb_strtolower()`. Não usar funções `mb_*`.
   Evitar também depender de qualquer extensão que não seja padrão.

## 3. Estrutura de arquivos

```
painel-contexto/
├── iniciar-painel.bat   # abre o servidor e o navegador (Windows)
├── favicon.ico          # ícone (7 tamanhos: 16 a 256 px)
├── instrucoes/          # armazenamento dos arquivos futuros (seção 12.3); hoje não
│                        # faz parte do painel em funcionamento
├── index.php            # tela (HTML)
├── api.php              # endpoints JSON
├── leitor.php           # leitura e interpretação dos .md
├── css/painel.css       # estilos (claro e escuro automáticos)
├── js/painel.js         # lógica da tela
└── README.md            # instruções de uso para o usuário
```

Dono de cada responsabilidade:

| Responsabilidade | Arquivo |
|---|---|
| Interpretar Markdown (tabelas, yaml, anotações), listar pastas | `leitor.php` |
| Receber requisições, validar origem, responder JSON, encerrar servidor | `api.php` |
| Estrutura da página | `index.php` |
| Buscar na API, desenhar cards, filtros, janela de pastas | `js/painel.js` |
| Aparência | `css/painel.css` |
| Subir o servidor no Windows | `iniciar-painel.bat` |

## 4. Como usar (visão do usuário)

1. Dar dois cliques em `iniciar-painel.bat` (ou, na pasta do painel,
   `php -S localhost:8000`). O navegador abre em `http://localhost:8000`.
2. Informar a pasta no campo do topo, ou clicar em **Procurar…** e navegar. Serve a
   **raiz do projeto** (que tem `contexto/` dentro) ou a **própria pasta do
   contexto**.
3. **Carregar**. A última pasta fica lembrada no navegador.
4. Opcional: marcar **Atualizar sozinho (10 s)** enquanto o agente trabalha.
5. Encerrar: botão **Encerrar servidor**, `Ctrl+C` na janela ou fechar a janela.

## 5. Como o `iniciar-painel.bat` funciona

- Faz `cd` para a própria pasta e apaga um `.encerrado` antigo.
- Procura o PHP: primeiro `php` no PATH; se não achar, procura
  `laragon\bin\php\php-*\php.exe` em `E:`, `D:` e `C:`.
- Se não encontrar PHP, mostra mensagem e espera uma tecla.
- Abre o navegador (com 1 s de atraso) e sobe `php -S localhost:8000`.
- Quando o servidor termina: se existe `.encerrado`, sai direto; senão mostra aviso
  e espera uma tecla (para o usuário ler erros, como porta em uso).
- O arquivo deve continuar **ASCII puro com quebras CRLF**; acento ou LF no `.bat`
  quebram o `cmd` do Windows.
- Para dar ícone ao `.bat`: só por atalho (Propriedades → Alterar ícone →
  `favicon.ico`).

## 6. API (`api.php`)

Todas as respostas são JSON UTF-8 com `Cache-Control: no-store`.

### Proteções (aplicadas antes de qualquer ação)

- `REMOTE_ADDR` precisa ser `127.0.0.1` ou `::1`, senão 403.
- `Host` precisa ser `localhost`, `127.0.0.1`, `[::1]` ou terminar em `.test`
  (Laragon), senão 403.

### Ações

| Chamada | Método | O que faz |
|---|---|---|
| `?acao=listar&pasta=<caminho>` | GET | Lista subpastas. `pasta` vazia = raízes do sistema (`A:\`…`Z:\` no Windows, `/` no Linux). Cada pasta traz `temContexto`. |
| `?acao=ler&pasta=<caminho>` | GET | Resolve a pasta e devolve `estado` + `pendencias` + `lidoEm`. 404 se não achar `pendencias.md`. |
| `?acao=encerrar` | **POST** | Encerra o servidor embutido. GET retorna 405. Fora do `php -S` (`PHP_SAPI !== 'cli-server'`, ex.: Apache) retorna 400 e **não faz nada**. |

### Como o encerramento funciona

Cria `.encerrado`, responde `{"ok":true}` e dispara um processo em segundo plano
que mata o PID do servidor após ~1 s (para a resposta chegar ao navegador antes):
`taskkill /F /PID` no Windows, `kill` em Linux/macOS. No front, um erro de rede
logo após o pedido é tratado como sucesso (o servidor já caiu).

### Formato da resposta de `ler`

```json
{
  "raiz": "E:\\laragon\\www\\horifood",
  "contexto": "E:\\laragon\\www\\horifood\\contexto",
  "estado": {
    "existe": true,
    "yaml": { "ultima_atualizacao": "...", "dia_de_trabalho": "...",
              "jornada_iniciada_em": null, "status_dia": "aberto" },
    "anotacoes": [ { "id": "P-002", "texto": "..." }, { "id": null, "texto": "..." } ]
  },
  "pendencias": {
    "ativas": [ /* itens */ ], "concluidas": [], "descartadas": [],
    "contagem": { "pendente": 0, "parcial": 0, "analise": 0 },
    "ativasCalculadas": 0, "ativasDeclaradas": 0, "ultimoId": "P-000"
  },
  "lidoEm": "AAAA-MM-DD HH:MM:SS"
}
```

Cada item de pendência: `id`, `pri` (inteiro), `status`, `origem`, `titulo`,
`dono`, `motivo`, `evidencia`, `atualizado`.

## 7. O que o painel lê e como interpreta (`leitor.php`)

Lê **apenas** dois arquivos da pasta do contexto. **Não lê** `log.md`,
`decisoes.md`, `armadilhas.md`, `padroes-projeto.md`, `mapa.md`, `telas/` nem
`arquivo/`.

### 7.1 Resolução da pasta (`resolverPasta`)

Aceita a pasta informada (via `realpath`) e testa, nesta ordem, `<pasta>/contexto`
e `<pasta>`. Vale a primeira que tiver `pendencias.md`. Se nenhuma tiver, a pasta é
rejeitada.

### 7.2 `pendencias.md`

1. Percorre o arquivo e agrupa as **tabelas Markdown pelo título `##` mais
   próximo** (título normalizado: minúsculo, sem acento).
2. Cada linha vira um array associativo, com o **cabeçalho normalizado como chave**.
   `\|` dentro de célula é respeitado.
3. Seleciona as seções pelo **prefixo** do título normalizado:

   | Prefixo | Resulta em | Status atribuído |
   |---|---|---|
   | `ativas` | `ativas` | o que está na coluna Status |
   | `concluidas` | `concluidas` | fixo `concluido` |
   | `descartadas` | `descartadas` | fixo `descartado` |

4. Os campos são buscados por **prefixo do nome da coluna** (normalizado):

   | Campo | Prefixos de coluna aceitos |
   |---|---|
   | `id` | `id` |
   | `pri` | `pri` |
   | `status` | `status` |
   | `origem` | `origem` |
   | `titulo` | `titulo` |
   | `dono` | `dono` (ex.: "Dono (ponteiro)") |
   | `motivo` | `motivo` |
   | `evidencia` | `evidencia` (ex.: "Evidência/Commit") |
   | `atualizado` | `atualizado`, `validado`, `data` |

5. **Linhas sem ID no formato `P-###` são ignoradas** (a linha vazia
   `| | | |` do template não vira pendência fantasma).
6. Lê também `- Ativas: N` (regex no resumo) e `ultimo_id: P-###`.
7. Calcula `contagem` (`pendente`, `parcial`, `analise`) e
   `ativasCalculadas = soma`. A regra espelha `AGENTS.md`: **Ativas = pendente +
   parcial + analise**; concluídas e descartadas não entram.

### 7.3 `estado-atual.md`

- **Bloco yaml**: o primeiro bloco ```` ```yaml ```` do arquivo. Comentários
  (`# …`) são removidos; `null` e vazio viram `null`. Atenção: um valor que
  contenha `#` seria cortado nesse ponto.
- **Anotações manuais**: começam no título `## Anotações…` e vão até a próxima
  linha de 3 ou mais traços (`---`) ou o próximo `##`. Linhas vazias e linhas que
  começam com `>` (citações/instruções) são ignoradas; marcadores `-`/`*` são
  removidos. Se a linha começar com `P-###`, o ID é separado do texto; senão
  `id = null` (anotação ainda sem ID).

### 7.4 Normalização

`normalizar()` faz `trim`, remove acentos do português (minúsculos e maiúsculos) e
aplica `strtolower`. Existe sem `mb_*` de propósito (ver regra 6).

## 8. Interface (`js/painel.js`, `index.php`, `css/painel.css`)

### O que a tela mostra

- **Barra do estado**: dia de trabalho, status do dia, jornada iniciada, último
  checkpoint (vindos do yaml; `—` quando `null`).
- **Alerta de inconsistência**: aparece se "Ativas" declarado no resumo for
  diferente do calculado pela tabela.
- **Contadores**: Ativas, Pendente, Parcial, Em análise, Concluídas, Descartadas.
- **Filtros**: Ativas (padrão), Pendente, Parcial, Em análise, Origem: anotação,
  Concluídas, Descartadas, Todas.
- **Anotações manuais**: lista do bloco do `estado-atual.md`; as sem ID aparecem
  marcadas `[sem ID]`.
- **Cards de pendência**: ID, selo de status, `Pri N`, selo "anotação" quando a
  origem começa com `anotacao`, título, motivo, e meta (origem, dono, evidência,
  data).

### Ordenação dos cards

1. Origem `anotacao` primeiro (prioridade de análise, regra de `AGENTS.md`);
2. depois `Pri` maior;
3. depois ID em ordem natural.

### Comportamentos

- A última pasta é guardada em `localStorage` (chave `painel-contexto.pasta`) e
  recarregada ao abrir.
- **Atualizar sozinho** usa `setInterval` de 10 s chamando `carregar()`.
- **Procurar…** abre um `<dialog>` que navega com `?acao=listar`; pastas com
  contexto mostram "tem contexto"; **Usar esta pasta** preenche o campo e carrega.
- **Encerrar servidor** pede confirmação, desliga o auto-refresh, faz POST e troca a
  página por "Servidor encerrado. Pode fechar esta aba."
- Tema claro/escuro automático por `prefers-color-scheme`, com variáveis CSS na
  `:root`. Cores de status: pendente (âmbar), parcial (azul), análise (roxo),
  concluído (verde), descartado (cinza).

## 9. Contrato com o sistema de contexto

O painel depende do **formato** dos arquivos. Se o formato mudar, o painel perde
dados sem avisar. Por isso, ao alterar `pendencias.md`, `estado-atual.md` ou o
`AGENTS.md` (somente com comando explícito do usuário), manter:

- **Nomes de coluna** da tabela de pendências: `ID`, `Pri`, `Status`, `Origem`,
  `Título`, `Dono (ponteiro)`, `Motivo`, `Atualizado`. Para as outras duas
  tabelas: `Evidência/Commit`, `Validado em`, `Data`.
- **Títulos das seções**: começam com `Ativas`, `Concluídas`, `Descartadas`.
- **Status** como valor único e minúsculo: `pendente`, `parcial`, `analise`,
  `concluido`, `descartado`. Um status fora dessa lista **não entra na contagem**
  e só aparece no filtro "Todas".
- **IDs** no formato `P-###`.
- **Sem o caractere `|`** dentro de células (se inevitável, escrever `\|`).
- **Resumo** na forma `- Ativas: N`; **yaml** de `pendencias.md` com
  `ultimo_id: P-###`.
- **Bloco "Anotações manuais"** delimitado por linha de traços (`---`) abaixo dele.
- **Bloco yaml** do `estado-atual.md` em ```` ```yaml ````, uma chave por linha.

Se uma mudança de formato for desejada, ela deve vir acompanhada do ajuste em
`leitor.php` (e do teste descrito na seção 11). **Quando o painel passar a editar,
o contrato vale nos dois sentidos**: tudo que o painel gravar precisa continuar
legível pelo agente e pelo próprio leitor (mesmas colunas, mesmos status, mesmos
delimitadores).

## 10. Limites conhecidos

- Coluna renomeada ⇒ o campo aparece vazio no card (não há erro).
- `status` ou `ID` fora do padrão ⇒ pendência fora da contagem ou ignorada.
- O painel mostra só o que está nos dois arquivos; não calcula nada a partir do
  `log.md` nem do git.
- Não há autenticação: a proteção é ser local (IP e `Host`). Não há proteção
  contra requisição de outro site para `localhost` no `encerrar`; o risco é só
  derrubar o servidor local.
- Windows: o encerramento usa `taskkill` em segundo plano. Se o botão disser
  "encerrado" e a janela do `.bat` continuar aberta, é esse ponto a investigar.
- Exige **PHP 8.1 ou superior**: `api.php` usa o tipo de retorno `never` (8.1) e o
  código usa `str_starts_with`/`str_contains` (8.0). Em PHP 8.0 ou anterior, dá erro
  de sintaxe.

## 11. Como o agente deve alterar o painel

Valem as regras de `AGENTS.md`: **sem comando explícito, só explicar e mostrar o
trecho e o arquivo a alterar**; avisar antes de executar; depois explicar o que
mudou e por quê.

Convenções (alinhadas a `padroes-projeto.md`, exceto o que não se aplica a uma
ferramenta fora do Laravel):

- Nomes de arquivos, variáveis e funções **em português**.
- CSS em `css/`, JS em `js/`; **sem Vite, Tailwind, CDN ou dependências**.
- Cores e espaçamentos por variáveis CSS na `:root`; evitar `style` inline.
- Escapar sempre: `textContent`, nunca `innerHTML` com texto dos `.md`.
- Falhar de forma visível: sem `catch` vazio que esconda erro real.
- Funções de `leitor.php` permanecem **puras e somente leitura**.

### Verificação mínima antes de dizer "funciona"

```
php -l api.php && php -l leitor.php && php -l index.php
node --check js/painel.js
php -S 127.0.0.1:8765          # depois, em outro terminal:
curl "http://127.0.0.1:8765/api.php?acao=ler&pasta=<pasta com contexto>"
curl -X POST "http://127.0.0.1:8765/api.php?acao=encerrar"
```

Conferir também: pasta sem contexto ⇒ 404 com mensagem; `Host` estranho ⇒ 403;
`GET` em `encerrar` ⇒ 405; template vazio do contexto ⇒ 0 pendências sem erro;
título com `<script>` ⇒ exibido como texto.

### Ideias futuras (não implementadas)

- Painel ler o topo do `log.md` (cada entrada: `- **data hora** — o quê. Motivo: por quê.`).
  Exigiria formato rígido e fallback para mostrar a linha crua quando não casar.
- Edição ativa dos arquivos de contexto (gerenciador) e instalação de módulos:
  **futuro**, descrito na seção 12. Não implementar sem comando explícito.
- Mostrar `decisoes.md`/telas por link, sem interpretá-los.



## 12. Direção do projeto e evolução planejada

> **Estado: planejado, não implementado.** Esta seção registra a intenção do
> usuário. Só implementar com comando explícito (`AGENTS.md`), em etapas pequenas,
> e perguntando o que estiver na seção 12.9.

### 12.1 Princípio: o painel é externo

- O painel **nunca** é copiado para dentro de um projeto. Não vai em `contexto/`,
  não vai em `public/`, não entra no git do projeto, e o contexto do projeto
  (`mapa.md`, `AGENTS.md`) **não precisa saber que ele existe**.
- Há **uma única cópia** do painel no computador do usuário, em pasta própria fora
  dos projetos. Ela atende qualquer projeto: o usuário escolhe a pasta no campo e o
  painel trabalha sobre ela.
- O painel tem **repositório próprio**, separado dos projetos que ele gerencia.
- O agente que trabalha em um projeto não lê este documento, a menos que a tarefa
  seja sobre o painel.

### 12.2 Futuro: o painel como gerenciador do contexto

**Hoje** o painel só lê. **No futuro** ele será um **gerenciador do contexto**:
lerá e também **editará ativamente** os arquivos do contexto do projeto
selecionado. Isso muda a natureza da ferramenta e traz exigências próprias:

- **Edição é ação do usuário.** Cada alteração vem de uma ação humana explícita
  (clique/formulário). O painel não edita sozinho.
- **Transições `concluido` e `descartado`** passam a poder ser feitas pelo painel,
  porque quem opera é o usuário. O **agente** continua proibido de marcá-las
  (`AGENTS.md`). O painel não pode ser usado como atalho pelo agente.
- **Concorrência com o agente.** O OpenCode edita os mesmos arquivos. Para um
  não sobrescrever o outro, a escrita do painel deve: reler o arquivo logo antes de
  gravar; detectar alteração externa desde a leitura (data de modificação ou hash)
  e **recusar/avisar** em vez de sobrescrever; gravar de forma **atômica** (arquivo
  temporário + renomear); alterar **só o trecho necessário**, preservando o resto
  byte a byte (comentários, ordem, bloco "Anotações manuais").
- **Contrato do formato nos dois sentidos** (seção 9): tudo que o painel gravar
  precisa continuar legível pelo agente e por `leitor.php`.
- **Regras do `AGENTS.md` que a edição precisa respeitar**: ID `P-###` nunca muda
  nem é reutilizado e `ultimo_id` incrementa; "Ativas" é um único número
  (pendente + parcial + analise) e precisa ser recalculado ao editar; concluída
  com dono vai ao histórico do dono, sem dono vai à seção própria; nada é apagado
  sem destino; pendência que sai da fila deve ser registrada no `log.md`.
- **Escrita isolada** em arquivo(s) próprio(s) (ex.: `gravador.php`), nunca em
  `leitor.php`, para que "onde o painel escreve" seja auditável.
- **Quais arquivos serão editáveis primeiro** (só `pendencias.md`? também
  `estado-atual.md`, `decisoes.md`, `log.md`?) **não está definido** (seção 12.9).

### 12.3 A pasta `instrucoes/`

- É apenas um **espaço de armazenamento dos arquivos futuros** (por exemplo, um
  modelo de contexto genérico vazio e um guia de instalação de ambiente).
- **Hoje não faz parte do projeto real**; será importante no futuro, quando a
  instalação for implementada.
- **Os nomes dos arquivos e das pastas dentro dela não são importantes agora** e
  podem mudar. **Não codificar nomes fixos**: quando chegar a hora, o agente deve
  listar o que existe na pasta e perguntar ao usuário qual é o modelo e qual é o guia.
- O conteúdo **não foi analisado** nesta documentação.
- A direção da cópia é sempre **do painel para o projeto**, nunca o contrário.
- A pasta fica **fora de qualquer leitura de contexto** e não é exposta pela API
  para escrita.

### 12.4 Instalação de módulos em um projeto novo

Fluxo pretendido:

1. O usuário cria uma pasta no computador (o futuro projeto).
2. Abre o painel e **seleciona essa pasta** (mesmo campo de hoje).
3. O painel **detecta o que existe** e mostra um **painel de opções**:

   | Situação da pasta | Opções |
   |---|---|
   | Sem contexto instalado | **Instalar ferramenta de contexto** · **Colar instruções de instalação de ambiente** |
   | Com contexto (`pendencias.md` encontrado) | Gerenciar/ver pendências · **Colar instruções de instalação de ambiente** |

4. **Colar instruções de instalação de ambiente**: copia o arquivo de instruções
   (guardado em `instrucoes/`) para a pasta selecionada.
5. **Instalar ferramenta de contexto**: **copia o CONTEÚDO** da pasta do modelo de
   contexto **para a raiz do projeto**. **Não** se copia a pasta do modelo em si
   (nada de `Modelo Contexto/` dentro do projeto): o que está dentro dela (por
   exemplo `AGENTS.md` e `contexto/`) vai direto para a raiz. Só aparece quando
   **não existe** contexto na pasta.
6. **Se já existir um `AGENTS.md` na raiz, ele é SUBSTITUÍDO** pelo do modelo. É
   decisão do usuário. A confirmação da ação deve **avisar isso de forma explícita**
   (ex.: "O AGENTS.md existente será substituído").
7. Depois de instalar, o usuário abre o OpenCode na pasta e o agente segue o guia
   de instalação. O painel passa a mostrar as pendências do contexto instalado.

### 12.5 Regras de segurança da escrita (instalação e edição)

Obrigatórias, **não negociáveis na implementação**:

1. **Só por ação explícita** do usuário, via **POST**. Nunca em `GET`, nunca
   automático, nunca ao simplesmente carregar uma pasta.
2. **Confirmação antes de gravar**, mostrando **destino** e **lista exata** do que
   será criado ou substituído.
3. **Sobrescrita:** a única substituição autorizada hoje é a do **`AGENTS.md`** na
   instalação do contexto (item 6 da seção 12.4). Para **qualquer outro arquivo já
   existente** no destino, a política **não foi definida**: até o usuário decidir,
   **não sobrescrever** e informar o que foi ignorado.
4. **Proposta, a confirmar com o usuário:** guardar uma cópia do `AGENTS.md`
   substituído (ex.: `AGENTS.md.bak`) antes de trocá-lo, já que é destrutivo. Não
   implementar sem o usuário aprovar.
5. **Origem fixa na instalação.** O caminho de origem é sempre a pasta
   `instrucoes/` do painel, definido no servidor. **Nunca** aceitar caminho de
   origem vindo do navegador.
6. **Validar o destino** no servidor: `realpath`, ser diretório, ser gravável, e
   **recusar** raiz de disco (`C:\`, `/`), pastas do sistema, a própria pasta do
   painel e qualquer pasta dentro dela.
7. **Não seguir links simbólicos** ao copiar; copiar só arquivos e pastas comuns.
   Impedir `..` e qualquer caminho que escape da pasta escolhida.
8. **Nada é executado.** O painel só copia/edita arquivos; não roda scripts, não
   faz `git init`, não instala dependências, não faz commit.
9. **Mesmas proteções da API**: só `127.0.0.1`/`::1` e hosts permitidos. Como o
   painel passa a escrever em disco e será usado por outras pessoas (seção 12.8),
   estas proteções são ainda mais importantes: ele **nunca** pode ser exposto a
   rede.
10. **Resposta clara**: o que foi criado, o que foi substituído e o que foi ignorado.
11. Essas escritas são **ação do usuário**, não do agente. Não contradizem a REGRA
    NÚMERO 1 do `AGENTS.md`, que vale para o agente. Mesmo assim, **implementar**
    a função exige comando explícito do usuário.

### 12.6 Arquitetura prevista (proposta)

- **Toda escrita em arquivos separados**: `instalador.php` (copiar módulos) e, mais
  tarde, `gravador.php` (editar contexto). `leitor.php` fica **puro e somente
  leitura**, sem exceção.
- `leitor.php` ganha uma função de **detecção** (somente leitura): existe contexto?
  existe `AGENTS.md`? a pasta é gravável?
- `api.php` ganha ações novas, por exemplo `estadoPasta` (GET, só detecta),
  `instalar` (POST) e, no futuro, ações de edição (POST). Nomes em português,
  conforme `padroes-projeto.md` §1.
- `js/painel.js` ganha o painel de opções e a janela de confirmação com a lista de
  arquivos; texto dos arquivos continua por `textContent`.

### 12.7 Projeto aberto no GitHub: o que muda

O painel será publicado no GitHub como **código aberto**, para outras pessoas
usarem. Consequências para o agente:

- **Nada pessoal no repositório.** Hoje há exemplos com caminho pessoal
  (`E:\laragon\www\horifood`) no `placeholder` de `index.php` e no `README.md`:
  trocar por exemplo genérico antes de publicar. Nunca commitar dados de projetos
  reais (conteúdo do Horifood, pendências reais, `.env`).
- **Conteúdo de `instrucoes/` deve ser genérico**, sem dados de projeto pessoal,
  porque será público.
- **`.gitignore`** do painel deve incluir `.encerrado`.
- **Licença: decisão do usuário.** O agente não escolhe licença; perguntar.
- **Portabilidade:** o `.bat` é só para Windows; em Linux/macOS usa-se
  `php -S localhost:8000`. Um script equivalente para essas plataformas é evolução
  possível. O `.bat` procura o PHP no PATH e, como reserva, em pastas do Laragon:
  documentar isso no README para quem não usa Laragon.
- **Requisitos para quem baixar:** PHP 8.1 ou superior, sem depender de extensões
  além das padrão (ver regra 6 da seção 2). Declarar no README.
- **Segurança:** há mais gente rodando em ambientes diferentes e o painel vai
  escrever em disco. Manter as regras da seção 12.5 e avisar no README: **uso local,
  nunca expor à internet**.
- **Idioma:** a documentação está em português. Se haverá versão em outro idioma é
  decisão do usuário.
- **Contribuições (issues/PRs):** devem respeitar as seções 2 e 12.5 deste
  documento.

### 12.8 Itens que continuam valendo

- O agente de um projeto não precisa conhecer o painel (seção 12.1).
- O painel não depende do projeto: lê e escreve só na pasta escolhida pelo usuário.

### 12.9 Pontos em aberto (perguntar ao usuário antes de implementar)

- **Arquivos já existentes (exceto `AGENTS.md`)** no destino da instalação:
  sobrescrever, ignorar ou recusar a instalação inteira?
- **Pasta não vazia**: instalar mesmo assim ou exigir pasta vazia?
- **Backup do `AGENTS.md`** substituído: fazer ou não (proposta 12.5, item 4)?
- **Placeholders** do modelo (`[NOME DO PROJETO]` etc.): o painel só copia, ou
  também oferece preencher? (Hipótese: só copia; o preenchimento é do agente.)
- **Versão do modelo**: registrar de qual versão veio a cópia?
- **Gerenciador**: quais arquivos o painel edita primeiro, e como registrar no
  `log.md` o que ele alterar (a regra do `AGENTS.md` pede registrar o que sai das
  pendências)?
- **Licença** do repositório e **idioma** da documentação.
- **Qual arquivo/pasta de `instrucoes/`** é o modelo de contexto e qual é o guia de
  instalação, quando chegar a hora de implementar.

### 12.10 Verificação mínima ao implementar

Além do teste da seção 11, testar:

- pasta vazia ⇒ as duas opções aparecem; a instalação cria exatamente a lista
  mostrada, com o **conteúdo na raiz** (nenhuma pasta do modelo aninhada);
- `AGENTS.md` existente ⇒ aviso explícito na confirmação e substituição só depois
  de confirmar;
- outros arquivos existentes ⇒ tratados conforme a política decidida (por padrão,
  **não sobrescrever**);
- pasta com contexto ⇒ "Instalar ferramenta de contexto" **não aparece** (e o
  `POST` direto é recusado);
- destino inválido (raiz de disco, pasta do painel, inexistente) ⇒ recusado;
- caminho de origem enviado pelo navegador ⇒ **ignorado**;
- `GET` na ação de escrita ⇒ 405; `Host` estranho ⇒ 403;
- edição (quando existir): arquivo alterado por fora entre a leitura e a gravação
  ⇒ recusa/aviso; o resto do arquivo permanece idêntico; `P-###` e `ultimo_id`
  consistentes; contagem "Ativas" recalculada.
