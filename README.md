# Laravel for Rust — Playground

Projeto de estudo do **Laravel for Rust** (beta, `laravel-rust 0.2.0`), criado para entender na prática onde o Rust entra, se ainda existe PHP e como montar uma aplicação full-stack seguindo as convenções do próprio framework.

> [!WARNING]
> O Laravel for Rust está em **beta**. Versões anteriores à 1.0 podem trazer mudanças que quebram APIs e configurações. Sempre confira a documentação da versão instalada.

## Sumário

- [Sobre](#sobre)
- [Arquitetura](#arquitetura)
- [Stack](#stack)
- [Instalação (Linux/macOS)](#instalação-linuxmacos)
- [Banco de dados com Docker Compose](#banco-de-dados-com-docker-compose)
- [Rodando o ambiente de desenvolvimento](#rodando-o-ambiente-de-desenvolvimento)
- [Rotina do dia a dia](#rotina-do-dia-a-dia)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Frontend: páginas e convenções](#frontend-páginas-e-convenções)
- [Testes e qualidade](#testes-e-qualidade)
- [Solução de problemas](#solução-de-problemas)
- [Dicas](#dicas)
- [Referências](#referências)

---

## Sobre

O Laravel for Rust é um framework web full-stack construído sobre o **[Axum](https://docs.rs/axum)** e o **[Tokio](https://tokio.rs)**, o que lhe dá uma base sólida e totalmente assíncrona: poucas threads atendem milhares de requisições simultâneas, e uma requisição esperando o banco não trava as outras.

Pontos importantes para quem vem do Laravel PHP:

- **Não existe PHP neste projeto.** Não há `composer.json` nem arquivos `.php`. Todo o backend (rotas, handlers, models, migrações, filas e o próprio comando `laravel`) é Rust, compilado com `cargo` em um binário nativo.
- **O frontend é Inertia + React + TypeScript + Tailwind**, compilado pelo Vite Plus. O Node é usado apenas para o frontend.
- **O que vem do Laravel PHP são os conceitos e nomes** (`migrate`, `route:list`, `.env`, models, policies, jobs), não as APIs. Nunca deduza a API do Rust a partir do Laravel PHP: consulte a [documentação do Laravel for Rust](https://laravel.com/rust/docs).

## Arquitetura

```mermaid
flowchart LR
    subgraph Navegador
        R["React + Inertia<br/>resources/js/pages/*.tsx"]
    end

    subgraph Backend["Backend Rust (binário nativo)"]
        A["Axum + Tokio"] --> MW["Middleware web<br/>sessão, CSRF, HandleInertiaRequests"]
        MW --> RT["Rotas<br/>src/routes/web.rs"]
        RT --> H["Handlers<br/>src/http/handlers/"]
        H --> M["Models<br/>src/models/"]
        Q["Worker da fila<br/>queue:work"]
    end

    subgraph Docker
        DB[("PostgreSQL 17<br/>compose.yaml")]
    end

    V["Vite Plus<br/>dev server / build"] -. "JS e CSS" .-> R
    R <-- "HTML inicial / JSON Inertia" --> A
    M <--> DB
    Q <--> DB
```

### Ciclo de uma requisição

Na **primeira visita**, o servidor devolve o HTML completo (a moldura `resources/views/app.html`) com os dados da página embutidos. Nas **navegações seguintes** (via `<Link>` do Inertia), o navegador pede só um JSON com o nome do componente e as props, e o React troca a página sem recarregar.

```mermaid
sequenceDiagram
    autonumber
    participant B as Navegador
    participant S as Servidor Rust (Axum)
    participant MW as Middleware web
    participant RT as Rota
    participant DB as PostgreSQL

    B->>S: GET /
    S->>MW: sessão, CSRF, HandleInertiaRequests
    MW->>DB: lê a sessão (SESSION_DRIVER=database)
    MW->>MW: adiciona props compartilhadas (name, status)
    MW->>RT: route.inertia("/", "Home")
    RT-->>S: página "Home" + props
    alt Primeira visita
        S-->>B: HTML de resources/views/app.html + JSON da página
        B->>B: carrega o Vite e monta resources/js/pages/Home.tsx
    else Navegação Inertia (header X-Inertia)
        S-->>B: apenas JSON com component e props
        B->>B: React troca o componente sem recarregar
    end
```

## Stack

| Camada | Tecnologia | Onde fica |
|---|---|---|
| Servidor HTTP | Axum + Tokio | `laravel-rust` (crate) |
| Aplicação | Laravel for Rust 0.2 | `src/` |
| Banco de dados | PostgreSQL 17 (Docker) | `compose.yaml`, `database/migrations/` |
| Sessão, cache e fila | Driver `database` | tabelas `sessions`, `cache`, `jobs` |
| Ponte backend/frontend | Inertia v3 | `src/http/middleware/handle_inertia_requests.rs` |
| Frontend | React 19 + TypeScript | `resources/js/` |
| Estilos | Tailwind CSS v4 | `resources/css/app.css` |
| Build do frontend | Vite Plus | `vite.config.ts` |
| CI | GitHub Actions | `.github/workflows/ci.yml` |

---

## Instalação (Linux/macOS)

```mermaid
flowchart TD
    A["1. Instalar o Laravel CLI"] --> B["2. Carregar variáveis de ambiente do CLI"]
    B --> C["3. Instalar Rust com rustup"]
    C --> D{"laravel, rustc e cargo<br/>respondem?"}
    D -- não --> B
    D -- sim --> E["4. laravel new laravel-rust<br/>escolher Rust"]
    E --> F["5. docker compose up -d --wait"]
    F --> G["6. laravel migrate"]
    G --> H["7. laravel dev"]
    H --> I["8. http://localhost:8000"]
```

### 1. Instale o Laravel CLI

```shell
curl -fsSL https://laravel.com/install.sh | sh
```

### 2. Atualize as variáveis de ambiente com o script do Laravel

```shell
source ~/.config/laravel-cli/env.sh
```

### 3. Instale o Rust com o rustup

```shell
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Verifique:

```shell
laravel --version   # deve começar com "Laravel CLI"
rustc --version     # Rust 1.99 ou superior
cargo -V
```

> [!NOTE]
> Se `laravel --version` mostrar outro instalador (Herd ou o instalador antigo via Composer), ajuste o `PATH` para que `~/.laravel/bin` venha primeiro. Use `which -a laravel` para ver todos os binários encontrados.

### 4. Crie a aplicação

```shell
laravel new laravel-rust    # ou o nome que desejar; escolha a linguagem Rust
cd laravel-rust
```

Para pular a pergunta da linguagem: `laravel new laravel-rust --rust`.

O CLI baixa o esqueleto, cria o `.env`, gera o `APP_KEY`, instala as dependências do frontend e compila a aplicação.

### 5. Suba o banco e rode as migrações

O próximo passo seria `laravel migrate`, mas ele falha se não houver um PostgreSQL rodando. Veja a seção [Banco de dados com Docker Compose](#banco-de-dados-com-docker-compose) e então:

```shell
docker compose up -d --wait
laravel migrate
```

### 6. Inicie o ambiente de desenvolvimento

```shell
laravel dev
```

Acesse **http://localhost:8000**.

---

## Banco de dados com Docker Compose

Por padrão, o `.env` espera um PostgreSQL local, sem senha, com um banco chamado `laravel`:

```ini
DB_CONNECTION=postgres
DATABASE_URL=postgres://postgres@127.0.0.1/laravel
```

O Laravel for Rust **não tem o Laravel Sail**: o Sail é um pacote Composer, feito para o Laravel PHP. O equivalente aqui é um `compose.yaml` na raiz do projeto, que deixa o banco como parte da stack do próprio projeto:

```yaml
services:
    pgsql:
        image: postgres:17-alpine
        restart: unless-stopped
        ports:
            - '127.0.0.1:${FORWARD_DB_PORT:-5432}:5432'
        environment:
            POSTGRES_DB: laravel
            # Local development only: matches the password-less DATABASE_URL in .env.
            POSTGRES_HOST_AUTH_METHOD: trust
        volumes:
            - pgsql-data:/var/lib/postgresql/data
        healthcheck:
            test: ['CMD', 'pg_isready', '-U', 'postgres', '-d', 'laravel']
            interval: 2s
            timeout: 5s
            retries: 15

volumes:
    pgsql-data:
```

| Configuração | Por quê |
|---|---|
| `POSTGRES_DB: laravel` | Cria o banco com o mesmo nome da `DATABASE_URL`. |
| `POSTGRES_HOST_AUTH_METHOD: trust` | Aceita conexão sem senha, como o `.env` espera. **Só para desenvolvimento local.** |
| `127.0.0.1:...:5432` | Expõe a porta apenas para a sua máquina, nunca para a rede. |
| `FORWARD_DB_PORT` | Permite trocar a porta pelo `.env` (útil com vários projetos ao mesmo tempo). |
| volume `pgsql-data` | Os dados sobrevivem quando o container é recriado. |
| `healthcheck` | Permite que `docker compose up --wait` só retorne quando o banco aceita conexões. |

### Do container ao `laravel migrate`

```mermaid
flowchart LR
    A["docker compose up -d --wait"] --> B{"healthcheck<br/>pg_isready ok?"}
    B -- "ainda não" --> B
    B -- sim --> C["laravel migrate"]
    C --> D["Lê DATABASE_URL do .env"]
    D --> E["Aplica database/migrations/*.rs"]
    E --> F[("Tabelas: users, sessions,<br/>cache, cache_locks, jobs,<br/>job_batches, failed_jobs, migrations")]
```

### Equivalência com o Sail

| Sail (PHP) | Aqui |
|---|---|
| `sail up -d` | `docker compose up -d --wait` |
| `sail stop` | `docker compose stop` |
| `sail down -v` (apaga os dados) | `docker compose down -v` |
| `sail psql` | `docker compose exec pgsql psql -U postgres laravel` |
| `sail artisan migrate` | `laravel migrate` |

> [!IMPORTANT]
> Diferente do Sail, **só o banco roda no Docker**. O app Rust roda direto na máquina, porque compilar Rust dentro de um container deixa cada build muito mais lento.

### Vários projetos ao mesmo tempo

Só um processo pode usar a porta `5432` por vez. Para rodar outro projeto em paralelo, no `.env` dele:

```ini
FORWARD_DB_PORT=5433
DATABASE_URL=postgres://postgres@127.0.0.1:5433/laravel
```

Se preferir usar um projeto por vez, basta `docker compose stop` no outro.

---

## Rodando o ambiente de desenvolvimento

O `laravel dev` sobe **três processos juntos** (definidos em `package.json` → `scripts.dev`):

```mermaid
flowchart TD
    DEV["laravel dev"] --> S["server<br/>cargo run"]
    DEV --> Q["queue<br/>cargo run -- queue:work"]
    DEV --> V["vite<br/>vp dev"]

    RS["Salvou src/, migrações,<br/>Cargo.toml, Cargo.lock ou .env"] -. "recompila e reinicia" .-> S
    RS -. "recompila e reinicia" .-> Q
    FE["Salvou resources/"] -. "hot reload no navegador" .-> V

    S --> URL["http://localhost:8000"]
```

| Processo | O que faz |
|---|---|
| `server` | O app Rust (`cargo run`). Recompila e reinicia quando você salva algo em `src/`, nas migrações, no `Cargo.toml`, no `Cargo.lock` ou no `.env`. |
| `queue` | O worker da fila (`queue:work`). Também reinicia quando o código muda. |
| `vite` | O servidor do frontend. Atualiza o navegador na hora quando você muda algo em `resources/`. |

Para rodar um processo isolado: `npm run dev:server`, `npm run dev:queue` ou `npm run dev:vite`.

### `laravel dev` × `laravel serve`

Não são aliases:

| | `laravel dev` | `laravel serve` |
|---|---|---|
| Uso | Desenvolvimento | Produção ou teste rápido do backend |
| Processos | servidor + fila + Vite | só o servidor web |
| Recarrega ao salvar | sim | não |
| Frontend | Vite com hot reload | exige `npm run build` antes |
| Equivalente PHP | `composer run dev` | `php artisan serve` |

### De onde vem cada comando `laravel`

```mermaid
flowchart LR
    U["laravel &lt;comando&gt;"] --> C{"Qual comando?"}
    C -- "new, dev" --> CLI["Laravel CLI<br/>~/.laravel/bin/laravel"]
    C -- "migrate, serve, route:list, ..." --> APP["Sua aplicação Rust<br/>compilada e executada pelo CLI"]
```

Use `laravel list` para ver os comandos da aplicação e `laravel -- dev` para chamar um comando da aplicação cujo nome o CLI reserva.

---

## Rotina do dia a dia

```shell
docker compose up -d --wait   # banco
laravel migrate               # só quando houver migração nova
laravel dev                   # app + fila + Vite
```

```mermaid
flowchart LR
    A["docker compose up -d --wait"] --> B{"Migração nova?"}
    B -- sim --> C["laravel migrate"] --> D["laravel dev"]
    B -- não --> D
    D --> E["Codar"]
    E --> F["cargo test<br/>npm run check"]
    F --> G["git commit / push"]
    G --> H["CI no GitHub Actions"]
```

---

## Estrutura do projeto

```text
.
├── compose.yaml                  # PostgreSQL do projeto (Docker Compose)
├── Cargo.toml                    # dependências Rust (laravel-rust 0.2)
├── package.json                  # dependências e scripts do frontend
├── vite.config.ts                # build do frontend (Vite Plus)
├── database/
│   └── migrations/               # migrações (users, cache, jobs)
├── resources/
│   ├── css/app.css               # Tailwind v4 (@theme, sem tailwind.config.js)
│   ├── js/
│   │   ├── app.tsx               # entrada do Inertia no navegador
│   │   └── pages/                # páginas Inertia
│   │       ├── Home.tsx          # página inicial (rota /)
│   │       └── Error.tsx         # página de erros (404, 500, ...)
│   └── views/app.html            # moldura HTML onde o React é montado
├── src/
│   ├── main.rs                   # ponto de entrada do binário
│   ├── app.rs                    # configuração: migrações, auth, rotas, middleware
│   ├── routes/                   # web.rs, api.rs, channels.rs
│   ├── http/
│   │   ├── handlers/             # handlers por recurso
│   │   └── middleware/           # HandleInertiaRequests e outros
│   ├── models/                   # models (User) + factories e policies
│   ├── config/                   # structs de configuração
│   ├── console/                  # comandos de console
│   └── events/ e listeners/      # eventos e listeners
├── tests/                        # testes de feature (#[laravel::test])
└── .github/workflows/ci.yml      # CI: Rust + Frontend
```

---

## Frontend: páginas e convenções

Toda página e funcionalidade de frontend vive em **`resources/js/`**. O `resources/views/app.html` é apenas a moldura HTML que carrega o Vite e monta o React; quase nunca é preciso mexer nele.

### Nomenclatura

O nome passado ao Inertia vira o caminho do arquivo: `"Home"` → `resources/js/pages/Home.tsx` e `"Posts/Show"` → `resources/js/pages/Posts/Show.tsx`. Por isso, **componentes usam PascalCase (StudlyCase)** e **pastas usam letras minúsculas**.

| O que | Onde | Exemplo |
|---|---|---|
| Página | `resources/js/pages/` | `Home.tsx`, `Dashboard.tsx`, `Admin/Users/Index.tsx` |
| Componente reutilizável | `resources/js/components/` | `Button.tsx`, `Navbar.tsx` |
| Layout compartilhado | `resources/js/layouts/` | `AppLayout.tsx`, `AdminLayout.tsx` |
| Tipos compartilhados | `resources/js/types/` | `index.ts` |

Tipos usados por uma única página ficam no próprio arquivo da página.

### `route.inertia` ou handler?

```mermaid
flowchart TD
    A["Nova página"] --> B{"Precisa de dados<br/>do servidor?"}
    B -- não --> C["route.inertia(&quot;/sobre&quot;, &quot;About&quot;)<br/>em src/routes/web.rs"]
    B -- sim --> D["Handler em src/http/handlers/recurso.rs<br/>inertia::render(&quot;Recurso/Show&quot;, props! { ... })"]
    D --> E["pub mod recurso; em handlers/mod.rs"]
    E --> F["route.get(&quot;/recurso&quot;, recurso::show)"]
    C --> G["resources/js/pages/About.tsx"]
    F --> H["resources/js/pages/Recurso/Show.tsx"]
```

A Home não precisa de dados próprios, então usa a forma recomendada pela documentação para páginas sem lógica:

```rust
// src/routes/web.rs
route.inertia("/", "Home");
```

Quando ela precisar de dados, troque por um handler:

```rust
// src/http/handlers/home.rs
use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    inertia::render("Home", props! { /* ... */ })
}

// src/routes/web.rs
route.get("/", home::show);
```

Handlers seguem as ações de recurso: `index`, `show`, `create`, `store`, `edit`, `update` e `destroy`. Quando uma operação não se encaixa nelas, crie um sub-recurso em vez de inventar funções com outros verbos.

### Props compartilhadas

`src/http/middleware/handle_inertia_requests.rs` envia a todas as páginas:

| Prop | Origem |
|---|---|
| `name` | `APP_NAME` do `.env` |
| `status` | mensagem flash da sessão |

No React, leia com `usePage().props`, como a `Home.tsx` faz com `name`.

### Boas práticas do Inertia + React

- Tipar as props de cada página de acordo com o `props!` do Rust.
- Usar `<Link>` do Inertia para links internos, nunca `<a>`.
- Usar `<Form>` do `@inertiajs/react` para formulários (CSRF, erros de validação e estado `processing` já tratados).
- Definir o título com `<Head title="..." />`.
- Configurar o tema do Tailwind v4 em `resources/css/app.css` com `@theme`. Não criar `tailwind.config.js`.

---

## Testes e qualidade

| Comando | O que faz |
|---|---|
| `cargo test` | Testes Rust (filtre por nome: `cargo test home`) |
| `cargo clippy --all-targets` | Lint do Rust |
| `cargo fmt` | Formata o Rust |
| `npm run types:check` | Checagem de tipos do TypeScript |
| `npm run check` / `npm run check:fix` | Lint e formatação do frontend |
| `npm run build` | Build de produção do frontend |

O teste da página inicial (`tests/home.rs`) confere a resposta e o componente renderizado. Se `resources/js/pages/Home.tsx` não existir, ele falha:

```rust
#[laravel::test]
async fn the_home_page_renders(app: Application) {
    app.get("/").await.assert_ok().assert_inertia().component("Home");
}
```

### CI (GitHub Actions)

```mermaid
flowchart LR
    P["push / pull request"] --> R["Job Rust<br/>(PostgreSQL 18 como serviço)"]
    P --> F["Job Frontend<br/>(Node 24)"]
    R --> R1["cargo fmt --check"] --> R2["cargo clippy -D warnings"] --> R3["cargo test"]
    F --> F1["npm ci"] --> F2["types:check"] --> F3["npm run check"] --> F4["npm run build"]
```

Antes de dar push, rode localmente os mesmos passos para não ter surpresas na CI.

---

## Solução de problemas

```mermaid
flowchart TD
    E["Erro"] --> T{"Qual?"}
    T -- "Connection refused<br/>127.0.0.1:5432" --> A["Banco parado:<br/>docker compose up -d --wait"]
    T -- "porta 5432 já em uso" --> B["Outro Postgres ativo:<br/>pare-o ou use FORWARD_DB_PORT"]
    T -- "CI: npm ci EUSAGE<br/>lock fora de sincronia" --> C["npx npm@VERSAO_DA_CI<br/>install --package-lock-only"]
    T -- "CI: cargo fmt --check" --> D["cargo fmt e commit"]
    T -- "Mudanças do frontend<br/>não aparecem" --> F["laravel dev rodando?<br/>senão npm run build"]
```

| Sintoma | Causa | Solução |
|---|---|---|
| `couldn't connect to database ... Connection refused (os error 111)` | Nada escutando na porta da `DATABASE_URL`. | `docker compose up -d --wait`. Confira com `ss -ltn \| grep 5432`. |
| Container existe mas está parado | Docker reiniciou ou foi parado. | `docker compose up -d --wait`. |
| Conflito na porta 5432 | Postgres nativo ou outro projeto usando a porta. | `docker compose stop` no outro projeto ou `FORWARD_DB_PORT`. |
| `npm ci` falha na CI com `Missing: ... from lock file` | `package-lock.json` gerado por um npm diferente do da CI. | Regenerar o lock com a mesma versão de npm da CI. |
| `Check formatting` falha na CI | Código Rust sem `cargo fmt`. | `cargo fmt` e commit. |

Comandos úteis para investigar o banco:

```shell
docker compose ps                                      # status do container
docker compose logs pgsql                              # logs do Postgres
docker compose exec pgsql psql -U postgres laravel     # console SQL
```

---

## Dicas

- **React DevTools:** se for trabalhar bastante com React, vale instalar a [extensão React DevTools](https://react.dev/link/react-devtools) no navegador. A mensagem "Download the React DevTools..." no console é só um aviso do modo de desenvolvimento.
- **"No available adapters" (WebGPU):** essa mensagem aparecia na página Welcome que vem com a instalação, porque ela tem uma animação em WebGPU. No Linux, o Chrome costuma vir com o WebGPU desligado, e a página mostra só uma imagem estática. Para ativar, acesse `chrome://flags`, ligue **Unsafe WebGPU Support**, clique em **Relaunch** e volte à aba do projeto. Não é recomendado ativar se a sua aplicação não usa esse recurso. Neste projeto, a Welcome foi substituída pela Home, então a mensagem não aparece mais.
- **Docs da versão instalada:** a crate `laravel-rust` traz a documentação completa em Markdown. Ela fica em `~/.cargo/registry/src/*/laravel-rust-0.2.0/docs/`.

---

## Referências

- [Documentação do Laravel for Rust](https://laravel.com/rust/docs)
- [Guia de instalação](https://laravel.com/rust/docs/installation)
- [Inertia](https://laravel.com/rust/docs/inertia) e [Inertia v3 (cliente)](https://inertiajs.com/docs/v3)
- [Rotas](https://laravel.com/rust/docs/routing)
- [Migrações](https://laravel.com/rust/docs/migrations)

## Licença

O Laravel for Rust é software de código aberto sob a [licença MIT](https://opensource.org/licenses/MIT).
