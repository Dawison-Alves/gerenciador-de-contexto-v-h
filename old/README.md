# Painel de contexto

> **Versão 0.1 (legada).** Esta é a versão web em PHP, preservada em `old/`.
> A versão atual é a desktop (Electron), na raiz do repositório. Consulte
> `README.md`, `AGENTS.md` e `documentacao.md` na raiz.

Painel **somente leitura** que mostra as pendências do seu sistema de contexto
(`pendencias.md` + `estado-atual.md`). PHP, CSS e JS puros, sem build e sem CDN.

## Como rodar

**Windows:** dê dois cliques em `iniciar-painel.bat`. Ele procura o PHP (no PATH ou
em `laragon\bin\php`), sobe o servidor em http://localhost:8000 e abre o navegador.

**Manual:** na pasta do painel, `php -S localhost:8000`.

## Como encerrar

- Botão **Encerrar servidor** no topo da página (só funciona quando aberto por
  `iniciar-painel.bat` ou `php -S`; nunca encerra Apache/Laragon), ou
- `Ctrl+C` na janela do terminal, ou fechar essa janela.

## Como usar

1. Digite a pasta (ex.: `E:\laragon\www\horifood`) ou clique em **Procurar…**.
2. Pode ser a raiz do projeto (com `contexto/` dentro) ou a própria pasta do contexto.
3. **Carregar**. A última pasta fica lembrada no navegador.
4. Marque "Atualizar sozinho" para reler a cada 10 s enquanto o agente trabalha.

## O que ele lê

- `pendencias.md`: tabelas Ativas, Concluídas e Descartadas (linhas sem ID `P-###` são ignoradas).
- `estado-atual.md`: bloco yaml do topo e o bloco "Anotações manuais".

Nada é gravado. Marcar `concluido` ou `descartado` continua sendo ação sua, nos arquivos.

## Segurança

- Só responde a acesso local (127.0.0.1 / ::1) e hosts `localhost`.
- Não grava nos arquivos do contexto; só lista pastas e lê os dois .md acima. Único arquivo
  criado é `.encerrado`, na pasta do painel, usado pelo .bat ao encerrar.
- Todo texto dos .md é exibido com `textContent` (sem interpretar HTML).
- Não publique este painel em servidor público: ele lista pastas do computador.

## Estrutura

    iniciar-painel.bat  abre o servidor e o navegador (Windows)
    favicon.ico         ícone do painel (aba do navegador e atalho)
    index.php        tela
    api.php          JSON: ?acao=listar&pasta=... | ?acao=ler&pasta=...
    leitor.php       leitura e interpretação dos .md
    css/painel.css
    js/painel.js
