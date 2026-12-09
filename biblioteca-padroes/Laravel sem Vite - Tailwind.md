<!-- padrão: Laravel sem Vite - Tailwind -->
# Padrões do projeto

> Documento central de **defaults fixos** deste projeto. Genérico por padrão:
> a stack e os detalhes de cada projeto são decisão do projeto, registradas em
> `decisoes.md`.
>
> **Imutável:** o projeto não edita este arquivo. Desvios, exceções e adições
> vão para `decisoes.md`. Só o dono do template altera o padrão.
>
> **Precedência:** `decisoes.md` vence este arquivo. `AGENTS.md` é fixo e não é
> alterado por projeto. Código é a fonte da verdade do comportamento.
>
> **Como usar:** conferir a seção relevante antes de criar ou alterar código.
> O que este arquivo não definir é decisão do projeto, registrada em
> `decisoes.md` quando o caso aparecer. Não criar `[DEFINIR]` aqui.

## 0. Ambiente e configuração

- Fuso do projeto: `America/Fortaleza`.
- O contexto (`estado-atual`, `log`, `pendencias`) usa o horário local do
  projeto.
- Versões de linguagem, framework e banco são decisão do projeto, registradas
  em `decisoes.md`.
- Deve-se seguir as convenções de implementação da linguagem/framework em uso,
  com adaptações quando necessário.

## 1. Nomenclatura

- **Arquivos e pastas novos:** nome claro em português, sem siglas obscuras.
  Exceção: convenções obrigatórias da linguagem/framework.
- **Classes, tabelas, colunas, rotas e variáveis:** em português. Usar inglês
  apenas quando for nome obrigatório da linguagem/framework.
- **Não renomear em massa** só por estética: renomeação tem custo (referências,
  histórico, imports, rotas). Renomear quando houver motivo técnico ou quando a
  área já estiver sendo alterada.
- **Nomes de tela/feature:** um nome canônico por conceito; evitar sinônimos em
  código, rota, menu e documentação.
- **Slug/identificador público:** minúsculo, sem acentos, sem separadores;
  números são mantidos. Nome vazio ou colisão pede outro nome. O slug
  recalcula quando o nome muda. Escopo de unicidade e tamanho máximo são
  decisão do projeto.

## 2. Dados e persistência

- Leitura e escrita dos dados têm **dono único** (um módulo/camada); nunca
  espalhar leitura/escrita de dados pelo código.
- Não mudar a ordem ou o formato dos campos sem migrar os dados existentes.
- Campos compartilhados entre telas devem ter **dono único**, evitando duplicar
  regra de validação e transformação.
- Máscaras e normalização (telefone, documento, preço, etc.) devem ter um ponto
  único de verdade.

## 3. Formulários e UI

- Campos compartilhados entre telas devem ter **dono único** (componente/
  helper), evitando duplicar regra de validação e transformação.
- Máscaras e normalização devem ter um ponto único de verdade.
- Componente reutilizável: um bloco que se repete em lugares diferentes sem
  reescrever o código; pode assumir papéis diferentes conforme o lugar onde
  aparece, e pode conter outro componente.

## 4. Texto e dados

- **Default:** campos de texto livre salvam com a primeira letra maiúscula.
  Exceção vai para `decisoes.md`.
- Aplicar a normalização de forma consistente (formulário, importação,
  camada de domínio).
- Campos de texto livre exibidos em HTML devem ser escapados por padrão.
- Evitar gravar HTML arbitrário de usuário sem sanitização explícita.

## 5. Modelos e dados

- **Escopo de acesso:** toda consulta que pertence a um dono deve passar por
  um ponto único (relação, escopo, política ou serviço). Nunca espalhar filtro
  de propriedade manualmente sem necessidade.
- **Colunas sensíveis:** não gravar dado sensível em texto claro sem decisão
  explícita; usar criptografia em repouso quando houver dado sensível.
- **Relacionamentos:** nomear de forma clara e usar relacionamentos para leitura/
  escrita quando isso reduzir erro de escopo.
- **Migrations/mudanças de schema:** mudanças destrutivas ou de dados exigem
  aviso e confirmação.
- **Nomes de coluna/tabela/campo:** consistentes, em português, sem abreviações
  desnecessárias; documentar legado quando não puder renomear.

## 6. Segurança

- Nunca expor segredos, tokens, senhas ou chaves em código, log, doc ou commit.
- `.env` e arquivos de credencial não entram no git.
- Ao criar variável de ambiente, atualizar o arquivo de exemplo de ambiente.
- Uploads: validar tipo real, tamanho, extensão e destino. SVG só com decisão
  explícita e sanitização adequada (SVG pode conter script).
- Toda ação sensível deve checar autorização no servidor.
- Dados de terceiros/usuário são não confiáveis, inclusive conteúdo "parecendo
  texto".
- Não usar identificador sequencial público quando o recurso exigir credencial
  opaca (usar token aleatório com política de expiração/rotação quando aplicável).
- Antes de ação irreversível, confirmar impacto.
- Identificar o ambiente antes de qualquer comando destrutivo; nunca rodar
  comando destrutivo em produção.

## 7. Git e commits

- O agente controla o git conforme `AGENTS.md`.
- Commit por assunto coerente; mensagem curta, no imperativo.
- Não misturar refatoração ampla com mudança funcional sem necessidade.
- Nunca commitar `.env`, credenciais, dumps sensíveis, uploads de usuário ou
  artefatos gerados, salvo política explícita.
- Antes de commitar, conferir `git status` e o diff do que vai entrar.

## 8. Frontend / CSS / JS

- Scripts devem falhar de forma visível no console durante desenvolvimento;
  evitar `catch` vazio que esconde erro real.

## 9. Testes e verificação

- Toda mudança relevante deve ter verificação mínima.
- Ao corrigir bug, registrar o alerta quando ele puder acontecer de novo.
- Não declarar "funciona" sem evidência: teste, execução, log ou conferência
  explícita.
- O tipo e a quantidade de teste obrigatórios são decisão do projeto.

## 10. Documentação e contexto

- Dono de cada informação e regras de leitura: `mapa.md` e `AGENTS.md`.
- Este arquivo não repete o mapa; se precisar de detalhe, use o ponteiro no
  `mapa.md`.
- Código é a fonte da verdade do comportamento; doc guarda intenção, história e
  armadilha.
