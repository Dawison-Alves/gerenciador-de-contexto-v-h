# Instalacaoambiente.md — Instruções para o agente

> Siga **expressamente** cada passo deste arquivo, na ordem. Não pule etapas, não troque tecnologias, não adicione pacotes que não estejam aqui. Se algo não for possível, pare e relate o motivo em vez de improvisar.

## 1. Objetivo

Instalar um projeto **Laravel** com **Filament**, **sem Vite**, com **dois painéis** (providers do Filament):

- **admin**: um único usuário, poder total.
- **cliente**: vários usuários, poder limitado.

## 2. Regras gerais

1. A instalação é feita **na pasta onde este arquivo está** (a pasta atual).
2. O **nome do projeto é o nome da pasta**. Descubra com `basename "$PWD"` e use esse valor em `APP_NAME` no `.env` (e em `composer.json`, campo `name`, em minúsculas com hífen).
3. Não apague nem sobrescreva este arquivo (`Instalacaoambiente.md`).
4. Use as versões estáveis mais recentes de Laravel e Filament compatíveis entre si. Antes de instalar, verifique requisitos: `php -v`, `composer -V`. Se faltar PHP ou Composer, pare e avise.
5. Não use Node/npm/Vite em nenhum momento (ver seção 4).
6. Idioma da interface: `pt_BR`; fuso: `America/Fortaleza`.
7. Nunca coloque senhas ou segredos fixos no código ou no repositório. Credenciais do admin vêm do `.env`.

## 3. Instalação do Laravel na pasta atual

`composer create-project` falha em pasta não vazia (este arquivo já está aqui). Faça assim:

1. Crie o projeto numa pasta temporária: `composer create-project laravel/laravel /tmp/laravel-tmp`
2. Mova **todo** o conteúdo (inclusive arquivos ocultos como `.env.example`, `.gitignore`, `.editorconfig`) para a pasta atual, sem sobrescrever `Instalacaoambiente.md`.
3. Remova `/tmp/laravel-tmp`.
4. `cp .env.example .env`, depois `php artisan key:generate`.
5. Ajuste no `.env`: `APP_NAME`, `APP_URL`, `APP_LOCALE=pt_BR`, `APP_TIMEZONE`/`config/app.php` para `America/Fortaleza`.
6. Banco de dados: use **MySQL** (Laragon), **nunca SQLite**. Siga exatamente:
   1. **Nome do banco** = nome da pasta do projeto, normalizado: minúsculas, sem acentos, espaços e hífens trocados por `_`, apenas `a-z`, `0-9` e `_`. Exemplo: pasta `Meu Projeto` → banco `meu_projeto`. Use esse mesmo valor em `DB_DATABASE`.
   2. **Edite o `.env` E o `.env.example`**. No `.env` padrão do Laravel as linhas de MySQL vêm comentadas com `#`: **remova o `#`** e deixe assim (sem espaços ao redor do `=`, sem linhas duplicadas):
      ```
      DB_CONNECTION=mysql
      DB_HOST=127.0.0.1
      DB_PORT=3306
      DB_DATABASE=<nome_normalizado>
      DB_USERNAME=root
      DB_PASSWORD=
      ```
      (Padrão do Laragon: usuário `root`, senha vazia. Se o usuário informar outra credencial, use a dele.)
   3. Rode `php artisan config:clear` para garantir que nenhum cache antigo seja usado.
   4. **Crie o banco** (o Laravel não o cria sozinho em MySQL) com collation utf8mb4:
      ```
      mysql -u root -e "CREATE DATABASE IF NOT EXISTS \`<nome_normalizado>\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
      ```
      Se o comando `mysql` não estiver no PATH, procure o executável no Laragon (ex.: `laragon/bin/mysql/*/bin/mysql`). Se o MySQL não estiver rodando ou não for possível criar o banco, **pare e peça ao usuário** para iniciar o MySQL no Laragon ou criar o banco manualmente com esse nome. Não caia para SQLite nem use o nome `laravel`.
   5. Confirme o que o Laravel realmente lê: `php artisan config:show database.connections.mysql` — o campo `database` deve ser exatamente `<nome_normalizado>`. Só então rode `php artisan migrate`.
   6. Se existir `database/database.sqlite`, apague-o (não será usado).

## 4. Sem Vite

O Laravel traz Vite por padrão; o Filament **não precisa dele** (seus assets vêm prontos e são publicados em `public/`).

1. Remova: `vite.config.js`, `package.json`, `package-lock.json`, `resources/js/`, `resources/css/`.
2. Remova qualquer `@vite(...)` das views (ex.: `resources/views/welcome.blade.php`) e deixe a view funcionando sem ele.
3. Não crie temas customizados do Filament (eles exigiriam Vite).
4. Depois de instalar o Filament, rode `php artisan filament:assets` (ou `php artisan filament:upgrade`) para publicar os assets.
5. Confirme no final: `grep -ri "vite" --include="*.php" --include="*.json" .` (ignorando `vendor/`) não deve achar uso ativo.

## 5. Instalação do Filament

1. `composer require filament/filament`
2. Crie os dois painéis com `php artisan filament:install --panels`, uma vez para cada ID:
   - painel **admin** → path `/admin`
   - painel **cliente** → path `/cliente`
3. Cada painel tem seu próprio provider em `app/Providers/Filament/` (`AdminPanelProvider` e `ClientePanelProvider`). Confirme que ambos estão registrados em `bootstrap/providers.php`.
4. Cada painel usa **seu próprio guard de autenticação** (`->authGuard('admin')` e `->authGuard('cliente')`).
5. Ambos com login habilitado (`->login()`). **Sem registro público** em nenhum dos dois (não use `->registration()`).

## 6. Modelo de usuários (dois guards, duas tabelas)

Separação total para que cliente jamais acesse o admin:

| | Admin | Cliente |
|---|---|---|
| Model | `App\Models\Admin` | `App\Models\Cliente` |
| Tabela | `admins` | `clientes` |
| Guard | `admin` | `cliente` |
| Provider (auth) | `admins` | `clientes` |
| Painel | `/admin` | `/cliente` |

1. Crie models, migrations e factories de ambos (campos: `name`, `email` único, `password`, `remember_token`, timestamps).
2. Ambos implementam `Filament\Models\Contracts\FilamentUser` e `canAccessPanel()` retorna `true` **somente** para o seu próprio painel (`Admin` → `admin`; `Cliente` → `cliente`).
3. Em `config/auth.php`, defina os guards `admin` e `cliente` (driver `session`) e os providers `admins` e `clientes` (driver `eloquent`). Remova a dependência do model `User` padrão do Laravel (pode ser removido, junto com sua migration, se nada mais o usa).
4. Reset de senha: habilite por painel (`->passwordReset()`), cada um com seu broker em `config/auth.php`.

## 7. Admin: usuário único

Garanta a regra em **várias camadas**, não só na interface:

1. **Banco**: na migration de `admins`, adicione uma coluna `singleton` (boolean, default `true`) com índice **único**, de modo que o banco rejeite um segundo registro.
2. **Model**: bloqueie `creating` se já existir um admin (lance exceção).
3. **Painel**: o admin **não** tem resource para criar admins. Pode existir apenas uma página de "Meu perfil" para editar seus próprios dados e senha. Policy de `Admin`: `create` e `delete` retornam `false`.
4. **Criação**: via comando artisan `php artisan admin:criar`, que lê `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` do `.env` e **recusa** (com mensagem clara) se já existir admin. Documente essas variáveis em `.env.example` com valores vazios.
5. Rode o comando uma vez ao final, usando credenciais fornecidas pelo usuário. Se não forem fornecidas, **pergunte**; não invente senha.

## 8. Hierarquia de poder

**Admin manda em cliente; cliente não manda em admin.**

1. No painel **admin**, crie o resource `ClienteResource` com CRUD completo (criar, listar, editar, excluir, redefinir senha, ativar/desativar). Admin pode tudo.
2. Adicione coluna `ativo` (boolean, default `true`) em `clientes`. Cliente com `ativo = false` **não consegue entrar** (`canAccessPanel()` verifica).
3. No painel **cliente**, não existe nenhum resource, página ou link que toque em `Admin`. Cliente só edita o **próprio perfil** (nome, e-mail, senha).
4. Cliente não pode criar/editar/excluir outros clientes. Nenhum resource de `Cliente` no painel cliente.
5. Defina **policies** para `Cliente` e `Admin`: o guard `admin` tem permissão total sobre `Cliente`; o guard `cliente` não tem nenhuma sobre `Admin` e só vê/edita o próprio registro.
6. Garanta que o login de um guard **não** vale no outro (testar na seção 9).

## 9. Verificação final (obrigatória)

Execute e confirme cada item; relate o resultado no fim:

1. `php artisan about` roda sem erro e mostra banco **mysql** com o nome da pasta (normalizado); `php artisan migrate:status` tudo aplicado. Não pode existir o banco `laravel` criado por esta instalação.
2. `php artisan route:list` mostra as rotas de `/admin` e `/cliente`.
3. Tentar criar um **segundo admin** falha (comando, tinker e banco).
4. Um cliente **não** acessa `/admin` e um admin **não** entra em `/cliente` com a sessão do outro guard.
5. Cliente inativo não consegue entrar.
6. Não há `package.json`, `vite.config.js` nem `@vite` no projeto.
7. Os assets do Filament carregam (páginas de login dos dois painéis renderizam com estilo).
8. Crie testes automatizados (Pest ou PHPUnit, o que o Laravel trouxer) cobrindo os itens 3, 4 e 5, e rode `php artisan test`.

## 10. Entrega

Ao terminar, responda com:

- o que foi instalado (versões de PHP, Laravel e Filament);
- URLs dos painéis (`/admin` e `/cliente`);
- como criar/recriar o admin;
- qualquer desvio destas instruções e o motivo;
- pendências (se houver).

Não inclua senhas na resposta.
