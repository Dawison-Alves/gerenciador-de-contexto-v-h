# Padrões do projeto — Laravel + Filament

> Documento central de **defaults fixos** desta variação Laravel + Filament,
> sem Vite. Aplica-se a todos os projetos desta variação.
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

- `APP_TIMEZONE=America/Fortaleza` e `APP_LOCALE=pt_BR`.
- O contexto (`estado-atual`, `log`, `pendencias`) usa o horário local do
  projeto.
- Versões de PHP, Laravel, Filament e banco são decisão do projeto, registradas
  em `decisoes.md`.
- Deve-se seguir as convenções de implementação do laravel e filament, com
  adaptações quando necessário (Exemplo, a blade dos cards que fica em `components/cards/`).

## 1. Nomenclatura

- **Arquivos e pastas novos:** nome claro em português, sem siglas obscuras.
  Exceção: convenções obrigatórias do framework/linguagem.
- **Classes, tabelas, colunas, rotas e variáveis:** em português. Usar inglês
  apenas quando for nome obrigatório do Laravel/Filament.
- **Não renomear em massa** só por estética: renomeação tem custo (referências,
  histórico, imports, rotas). Renomear quando houver motivo técnico ou quando a
  área já estiver sendo alterada.
- **Nomes de tela/feature:** um nome canônico por conceito; evitar sinônimos em
  código, rota, menu e documentação.
- **Slug:** minúsculo, sem acentos, sem separadores; números são mantidos.
  Nome vazio ou colisão pede outro nome. O slug recalcula quando o nome muda.
  Escopo de unicidade e tamanho máximo são decisão do projeto.

## 2. Uploads

- Arquivos enviados pelo usuário, ficam em storage. Arquivos enviados pelo admin, vão para public.

### Comportamento do campo
- O input de arquivo funciona como **botão de ação** ("Adicionar imagem" /
  "Trocar imagem"), não como área principal de preview.
- A **prévia da imagem** fica em um componente separado (placeholder/preview),
  sempre visível no estado atual: imagem salva, imagem temporária recém-selecionada
  ou imagem genérica de fallback.
- Botão **"Remover imagem"** aparece apenas quando houver imagem removível.
- Não mostrar duas prévias da mesma imagem (desativar preview embutido do input
  quando houver preview próprio).

### Validação e processamento
- **Entradas aceitas:** PNG, JPG/JPEG e WebP.
- **Saída padrão:** WebP.
- **SVG proibido** em uploads de imagem comuns, salvo decisão explícita e
  sanitização adequada (SVG pode conter script).
- O processamento deve acontecer no servidor antes de persistir o caminho final.
- Arquivo temporário deve ser removido após conversão.

### Armazenamento
- Salvar apenas o **caminho relativo** no banco; a URL pública é resolvida na
  exibição.
- Disco, diretório e regra de nome são decisão do projeto.
- Ao substituir ou remover imagem, apagar o arquivo antigo do disco quando ele
  não for compartilhado.
- Não commitar uploads gerados por usuário/teste; manter pasta ignorada pelo
  git conforme a decisão do projeto.

### Exibição/fallback
- A prioridade de exibição deve ser explícita e documentada.
- Fallback genérico deve usar caminho público estável.
- Não copiar imagem herdada para o registro filho; resolver por referência na
  exibição, salvo decisão em contrário.

### Checklist de implementação
- [ ] Input aceita apenas formatos permitidos.
- [ ] Conversão para WebP no servidor.
- [ ] Preview único e estado temporário funcionando.
- [ ] Remoção limpa o campo e o arquivo antigo quando aplicável.
- [ ] Caminho salvo é relativo e compatível com o disco.
- [ ] Fallback testado.
- [ ] Tamanho, dimensão e qualidade conferidos contra a decisão do projeto.

## 3. Formulários e UI

- Campos compartilhados entre telas devem ter **dono único** (schema/componente/
  helper), evitando duplicar regra de validação e transformação.
- Máscaras e normalização (telefone, CPF, preço, slug, etc.) devem ter um ponto
  único de verdade.

## 4. Texto e dados

- **Default:** campos de texto livre salvam com a primeira letra maiúscula.
  Exceção vai para `decisoes.md`.
- Aplicar a normalização de forma consistente (formulário, API, importação,
  observer/camada de domínio).
- Campos de texto livre exibidos em HTML devem ser escapados por padrão.
- Evitar gravar HTML arbitrário de usuário sem sanitização explícita.

## 5. Modelos e banco

- **Escopo de acesso:** toda consulta que pertence a um dono/tenant deve passar
  por um ponto único (relação, scope, policy, service). Nunca espalhar filtro
  de propriedade manualmente sem necessidade.
- **Colunas sensíveis:** usar cast `encrypted` ou mecanismo equivalente quando
  houver dado sensível em repouso; avaliar tamanho da coluna (ciphertext cresce).
- **Relacionamentos:** nomear de forma clara e usar relacionamentos para leitura/
  escrita quando isso reduzir erro de escopo.
- **Migrations:** mudanças destrutivas ou de dados exigem aviso e confirmação.
- **Nomes de coluna/tabela:** consistentes, em português, sem abreviações
  desnecessárias; documentar legado quando não puder renomear.

## 6. Segurança

- Nunca expor segredos, tokens, senhas ou chaves em código, log, doc ou commit.
- `.env` e arquivos de credencial não entram no git.
- Ao criar variável de ambiente, atualizar `.env.example`.
- Uploads: validar tipo real, tamanho, extensão e destino. SVG só com decisão
  explícita.
- Toda ação sensível deve checar autorização no servidor.
- Dados de terceiros/usuário são não confiáveis, inclusive conteúdo "parecendo
  texto".
- Não usar identificador sequencial público quando o recurso exigir credencial
  opaca (usar token aleatório com política de expiração/rotação quando aplicável).
- Antes de ação irreversível, confirmar impacto.
- Identificar o ambiente antes de qualquer comando destrutivo; nunca rodar
  `migrate:fresh`, seed destrutivo ou equivalente em produção.

## 7. Git e commits

- O agente controla o git conforme `AGENTS.md`.
- Commit por assunto coerente; mensagem curta, no imperativo.
- Não misturar refatoração ampla com mudança funcional sem necessidade.
- Nunca commitar `.env`, credenciais, dumps sensíveis, uploads de usuário ou
  artefatos gerados, salvo política explícita.
- Antes de commitar, conferir `git status` e o diff do que vai entrar.

## 8. Frontend / CSS / JS (sem Vite)

- **Sem Vite / tailwind**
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

## 11. Filament / Livewire

- Toda consulta em Resource/Page/Widget passa pelo ponto único de escopo do
  dono (relação, scope, policy ou service).
- Navegação e branding: decidir um lugar único para "Conta/configurações" (user
  menu ou sidebar), sem duplicar.
- Ações destrutivas exigem confirmação; exclusão em massa só com escopo
  explícito.
- Armadilhas específicas da versão instalada do Filament ficam em
  `armadilhas.md`, não neste arquivo.

## 12. Conceitos pessoais

- Cards: um card é um bloco reutilizável, uma "mini página" que se repete em
  lugares diferentes do sistema sem reescrever o código; pode assumir papéis
  diferentes conforme o lugar onde aparece, e pode conter outro card.
- Blade, CSS e JS de card ficam agrupados em `resources/views/components/cards/`, `public/css/cards/` e `public/js/cards/`.
