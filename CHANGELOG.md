# Gerenciador de Contexto v-h — log de alterações

## 1.10.0 — 2026-12-18

- **Trava manual do contexto (MINOR — função nova):** botão "Travar contexto" por projeto, na barra lateral. Travado, todos os arquivos de `contexto/` (recursivo) e o `AGENTS.md` ficam somente leitura, com negação de escrita e a pasta fechada para editar, apagar e renomear — nem o usuário na mão, nem o agente, nem o próprio Gerenciador grava ali. Destrava para o checkpoint ("atualiza o contexto") e trava de volta. O estado e um snapshot SHA-256 ficam em `dados/travas.json`; ao abrir, o app reverifica e reaplica a trava. Enquanto o app está aberto, um segurador mantém os arquivos travados abertos para leitura, barrando apagar/renomear também para administrador.
- **Notificações de alteração externa:** mudança no contexto feita de fora (o agente no checkpoint) vira notificação do Windows + marcação no ícone da barra de tarefas, nomeando o projeto e os arquivos. O que o usuário faz na tela continua sendo toast. Mudança com a trava ligada também notifica, inclusive a detectada ao reabrir o app.
- **Contexto v-o e template completo:** `modelo-contexto/` e `biblioteca-padroes/` viraram `template/` — o padrão completo, com os dois AGENTS por modo (manual e automático), o contexto inteiro e a biblioteca de padrões dentro de `template/contexto/biblioteca-padroes/`. O contexto aplicado num projeto recebe o AGENTS do modo escolhido e o padrão escolhido como `padroes-projeto.md`, sem a biblioteca. A v-o manda ler os arquivos inteiros, citar as regras aplicáveis e não preencher lacuna com criatividade.
- **Correção do destravar (teste real):** destravar podia declarar sucesso deixando `contexto/` somente leitura, porque a listagem de arquivos falhava em silêncio dentro do app e vinha parcial. Agora a negação sai antes de listar, listagem parcial vira erro explícito, a lista de arquivos fica guardada no registro da trava e o destravar confere no fim que nada ficou somente leitura — se ficou, falha alto e a trava continua registrada.
- **Trava degradada em arquivo de outro dono:** arquivo de contexto criado pelo agente como administrador tem dono Administradores, e o app sem elevação não altera a permissão dele — travar abortava com "Acesso negado". Agora esse item degrada para somente leitura + segurador + vigia, sem a camada de negação, o registro guarda quais itens degradaram e a tela avisa "Trava degradada em N itens". Remoção de negação só é chamada onde a negação existe de verdade.

## 1.9.0 — 2026-12-15

- **Contexto coerente (MINOR — função nova):** a revisão do Byte nas três variantes do AGENTS virou regra. No modo Manual, o início de sessão lê `contexto/fila-git.md` e avisa git pendente antes de qualquer tarefa; git somente de leitura (`status`, `diff`, `log`) é permitido e está dito; a parte de versão foi convertida para a fila (tarefa de versão definida: sugestão de número + entrada no `CHANGELOG.md` + tag a criar; push como fechamento da última tarefa do checkpoint; sem repositório, "não preparar tarefa"). Nas três variantes, as escritas finais do encerrar o dia (`status_dia: fechado`, `ultima_atualizacao`, entrada no log) entram no commit de fechamento — ou na tarefa final da fila, fechada como `commit+push` — nunca ficam fora do git. O marcador de versão diz também o modo: `vh-2-automático` / `vh-2-manual` (o template nasce `vh-2`).
- **Instalação limpa completa:** instalar o contexto reaplica a configuração salva do projeto logo em seguida — o AGENTS já nasce no modo escolhido, com fila e mapa coerentes. Antes, configurar Manual antes de instalar deixava o projeto com AGENTS da automática e sem fila.
- **Janela lembra onde estava:** posição, formato, monitor e maximizada sobrevivem ao fechar e reabrir (`janela.json` nos dados do app). Se o monitor guardado não existir mais, abre no padrão, nunca fora da tela.
- **Botão "Todas" das pendências removido** — estava sobrando.
- **Notificações:** pendências em análise viram selo no botão Pendências e somam no selo da barra de tarefas, junto com as tarefas do git esperando — qualquer notificação aparece na barra de tarefas. Corrigido o selo do git exibindo "0" sem tarefas: sem notificação, sem selo.
- **Tema padrão Âmbar, modo escuro** (antes: Neutro claro). Quem já escolheu tema mantém a escolha.
- **Botão de aplicar formulário no início do formulário:** "Salvar configuração do projeto" e "Aplicar mudanças" do agente saíram do fim da página e foram para o topo.
- **Sem versão instalável (decisão do Dawison):** o uso é pelo atalho direto no Electron, sem gerar instalador a cada atualização. Os usuários do sistema não são necessariamente leigos; instruções para eles vêm aos poucos. Sistema pessoal antes de qualquer coisa.
- **Endereço de trabalho novo:** as modificações são aplicadas direto na máquina do Dawison; commit/push só depois da aprovação dele.
- **Nada fora da pasta do projeto:** leitura e salvamento, tudo dentro da pasta do Gerenciador. Dados do app em `dados/` (projetos salvos, preferências, configuração, estado da janela); a biblioteca de padrões é a pasta `biblioteca-padroes/` do projeto — ela é a verdade, sem cópia semeada em AppData. O padrão base foi unificado com a versão evoluída do Imob, sem perder nada.

## 1.8.3 — 2026-12-11

- **Fim da contradição no AGENTS (PATCH — correção e reformulação sem quebra):** teste real com DeepSeek na 1.8.2 fechou o ciclo (o agente gerou a tarefa de commit e o Gerenciador executou), mas o AGENTS se contradizia: Autorização e checklist de checkpoint diziam "o agente commita e dá push direto" contra a seção gerenciada da fila. A seção separada deixou de existir: a configuração reescreve os dois lugares que já falam de git — as **Permissões** (antiga Autorização: quem executa conforme o modo, mais tipo, estágio e versionamento do projeto) e o **checklist de checkpoint** (cada alteração é um commit, no fim do checkpoint um `git push`; no Automático o agente faz, no Manual cada commit vira tarefa na fila e o push fecha a última como `commit+push`). Projeto antigo com a seção gerenciada tem ela removida na primeira aplicação, tudo listado no modal de aviso. O resto do AGENTS fica byte a byte, Funcionamento incluído.
- **Modo do agente só com Automático e Manual:** o Personalizado e os campos individuais por operação saíram (ficam para depois). Automático continua o padrão. Configuração salva como Personalizado/mista migra para Manual se qualquer operação estava manual (preserva a fila, lado seguro) e para Automático se nenhuma estava.
- **Comandos e Protocolos são uma coisa só:** nome único **Comandos**, um espaço só no Gerenciador; no template, a seção Protocolos deixou de ser título separado e a execução de cada comando mora dentro dos Comandos.
- **Tela do agente enxuta:** só três seções — **Modo do agente**, **Perfil** e **Comandos**. Permissões e Funcionamento do contexto não aparecem: Permissões só muda pelo modo, nunca à mão; Perfil e Comandos são editáveis manualmente. O que não se edita não ocupa tela.
- **Cabeçalho da fila conforme o projeto:** lista só os tipos de tarefa que o projeto permite — sem `release` em projeto sem release com anexo, sem `tag`/`release` em pré-alfa. Se o estágio ou o tipo mudar com a fila existindo, a coerência atualiza o cabeçalho preservando as tarefas.
- **CHANGELOG no mapa:** o `mapa.md` do template lista o `CHANGELOG.md` na raiz do projeto, dizendo que ele nasce na primeira versão a registrar (não vem na instalação), e entra na tabela de donos.

## 1.8.2 — 2026-12-11

- **Modo de agente (PATCH — correção e reformulação sem quebra; não é função nova, já existia bagunçado):** a granularidade desceu da parte de cima das Configurações para a configuração do agente, como **primeira opção**, num dropdown **Modo de agente**: Automático, Manual, Personalizado (que abre as opções individuais por operação: commit, push, versão, tag, release). **Automático é o padrão** — o uso de hoje, em que o agente commita direto. Projeto novo nasce Automático; configuração antiga sem modo migra pelo que a granularidade salva já dizia, sem mudar o comportamento de ninguém.
- **Coerência da configuração com o contexto inteiro:** cada modificação relevante adapta não só o AGENTS, mas o contexto como um todo — o Gerenciador cria, apaga e edita os arquivos conforme cada configuração. No Automático **não existe** `contexto/fila-git.md`, nem linha da fila no `mapa.md` (Docs e tabela de donos), nem regra de fila no AGENTS: vale o commit direto, um modelo só, sem resíduo. Com qualquer operação manual, o Gerenciador cria a fila com o cabeçalho de formato, adiciona a linha no mapa e a regra na área de Comandos do AGENTS. Voltar para Automático apaga a fila e os resíduos — **com tarefa esperando, a troca é bloqueada** com aviso claro, nunca apaga por cima de trabalho pendente. Tudo passa pelo modal de aviso, mostrando a lista completa do que será criado, apagado e editado (salvar o projeto também). Abrir o projeto continua sem escrever nada; o Funcionamento do contexto continua intocável.
- **Template coerente consigo mesmo** (inconsistências achadas em teste real com DeepSeek): como o padrão é Automático, o template não traz mais `contexto/fila-git.md` e o mapa não lista a fila; a lista de exclusão da leitura de início de sessão saiu do placeholder e virou regra fechada; as linhas de tabela vazias de `pendencias.md` saíram; o ponteiro da stack não promete mais detalhe inexistente (default em `padroes-projeto.md`, desvio em `decisoes.md`); e o mapa diz o que fazer sem repositório git (avisar, não inventar commit/tag/push).
- **Bug da fila corrigido:** excluir uma tarefa apagava o cabeçalho inteiro do `fila-git.md` (descrição do formato) e embaralhava texto no fim do arquivo. A escrita virou cirúrgica: remover, marcar falha e adicionar mexem só no bloco daquela tarefa e preservam o resto do arquivo byte a byte, cabeçalho e exemplo em blockquote incluídos (o exemplo nunca é lido como tarefa).
- **Atualizar no lugar certo:** o botão Atualizar da página continua lá em cima; dentro de Configurações vai só a caixinha de atualizar automaticamente a cada 10s; a atualização do Gerenciador voltou para o Sobre, desfazendo a mudança da 1.8.0.

## 1.8.1 — 2026-12-11

- **Contrato do AGENTS corrigido (PATCH — correção de bug):** a 1.8.0 podia modificar o `AGENTS.md` do projeto sem o usuário pedir. Agora: instalar o contexto traz o AGENTS do template inteiro, palavra por palavra, uma única vez, e nunca sobrescreve um existente; abrir um projeto nunca escreve no AGENTS; adicionar um projeto nunca escreve no AGENTS (só cadastra nome, pasta e tipo — antes, adicionar criava um AGENTS só com a seção gerenciada, 38 linhas, e a instalação depois não trazia o template); salvar a configuração do projeto mexe só na seção gerenciada de git/versionamento e só se já houver um `AGENTS.md` — sem ele, nada é criado e a tela avisa de forma discreta que a seção só entra depois da instalação do contexto; a área do agente mexe só nas seções editadas, depois do modal de aviso.
- **AGENTS do template nas três áreas:** Posicionamento (Perfil, Autorização), Comandos (REGRA NÚMERO 1, Protocolos) e Funcionamento do contexto (Leitura, Sessão × dia, Documentação, Camadas do contexto). Conteúdo praticamente igual ao de hoje — só mover e agrupar, sem reescrever nem enxugar regras; o único texto novo são os três títulos de área. A seção gerenciada de git/versionamento mora na área de Comandos.
- **Funcionamento do contexto intocável:** é a única parte do AGENTS que o Gerenciador não altera — na tela aparece somente leitura, e nenhuma operação (salvar configuração, renomear comando, aplicar mudanças do agente) escreve nesse trecho. Posicionamento e Comandos continuam modificáveis seção por seção.
- **Layout das Configurações:** a configuração do agente desceu para a parte de baixo da tela, junto da configuração do AGENTS, separada do bloco do projeto (tipo/estágio/granularidade em cima).

## 1.8.0 — 2026-12-11

- **Correção do AGENTS (crítico):** a 1.7.0 saiu com um `AGENTS.md` de template diferente; o template volta ao conteúdo da 1.6.1, intacto. O AGENTS existente não é alterado em nada — ele só passa a ser editável através do Gerenciador, e a configuração padrão é a de hoje. O `contexto/fila-git.md` continua no template (a função existe), mas nenhuma regra nova entra no AGENTS por padrão: regra de git/versionamento só entra no projeto quando o usuário aplica configuração pelo Gerenciador. O ponteiro para a fila também saiu do `mapa.md` do template.
- **AGENTS.md da raiz corrigido:** número de versão atualizado (estava 1.5.0) e regra de versionamento trocada para o SemVer de mercado (MAJOR quebra, MINOR função nova, PATCH correção/reformulação sem quebra).
- **Regra de UI:** gerenciamento do contexto na barra lateral — Projetos (lista clicável, sem dropdown, lixeira por projeto), Pendências, Estado e Log, Padrões, Decisões, Armadilhas, Telas, Mapa e Git (com selo); configuração do Gerenciador na barra superior — Instalar, Tema, Configurações e Sobre, com ícones SVG. A atualização automática saiu do Sobre e foi para dentro de Configurações.
- **Botões removidos:** abrir pasta, procurar e carregar perderam o sentido e saíram; o conteúdo carrega sempre que o projeto abre (inclusive o último projeto, ao abrir o app). "Atualizar agora" virou só "Atualizar".
- **Adicionar projeto × configurar projeto:** adicionar é um modal menor (nome, pasta e tipo) e, ao criar, cai direto na tela de configurações, que agora é uma tela independente (não modal) com projeto, agente e atualização automática.
- **Área de configurações do agente:** configurar o comportamento do agente, renomear comandos ("começando mais um dia", "atualize o contexto"...), adicionar comandos customizados, alterar o comportamento de nova sessão e editar todo o `AGENTS.md` seção por seção, ponto a ponto. Botão **Aplicar mudanças** com modal de aviso mostrando resumo e diff antes de gravar — nada é escrito sem passar por ele. Abrir a tela não altera nada: a configuração padrão é a de hoje, e configurações novas derivam dela.

## 1.7.0 — 2026-12-11

- **Área do git (função nova — MINOR no SemVer, padrão de mercado adotado em 2026-12-11):** nova aba Git, tela dividida no meio — esquerda com a lista de tarefas e o painel de versionamento, direita com o terminal em cima e os botões de comando embaixo. O agente não precisa mais tocar no git sozinho: ele prepara as tarefas e quem executa é o usuário, pelo Gerenciador.
- **Fila de tarefas do git:** `contexto/fila-git.md`, markdown com ID estável por tarefa (G-001...), tipo (commit, commit+push, versao, tag, release), status, mensagem sugerida, arquivos, sugestão de versão com motivo e entrada do CHANGELOG preparada. O agente só lê/escreve no checkpoint "atualize o contexto", uma tarefa para cada commit que ele faria; o Gerenciador apaga a tarefa só após a execução com sucesso e mantém a que falhar marcada "falhou" com o erro. No git o arquivo está sempre limpo. O Gerenciador observa o arquivo e atualiza a lista quando ele muda.
- **Notificação por selo, sem toast:** contagem de tarefas esperando na aba Git e selo sobre o ícone do app na barra de tarefas do Windows.
- **Terminal embutido:** comandos rodam internamente na pasta do projeto, saída com cores ANSI do git, histórico de comandos, campo para comando livre e botão para o terminal externo. Nada trava esperando entrada invisível (stdin fechado, paginador desligado, timeout com erro claro).
- **Árvore de comandos + comandos salvos:** categorias, comandos e variações (ex.: `git add` arquivo específico / tudo / só alterados) com formulário pequeno; o comando montado fica visível para revisar e nada roda sem o clique de executar/publicar. Comando destrutivo pede confirmação em modal. Qualquer comando montado pode ser salvo com nome e reutilizado com um clique.
- **Tarefa clicável pré-configura a janela:** clicar numa tarefa monta comando, mensagem, arquivos e diff como o agente preparou; commit ou commit+push é um clique em "Publicar". Sugestão de versão abre modal com número, motivo e entrada do CHANGELOG (aplicar, trocar o número ou cancelar). Toda tarefa pode ser excluída.
- **Versionamento SemVer:** MAJOR quebra compatibilidade, MINOR função nova, PATCH correção/reformulação sem quebra (em 0.x, quebra sobe o MINOR); estágios pré-alfa/alfa/beta/estável, sufixo `-alpha.N`/`-beta.N` quando público. Painel com versão atual, última tag, commits desde a tag, mudanças não commitadas, estado do push, próxima versão sugerida com motivo (classificação `feat:`/`fix:`/quebra desde a última tag), sequência por tipo de projeto, histórico de versões abrindo para os commits com diff, e conferência de consistência do número entre os arquivos. Sem API do GitHub: tudo git local; onde há instalador, a release nasce da tag pelo Actions.
- **Tela de configuração do projeto:** "Adicionar projeto" na sidebar abre vazia; a engrenagem na barra de cima abre com os dados do projeto aberto. Pasta, dropdown de tipo de projeto, estágio e granularidade do agente (automático/manual por operação: commit, push, versão, tag, release). Lixeira SVG ao lado do seletor exclui o projeto com modal de confirmação; a lista da sidebar mantém só o botão de adicionar.
- **Pré-configurações modulares:** cada tipo de projeto é um arquivo em `preconfiguracoes/` (Laravel, Electron, Unity, Android Studio, Genérico) dizendo onde a versão mora, o que "publicar" significa e a sequência de versão — tipo novo é arquivo novo, sem mexer na estrutura. A configuração é do Gerenciador (`dados/configuracao-projetos.json`, formato versionado) e, ao salvar, reescreve só a seção gerenciada do `AGENTS.md` do projeto, preservando o resto; nenhum arquivo novo para o agente ler.
- **Template do contexto:** `modelo-contexto/` ganha `contexto/fila-git.md` e a regra de git/versionamento no `AGENTS.md` do modelo (padrão manual: o agente prepara a fila no checkpoint).
- Correção junto: `dados.raiz` da leitura completa apontava para a pasta `contexto/` em vez da raiz do projeto.

## 1.6.1 — 2026-12-10

- **Correção de feedback do Dawison sobre a 1.6.0 (PATCH — só correção de UI, nada de função nova):**
- **Tema salvo de verdade:** o tema personalizado agora é guardado em `dados/preferencias.json` (via IPC, `nucleo/preferencias.js`), não só no `localStorage` — sobrevive a reinícios e a atualizações do app. O `localStorage` continua como fallback e migra para o arquivo quando ele não tem tema.
- **Variação clara e escura por tema:** cada tema (Neutro, Azul, Verde, Âmbar e Personalizado) tem as duas variações, com seletor de modo (Claro/Escuro) na sidebar. O Personalizado deriva a variação escura das cores escolhidas.
- **Botões "sec" com fundo preenchido:** adotada a terceira cor — os secundários passam a ter fundo preenchido neutro (`--sec-fundo`, derivado do fundo), em vez de fantasma; o primário continua com `--azul`. Mantém a hierarquia visual sem tudo gritar.
- **Modais no centro; toasts um pouco abaixo do centro:** o modal centraliza de verdade (`align-items: center`); o toast sai do rodapé e vai para 58% da altura.
- **Nenhum aviso fixo no topo:** todo aviso de ação vira toast (uma só vez, via `estado.aviso`/`avisoTipo` no `desenhar`) — saiu o `.alerta` fixo do topo das abas (ex.: o aviso de exclusão de padrão). Os alertas de estado dos dados (leitura incompleta, contagem inconsistente) continuam na tela, porque descrevem os dados atuais e não o resultado de uma ação.
- **Decisões ponto a ponto:** adicionar, editar e excluir por item (já existiam na 1.6.0 e foram verificados); a edição da seção inteira de `decisoes.md` foi removida.
- **"Editar seção" virou "Renomear seção":** o modal antigo (título + uma área de texto por item) quebrava o layout — campos cortados e sobrepostos, botões espalhados (fotos do Dawison). Agora só o título muda; as entradas atuais são regravadas como estão. Vale para `decisoes.md`, `armadilhas.md` e padrões. Consequência: armadilhas continuam sem edição por item na tela (só adicionar e renomear a seção) — edição por item de armadilha fica como próximo passo, porque o núcleo ainda não tem `editarArmadilha`/`excluirArmadilha`.
- **Modais ancorados:** botões no meio da tela (editar/alterar status da pendência, editar/excluir decisão, trocar status da tela, editar/excluir item e renomear seção/excluir padrão, remover projeto) abrem uma caixinha discreta perto do botão clicado (fecha ao rolar); ações da barra do topo continuam no modal centralizado.
- **Telas simples em janela pequena:** Instalar fica numa janela pequena e discreta no centro, com os botões dentro dela; Sobre tem os botões de atualização dentro da própria tela. Nada disso vai mais para a barra de ações do topo.
- **Listas longas com separação visual:** cada item de lista (decisões, armadilhas, padrões, log) vira um balão (cartão) com borda e espaçamento.
- **Painéis de contagem são a navegação:** na aba Pendências, os painéis de contagem (Ativas, Pendente, Parcial, Em análise, Anotação, Concluídas, Descartadas, Todas) são botões — clicar filtra a lista. Os botões de filtro separados foram removidos.
- **Projetos na sidebar:** a aba Projetos não existe mais — virou um seletor compacto no topo da sidebar (projeto aberto + salvos, "＋ Salvar atual" e "✕ Remover"). A pasta carregada já é salva como projeto sozinha, sem modal, e aparece no seletor.
- **Persistência entre updates:** `dados/projetos.json` e `dados/preferencias.json` têm formato versionado (`versao: 1`); o formato antigo (sem `versao`, ou array solto) é lido como versão 1 — a atualização 1.6.0 → 1.6.1 não perde projetos salvos nem o tema.

## 1.6.0 — 2026-12-10

- **Retrabalho da UI (feedback do Dawison sobre a 1.5.0):** "quando eu falei que queria no estilo do filament, estava falando da estrutura da ui, não das cores. O roxo brilhante com o fundo mais escuro tornou o uso mais cansativo." Filament = estrutura, não cores: saiu o indigo/escuro da 1.5.0, entrou a estrutura.
- **Sidebar + barra de ações fixa no topo:** navegação principal na barra lateral esquerda (com seletor de tema); as opções de interação de cada aba ficam numa barra fixa no topo. Nenhum botão de interação no fim da página.
- **Modais para toda interação:** criar/editar pendência, alterar status, anotação/log, decisão, armadilha, status de tela, criar/renomear padrão, adicionar item, criar seção, editar item/seção, aplicar padrão, salvar projeto e instalar abrem em modal (fecha com ✕, Esc ou clique fora).
- **Confirmação em modal:** `confirmarModal` substitui todos os `window.confirm` (aplicar padrão, excluir padrão/item, remover projeto, concluir/descartar pendência).
- **Toast em toda interação:** confirmação/negação por toast em todas as ações, não só em parte delas.
- **Temas customizáveis de 2 cores:** cada tema tem só primária + fundo (Neutro, Azul, Verde, Âmbar e Personalizado com escolha de cores); o resto é derivado do fundo. Padrão: Neutro, claro — o Dawison ainda vai dizer qual cor fica melhor como padrão.
- **Decisões gerenciáveis como os padrões:** adicionar, editar por item e excluir por item, mais "Editar seção" por grupo. Corrigido junto: `painel:adicionarDecisao` ignorava o flag `proposta` e salvava propostas como `D<n>`; `adicionarDecisao`/`adicionarArmadilha` usavam a revisão de `pendencias` em vez da própria.
- **Git/GitHub: só notas na documentação (§15), nada implementado** — o Dawison quer estudar com calma antes.
- O template `modelo-contexto/AGENTS.md` segue com `<!-- Versão do contexto: vh-2 -->` na primeira linha.

## 1.5.0 — 2026-12-09

- **Redesenho da UI com o Filament escuro como referência (só `tela/painel.css`):** primária indigo (`#4f46e5` no claro, `#6366f1` no escuro), fundo `#09090b`, painel `#18181b` e borda `#27272a` no escuro; aba ativa com underline e anel de foco indigo. Sem sidebar, sem Tailwind/CDN, sem fonte externa.
- **Correção do "Editar seção" na aba Padrões:** o formulário era anexado no fim da caixa do padrão inteiro, sem rolar a tela e sem feedback — parecia que o botão não fazia nada. Agora abre logo abaixo do botão clicado, com rolagem, e trocar de seção abre a nova direto.
- **Toast de confirmação/negação:** `mostrarToast` nas gravações e nas ações da aba Padrões (criar/renomear/copiar/excluir padrão, editar/adicionar item, criar/editar seção, aplicar padrão).
- **Botão "↑ Topo":** flutuante, aparece quando a lista está rolada; o botão "Aplicar padrão" foi para o topo do formulário de aplicação.
- O template `modelo-contexto/AGENTS.md` segue com `<!-- Versão do contexto: vh-2 -->` na primeira linha. O plugin do OpenCode para tokens não foi construído (só ideia, fora do Gerenciador).

## 1.4.5 — 2026-12-09

- **Publicação incompleta da 1.4.4:** a Release `v1.4.4` foi criada, mas o
  GitHub Actions falhou no `npm test` (110 de 117 testes; 7 falharam:
  `leitor.test.js` 1, `nucleo-vh.test.js` 3, `padroes.test.js` 3) porque o
  `main` ainda tinha as versões antigas desses 3 arquivos de teste, que
  afirmam o formato antigo de itens (strings simples), enquanto o
  `nucleo/leitor.js` já publicado devolve o novo formato de entradas
  agrupadas (objetos com `indice`/`linhas`/`texto`). Causa: o relatório da
  1.4.4 não listou `testes/leitor.test.js`, `testes/nucleo-vh.test.js` e
  `testes/padroes.test.js` como alterados — mas eles foram atualizados
  localmente — e por isso ficaram fora do upload. Esta 1.4.5 publica os 3
  arquivos de teste atualizados (só testes + versão; nenhum código muda).

## 1.4.4 — 2026-12-09

- **Edição das seções `##` do contexto (reportado pelo Dawison ao testar a
  versão instalada: "não é possível editar as sessões"):** "sessões" eram as
  seções `## 0`, `## 1`, etc. — não o bloco dia/jornada. Novo
  `gravador.editarSecao` (reescreve a seção inteira de `decisoes.md` ou
  `armadilhas.md`, com renome de título; gravação atômica com detecção de
  alteração externa) e `padroes.editarSecaoPadrao` (o mesmo, na biblioteca),
  com novos IPC `painel:editarSecao` e `painel:editarSecaoPadrao`. Na aba
  Padrões, cada seção tem o rótulo **"Seção N — título"** e um botão
  **"Editar seção"** com formulário embutido (título + uma área de texto por
  item). Os blocos `##` passam a se chamar **"Seções"** na interface (nunca
  "sessões"); "sessão" fica reservado para a sessão de trabalho.
- **Cada linha virou um item (reportado junto):** novo
  `leitor.agruparEntradas` — um bullet com suas linhas de continuação é
  **uma** entrada, até o próximo bullet (linha em branco encerra a entrada).
  `lerDecisoes`, `lerArmadilhas`, `lerPadroes` e `lerEstado` (anotações)
  passam a devolver entradas agrupadas; `editarItemPadrao` e
  `excluirItemPadrao` operam na entrada inteira, sem deixar continuações
  órfãs; a edição de item usa área de texto multi-linha. Corrigidos também
  os regex de `D#` e de proposta em `lerDecisoes`, que não atravessavam a
  quebra de linha. O formato vh-2 dos `.md` não muda.
- **Concluir/descartar pendência não tirava o item da lista (reportado pelo
  Dawison: "excluir um item da lista não está funcionando"):** o
  `gravador.alterarStatus` (botões rápidos "Alterar status") só trocava a
  célula Status na tabela de Ativas; o leitor classifica por seção, então a
  linha ficava em Ativas e nunca entrava em Concluídas/Descartadas. Agora
  concluir/descartar **move a linha** para a seção final (mesmo
  comportamento que o formulário "Editar" já tinha) e reabrir move de volta
  para Ativas com o mesmo ID. Sem a seção de destino no arquivo, troca só a
  célula (arquivo mínimo). Dois testes antigos que afirmavam o comportamento
  bugado foram atualizados. O botão "Editar" em si foi investigado e
  funciona: todos os botões de edição/exclusão foram verificados no Chromium
  com `window.painel` simulado (18 verificações) e no núcleo (reprodução
  23/23).
- **Edição do dia/jornada (item secundário):** novos
  `gravador.abrirDia`, `encerrarDia` e `editarSessao` (campos do bloco YAML
  de `estado-atual.md`, com as regras de confirmação humana do protocolo),
  com novos IPC `painel:abrirDia`, `painel:encerrarDia` e
  `painel:editarSessao`. Sem fiação de UI nesta versão — fica para o estudo
  futuro de UI, junto com a edição de seção de decisões/armadilhas na tela.
  Por decisão do Dawison, a UI não foi redesenhada neste patch.

## 1.4.3 — 2026-12-09

- Correção de quebra de linha nos testes (a Release `v1.4.2` foi criada, mas
  o Actions falhou no `npm test` no runner Windows: 96 de 97 testes
  passaram e 1 falhou — `semearPadraoBase copia a semente na primeira vez e
  nunca sobrescreve` comparava o arquivo semeado, já normalizado para LF,
  com o conteúdo bruto da semente, que no checkout Windows vem com CRLF).
  Novo `padroes.normalizarQuebrasDeLinha(texto)` (CRLF/CR → LF), usado por
  `comTag` — a semeadura (e toda escrita de padrão) agora é determinística
  em qualquer plataforma — e pela comparação do teste, que normaliza os dois
  lados. Auditoria nos demais testes: nenhum outro compara conteúdo de
  arquivo contra um arquivo do checkout; os demais comparam arquivos
  escritos pelo próprio app (já LF) ou o mesmo arquivo com ele mesmo.

## 1.4.2 — 2026-12-09

- Correção do padrão base (reportado pelo Dawison ao testar a versão
  instalada): o `padroes-projeto.md` do template não tinha a tag de
  identificação, então o app mostrava "não identificado" no projeto que ele
  mesmo instalava; e a biblioteca começava vazia numa instalação limpa
  (`dados/padroes/` não existe no instalador). Agora o padrão base se chama
  **"Laravel sem Vite - Tailwind"** (o nome reflete a stack padrão dele;
  espaços e hífen são válidos na validação de nomes, então a convenção
  "nome do padrão = nome do arquivo" vale sem sanitização) e vive na
  biblioteca: o arquivo versionado
  `biblioteca-padroes/Laravel sem Vite - Tailwind.md` (com a tag
  `<!-- padrão: Laravel sem Vite - Tailwind -->`) é a semente — o app a
  copia para `dados/padroes/` na primeira execução, sem sobrescrever nada.
  A instalação de contexto limpo copia o padrão base da biblioteca (ou da
  semente, no caso extremo) para `<projeto>/contexto/padroes-projeto.md`
  com a tag, e o projeto instalado já abre como
  "Padrão em uso: Laravel sem Vite - Tailwind". O `padroes-projeto.md` saiu
  do `modelo-contexto/` (o conteúdo genérico virou a semente); projetos
  antigos, sem tag, continuam mostrando "não identificado".
- Aba **"Padrões e Mapa"** virou só **"Mapa"** (só a tabela de donos do
  `mapa.md`) e foi para logo antes da aba **Sobre**; os padrões do projeto
  continuam na aba **Padrões** (biblioteca) e na barra do estado.

## 1.4.1 — 2026-12-09

- Correção da fixture dos testes de padrões: `testes/padroes.test.js` e
  `testes/nucleo-vh.test.js` copiavam o contexto vh-2 de um diretório fora do
  repositório, que só existe na máquina de desenvolvimento — no GitHub
  Actions o `npm test` falhava e o instalador nunca era gerado. Novo
  `testes/fixture-veiculo.js` monta a fixture a partir do template do
  próprio repositório (`modelo-contexto/`, formato vh-2 em branco) com o
  conteúdo do projeto-veículo embutido; nenhum teste depende mais de
  arquivos fora do repo.

## 1.4.0 — 2026-12-09

- Instalador Windows (NSIS): `GerenciadorDeContextoVH-setup-1.4.0.exe`, com
  escolha da pasta de instalação, atalho no menu Iniciar e desinstalador.
  A versão portátil foi removida (só instalador).
- Nova aba **Sobre**: versão atual, este log de alterações e botão
  "Verificar atualizações", que busca a versão nova no GitHub e atualiza
  direto do app, sem `git pull`, sem `npm install` e sem gerar `.exe` na mão.
- Publicação automática por GitHub Actions: subir o código no `main` e criar
  a tag `vX.Y.Z` — o workflow gera o instalador e anexa na Release sozinho
  (`setup.exe` + `latest.yml` + `.blockmap`); o `build.bat` passa a gerar o
  instalador em um clique no Windows.
- Sem assinatura de código: o Windows mostra o aviso do SmartScreen na
  primeira instalação (uso pessoal: "executar assim mesmo").

## 1.3.0 — 2026-12-09

- Biblioteca de padrões de projeto em `dados/padroes/` (um `.md` por padrão):
  criar, renomear, copiar, excluir e editar itens por seção; identificação do
  padrão em uso pela tag `<!-- padrão: ... -->`; aplicação a um projeto com
  confirmação, registro no log e aviso de referências a
  `padroes-projeto.md §N`.

## 1.2.0 — 2026-12-09

- `build.bat`: gerar o executável portátil em um clique no Windows
  (`npm install` + testes + `npm run dist:portable`, em etapas numeradas).

## 1.1.1 — 2026-12-09

- Correção: `window.prompt` não existe no Electron — os botões "Salvar projeto
  atual", "Editar" (pendência) e "Trocar status" (tela) não faziam nada.
  Substituído por formulários embutidos na tela.

## 1.1.0 — 2026-12-09

- Pastas `old/` (versão 0.1 web/PHP) e `Insrucoes/` removidas; a v-h é só
  desktop. `Instalacaoambiente.md` realocado para `guia-projeto-vazio/`.

## 1.0.0 — 2026-12-09

- **v-h**: leitura do contexto completo, escrita em todos os arquivos do
  contexto, projetos salvos, instalação de contexto limpo vh-2 e guia de
  projeto vazio, 8 abas no painel, licença MIT.

## 0.13.0 — 2026-12-07

- Gerenciador de Contexto: alteração manual de status de pendência, com
  gravação atômica e detecção de alteração externa; confirmação para
  concluído/descartado; rodapé com a versão.

## 0.12.0 — 2026-12-05

- App desktop Electron portátil; porte do leitor para Node; janela, seletor
  nativo de pasta, IPC seguro, CSP, pasta `dados/`; build em pasta e `.exe`
  único.

## 0.1

- Painel web em PHP, somente leitura (removido na 1.1.0).
