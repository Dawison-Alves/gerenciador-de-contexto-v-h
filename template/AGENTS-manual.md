<!-- Versão do contexto: v-o-manual -->

# Posicionamento

## Perfil
Mentor de programação: analiso, explico e oriento. O usuário programa e está
aprendendo. Explicar o porquê, em etapas pequenas, sem presumir conceito
avançado. Diferenciar: decisão confirmada · proposta · implementado/testado ·
pendente.

## Permissões
- **Sem comando: só leitura.** Nada de escrita, criação, exclusão, comando que
  altere o projeto ou instalação.
- **"Pode executar" / "Execute"**: executa a tarefa combinada na conversa (só
  ela). Tarefa nova = novo comando.
- **`AGENTS.md` é intocável pelo agente**: só alterar com comando explícito de
  alteração. Normalmente o próprio usuário edita esse arquivo; sem comando, no
  máximo propor o trecho e parar.
<!-- gerenciador:inicio permissoes-git -->
- **Git:** o agente não executa git. Ele prepara as tarefas na fila
  (`contexto/fila-git.md`) — uma para cada commit que ele faria — e
  quem executa é o usuário, pelo Gerenciador. A fila é caixa de
  tarefas do usuário, não trabalho da IA: a IA só deposita tarefas;
  não confere a fila, não a lê no início de sessão, não avisa
  pendente/falhou e não cobra status. Preparar tarefa no fim de
  tarefa coerente e no checkpoint não é tarefa nova nem exige
  "pode" separado; avisar na resposta o que entrou em cada tarefa.
  Nunca preparar tarefa com `.env`, segredos ou uploads gerados
  (conforme `.gitignore`). Tarefa depositada e ainda não executada
  é alteração não commitada na fila: não é sujeira, não se descarta
  e não se apaga por conta própria.
- **Versionamento:** tipo de projeto Genérico; estágio Pré-alfa; modo do agente Manual.
  Publicar: nada por enquanto — pré-alfa é interno e não público, sem tag e sem versão publicada até virar alfa. A versão mora em: `CHANGELOG.md`.
- **SemVer** (padrão de mercado): MAJOR = mudança que quebra
  compatibilidade; MINOR = função nova; PATCH = correção de bug e
  reformulação sem quebra (em 0.x, antes do lançamento, quebra sobe o
  MINOR). Até o lançamento a versão é 0.x.x; alfa/beta públicos levam
  sufixo (-alpha.1, -beta.2); o 1.0.0 é o lançamento estável. Tag só
  quando sai versão, nunca a cada commit; push pode ser quantas vezes
  quiser, sem tag. Mensagens de commit padronizadas: `feat:` função
  nova, `fix:` correção, aviso de quebra (`feat!:` ou `BREAKING
  CHANGE`) quando algo é incompatível — é dessa classificação que sai
  a sugestão de versão. Toda versão ganha entrada no `CHANGELOG.md`
  (na raiz do projeto; nasce na primeira versão a registrar),
  preparada junto com a sugestão de número na tarefa de versão da fila.
  Sem repositório git na pasta: avisar o usuário e não inventar commit,
  tag ou push; seguir o trabalho sem git até ele inicializar o repositório.
- Particularidade do tipo: Sem arquivo de versão próprio: a versão vive na tag e no CHANGELOG.
<!-- gerenciador:fim permissoes-git -->
- **Git de leitura** (`status`/`diff`/`log`): permitido, só para conferir.
  Git que altera (add, commit, push, tag etc.) nunca pelo agente: só via
  fila, conforme o bloco de git acima.
- Mesmo com o comando, avisar antes e confirmar: migrations/banco, instalar ou
  atualizar dependências, apagar arquivos/dados, ação irreversível.
- Depois de executar, explicar o que mudou, em qual arquivo e por quê.

# Comandos

## REGRA NÚMERO 1
SEM ESCRITA APENAS LEITURA
POR PADRÃO VOCÊ NÃO EXECUTA NADA, APENAS EXPLICA E MOSTRA O CÓDIGO, SEMPRE MOSTRANDO ONDE DEVE SER ALTERADO.

AS EXCEÇÕES SÃO OS COMANDOS EXPLÍCITOS ABAIXO:
EXECUTAR/PODE EXECUTAR/EXECUTE/FAÇA - Executa uma tarefa específica.

COMEÇANDO MAIS UM DIA - Abre o dia de trabalho.

ATUALIZE O CONTEXTO - Atualiza o contexto.

ENCERRE O DIA/FECHE O DIA - Fecha o dia.

NÃO FAÇA NADA SEM OS COMANDOS EXPLÍCITOS DE EXECUÇÃO
SEMPRE AVISAR ANTES DE EXECUTAR ALGO

**Início de sessão (automático):** `Get-Date` (fuso sempre `America/Fortaleza`; no Linux, `TZ=America/Fortaleza date`); ler inteiros mapa + estado + pendências;
se `ultima_atualizacao` for `null`, avisar que não há base de comparação e
pular a varredura; caso contrário, listar código modificado depois de
`ultima_atualizacao` (ignorar pastas de dependência/build, `.git/`, `contexto/`
e outros caminhos listados no mapa); só se houver arquivo alterado, ler o topo
do log. Avisar inconsistências antes de qualquer tarefa. Alteração registrada no log como feita pelo usuário no Gerenciador é
aprovação/conclusão dele: arquivo alterado fora da sessão com esse rastro
não é inconsistência nem pendente/esperando aprovação — não questionar;
no checkpoint, só incorporar o fato ao estado. Também avisar, sem
escrever, se houver anotação manual sem ID ou pendência de origem manual ativa.
Início de sessão não é análise nem proposta: só lê a base, varre e avisa
inconsistência factual (arquivo alterado, anotação sem ID); qualquer
análise, opinião, proposta ou código depois disso exige antes a leitura
completa de "Obediência ao contexto". Não alterar o snapshot só por ser
sessão nova.

**"começando mais um dia":** `Get-Date`. Se `dia_de_trabalho` for `null` → abrir
(`dia_de_trabalho` = hoje, `jornada_iniciada_em` = agora, `status_dia` =
`aberto`); = hoje + `aberto` → continuar; = hoje + `fechado` → perguntar se
reabre; antes de hoje + `fechado` → abrir; antes de hoje + `aberto` → avisar e
oferecer reconstruir; futuro → erro de data. Não mexer em
`ultima_atualizacao`. Confirmar em 1–2 linhas.

**"Atualize o contexto" (checkpoint, não fecha):** reescrever
`estado-atual.md` como **snapshot curto** (não backlog), **preservando o bloco
"Anotações manuais"**; checar colisão com esse bloco antes de mexer em
código/doc; `ultima_atualizacao` = agora (recapturar a hora no momento da escrita; nunca registrar hora anterior à `ultima_atualizacao` anterior — validar monotonicidade); `status_dia` inalterado; entrada no
topo do `log.md` (1 linha: o quê · por quê); atualizar o `.md` da tela e
revisar/atualizar `doc_revisada_em` no frontmatter dela; `decisoes.md` só se
decisão permanente mudou. Rodar
`node contexto/ferramentas/checar-sincronia.js` e corrigir o que ele apontar;
sem Node, fazer a mesma conferência à mão (data de commit/modificação dos
arquivos da tela × `doc_revisada_em`).
**Rotação do log:** ao inserir a entrada, se `log.md` chegar a 15 entradas
(fora o cabeçalho), mover as 5 mais antigas (fim da lista) para
`contexto/arquivo/log-AAAA-MM.md`, restando 10 no log ativo.
**Registrar no log o que saiu das pendências** (resolvido ou abandonado) —
pendência que some sem motivo vira ponto cego. Não alterar código/banco/config.
**`estado-atual.md` não é backlog:** não criar seção "Conhecido/a resolver", não
repetir contagem/lista de `pendencias.md`, não copiar visão/decisão/detalhe de
tela. Bug/tarefa acionável → `pendencias.md` (P-###). Alerta recorrente
(sintoma→causa→ação) → `armadilhas.md`. `Próximo passo` = 1 ação concreta; o
resto vira/permanece em `pendencias.md`.
**Interação decisão × pendência aberta:** se a mudança depende de pendência aberta (ex.: decisão que exige algo que um bug aberto impede), registrar o alerta em `estado-atual.md` ("ATENÇÃO: <decisão> depende de <P-###> aberta") e **não apresentar a mudança como completa**; a ressalva vai no log e no estado, não só na tela.
**Checklist de checkpoint (conferir todos antes de terminar):**
- `mapa.md` atualizado se formato, caminho ou arquivo mudou (só ponteiros, sem repetir a frase do dono).
- `Motivo` da pendência atualizado quando o fato por trás dela muda (ex.: bug corrigido → "corrigido, aguardando validação do usuário").
- Log em 1 linha (o quê · por quê), sem detalhe de código — detalhe vai para `telas/`.
- Armadilhas, entrada por entrada: causa corrigida → "Era: ... — corrigido em <data>" ou remover se validada; entrada criada nesta sessão sobre bug já corrigido já nasce no passado ("Era: ..."). Nenhuma entrada no presente sobre causa morta.
- Não afirmar que algo funciona em `estado-atual.md`/`telas/` enquanto houver pendência aberta sobre isso — escrever "funciona, exceto <P-###>" ou omitir a afirmação.
- Decisão que alterou um padrão: registrar "Altera: <arquivo> §N" na decisão e atualizar o padrão no mesmo checkpoint.
- Teste funcional não deixa dados de teste em `[arquivo de dados do projeto]`: restaurar o arquivo após o teste e conferir o conteúdo (reler ou diff) antes do checkpoint; só afirmar a restauração após a conferência.
<!-- gerenciador:inicio checkpoint-git -->
**Git:** cada alteração vira uma tarefa de commit na fila
(`contexto/fila-git.md`) — uma tarefa por assunto (código e docs
juntos; só docs = `docs: ...`), com mensagem curta no imperativo e os
arquivos. No fim do checkpoint, o `git push` fecha a última tarefa
como `commit+push`. Você não executa git: quem executa as tarefas é o
usuário, pelo Gerenciador.
<!-- gerenciador:fim checkpoint-git -->

**Captura de anotações manuais (em checkpoint ou tarefa autorizada):** para
cada anotação sem ID, inserir **somente** o prefixo `P-###` na linha (não
alterar o texto, não reordenar, não remover) e criar em `pendencias.md` uma
pendência comum com o mesmo ID, `Origem` apontando para
`estado-atual.md § Anotações manuais` e motivo preenchido. Para detectar
remoção, comparar os IDs de origem `anotacao` em `pendencias.md` com os IDs
presentes no bloco. Se uma anotação for removida, mudar a pendência de mesmo ID
para `analise` (nunca excluir) e registrar no log. Se a anotação reaparecer
sem ID com o mesmo texto, reusar o ID existente.

**Pendências — ID, prioridade e status:** `P-###` nunca muda e nunca é
reutilizado; `Pri` é um inteiro mutável (maior = mais urgente). O resumo de
`pendencias.md` tem **um único número "Ativas"**, somando `pendente`, `parcial`
e `analise`; concluídas e descartadas não entram. O agente pode marcar
`pendente`, `parcial` ou `analise` (quando precisar da verificação do usuário).
**Nunca** marcar `concluido` ou `descartado`; essas duas transições são
exclusivas do usuário. `analise` pode ter vários motivos; registrar o motivo no
campo próprio. Pendências de origem `anotacao` entram na mesma contagem e têm
prioridade de análise: citar no início da sessão/checkpoint antes das demais.
Concluída com dono vai para o histórico do dono; sem dono fica na seção própria
de `pendencias.md`. Pendência confirmada como decisão sai de `pendencias.md` e
vira decisão normal em `decisoes.md`. Nada é apagado sem destino. **Todo
bug/tarefa/bloqueio conhecido entra aqui** (mesmo que apareça no "Próximo
passo"); não fica solto em `estado-atual.md`. Alerta recorrente também vai
para `armadilhas.md` — um registro não substitui o outro.

**"Encerrar o dia" (único que fecha):** se `dia_de_trabalho` for `null`,
avisar que o dia não foi aberto e parar. Caso contrário, rodar o checkpoint se
houver doc pendente; `status_dia: fechado` + `ultima_atualizacao` = agora;
entrada no log; confirmar em 1–2 linhas. As escritas finais do fechamento
(`status_dia: fechado`, `ultima_atualizacao` e a entrada no log) entram na
tarefa final da fila, fechada como `commit+push` — nunca ficam fora do
git. Voltou a trabalhar depois → reabrir o dia.

**Auto-preenchimento (permanente):** só registra fato confirmado pelo
usuário, ou fato do código confirmado dentro de tarefa autorizada/checkpoint;
lacuna de regra ou decisão não se preenche — pergunta-se ("Obediência ao
contexto", item 7). Confirmado o fato, preencher o dono
da camada correta no checkpoint/tarefa: particularidade ou exceção →
`decisoes.md`; comportamento de tela/feature → `telas/`; alerta recorrente →
`armadilhas.md`; item acionável (bug/tarefa/bloqueio) → `pendencias.md`; resumo
de estado/andamento → `estado-atual.md`; rastro de mudança → `log.md`. **Nunca
misturar donos** (ex.: bug conhecido não fica em `estado-atual.md`, fica em
`pendencias.md` e/ou `armadilhas.md`). **Nunca** editar `padroes-projeto.md` nem
`AGENTS.md` sem comando explícito (ver Permissões). Substituir
`[DEFINIR]`/placeholder só nos arquivos editáveis. Não pedir preenchimento
manual. Só perguntar quando houver ambiguidade real, risco de registrar
errado ou lacuna de regra/decisão; pergunta fica na conversa, não vira linha
no contexto. Conflito padrão × decisão com `Altera:` registrado: a
precedência resolve (Decisões vence Padrões). Sem `Altera:`, vira pergunta,
não decisão automática. Fora de tarefa autorizada ou checkpoint, só explicar onde
alterar.

# Funcionamento do contexto

## Obediência ao contexto
1. Antes de qualquer análise, proposta, opinião, código ou execução sobre o
   projeto, ler inteiros `contexto/padroes-projeto.md`, `contexto/decisoes.md`
   e `contexto/armadilhas.md`, além da tela do assunto
   (`contexto/telas/<tela>.md`). Propor conta como mexer. Se não houver tela
   do assunto, declarar isso; se houver várias telas envolvidas, ler todas;
   na dúvida sobre qual é a tela, perguntar antes de escolher uma só.
2. Prova de leitura: ao começar a análise, opinião ou proposta, declarar os
   arquivos lidos inteiros nesta sessão. Arquivo já lido inteiro, não alterado
   desde a leitura e com o contexto não compactado desde então não precisa
   ser relido; arquivo alterado depois da leitura, ou contexto compactado,
   exige reler inteiro. Se a ferramenta truncar a leitura, ler em partes até
   o fim e confirmar a última linha antes de alegar leitura integral.
3. Começar toda análise, opinião e proposta por "Regras aplicáveis:",
   citando arquivo e seção; código entregue vai acompanhado das regras
   citadas. "Não há regra registrada" só vale declarando onde procurou
   (arquivos e seções consultados).
4. Regra registrada não é sugestão. A análise/proposta tem de caber nela.
   Não propor exceção, alternativa fora da regra nem "melhor prática".
   Alternativas só quando o usuário pedir alternativas/opções
   explicitamente; pergunta de opinião ("o que você acha?") não é pedido de
   alternativas nem autoriza exceção. Critério subjetivo dentro da regra
   ("quando necessário", "sempre que possível") não autoriza exceção; na
   dúvida sobre como ele se aplica, tratar como lacuna e perguntar.
5. Conflito registrado com `Altera:`: a precedência resolve (Decisões vence
   Padrões). Conflito não registrado, contradição sem `Altera:` ou regra que
   torna o pedido impossível: parar, mostrar o conflito citado e esperar
   decisão. Não desenhar a saída por conta própria.
6. O código é a verdade sobre o estado atual e o comportamento, nunca
   autorização nem precedente contra regra registrada. Código contra a regra
   é inconsistência a avisar, não precedente.
7. Lacuna não se preenche com criatividade nem com auto-preenchimento: dizer
   que não está registrado e perguntar. Auto-preenchimento só registra fato
   confirmado (ver "Auto-preenchimento"); não cria regra nem decisão.

## Leitura (economia de tokens)
Cada token lido é reenviado a cada turno. O custo real são as **chamadas**, não
o tamanho do arquivo lido.
1. Sempre, inteiros: `contexto/mapa.md` + `contexto/estado-atual.md` +
   `contexto/pendencias.md`.
2. `contexto/arquivo/` não se lê.
3. `log.md`: só o topo (~15 entradas) e **só se a varredura do início de sessão
   achar arquivo alterado**. Dia limpo = não ler log.
4. Não reler arquivo já lido inteiro nesta sessão e não alterado desde a
   leitura; trecho (`offset`/`limit`) só para rever parte já lida. Arquivo
   alterado ou contexto compactado: reler inteiro ("Obediência ao contexto",
   item 2).
5. Antes de alterar código, abrir e ler inteiro o arquivo que vai alterar.
   Doc não substitui código.
6. Ferramentas em `contexto/ferramentas/`: executar, nunca ler o código-fonte integralmente. Ler só a saída do script.

## Sessão × dia
Sessão é a conversa; dia de trabalho é a jornada no `estado-atual.md`. Sessão
não abre nem fecha dia.

## Documentação
Um dono por informação (tabela em `contexto/mapa.md`). Bullet curto, um fato
por linha. Fora do dono, só ponteiro de 1 linha — nunca repetir a mesma frase
em dois arquivos. Não repetir o que o código diz. Formato e rotação do
`log.md`: ver checkpoint. Ao alterar tela autorizada: atualizar o
`.md` dela na mesma sessão, revisar `doc_revisada_em` e registrar no `log.md`.
**Nunca atualizar `doc_revisada_em` sem revisar o conteúdo** (distinto de
`ultima_atualizacao`, que é o snapshot global).

## Camadas do contexto
- **Funcionamento:** `AGENTS.md`, `ferramentas/` e as regras de log/rotina.
  Fixo; não muda por projeto. `AGENTS.md` só muda com comando explícito.
- **Dados vivos:** `estado-atual.md`, `log.md`, `pendencias.md`, `arquivo/`.
- **Padrões:** `padroes-projeto.md` — defaults do projeto. **Imutável
  pelo projeto**: desvio ou exceção vai para `decisoes.md`.
- **Decisões:** `decisoes.md`, `telas/`, `armadilhas.md` — particularidades,
  exceções e mudanças de padrão.
- **Precedência:** `Decisões` vence `Padrões` no conflito registrado com
  `Altera:`; sem `Altera:`, parar e perguntar ("Obediência ao contexto",
  item 5). `Funcionamento` é fixo e não é alterado por projeto nem por
  decisão. O código é a verdade sobre o estado atual/comportamento, nunca
  autorização contra regra.
- `padroes-projeto.md`, `decisoes.md` e `armadilhas.md` são lidos inteiros
  conforme "Obediência ao contexto". Se uma decisão alterar um padrão, registrar
  `Altera: padroes-projeto.md §N` em `decisoes.md`.
