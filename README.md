# Bayes Platform

![Security](https://github.com/bayesimpact/bayes-platform/actions/workflows/security.yml/badge.svg)
[![DOI](https://zenodo.org/badge/1198631787.svg?v=1)](https://doi.org/10.5281/zenodo.21533360)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

**The open-source AI agent platform for public services.**

Bayes Platform lets a public or social organisation build, evaluate and run AI agents that follow
its own protocols, methods and boundaries rather than the model's defaults. Agents answer from the
organisation's own documents, cite their sources, and are reviewed by people before they go to
production. The data stays with the organisation and is never used to train third-party models.

It is developed by [Bayes Impact](https://www.bayesimpact.org), a technology nonprofit. The
[MIT licence](LICENSE) means you can deploy it on your own infrastructure, change it and keep it
if Bayes Impact disappears. There is no licence fee and no per-use cost, and development
is pooled, so an improvement funded by one organisation is available to the next.

## What it does

- **Agents grounded in your documents**: conversation agents that cite the sources of each answer,
  form agents that collect structured answers, extraction agents that turn documents and CSV files
  into data, and sub-agents an agent can delegate to.
- **Validation before production**: versions with a draft and a published state, evaluation
  datasets with LLM-judged runs compared side by side, human reviews and user feedback.
- **Analytics on what people ask**: activity per agent and per category of question, so a team
  sees where people get stuck, with retention set per workspace.
- **Plugs into what you already run**: the platform's own app, a widget or public page on any
  website, a versioned public chat API, and MCP for the assistants an organisation already uses.
  Agents can also call tools from external MCP servers.
- **Your choice of model**: self-hosted open models (Gemma, MedGemma, Qwen) or Gemini, Mistral,
  Anthropic and OpenAI.
- **Self-hosted**: one Docker image or a [Helm chart](deploy/helm/bayes-platform/README.md), any
  S3-compatible storage, and sign-in through any OpenID Connect provider (Keycloak, Auth0, Okta...).

The user documentation is the help center in [`apps/help`](apps/help). The rest of this README is
for developers: a Turbo monorepo with a NestJS API, React front ends, PostgreSQL with pgvector and
Redis-backed workers.

## Prerequisites

- **Node.js** >= 18
- **npm** >= 10.5.0 (or the version specified in `package.json`)
- **Docker** and **Docker Compose** (for local database)
- **PostgreSQL** (via Docker, see below)

## Getting Started

### 1. Install Dependencies

From the root of the repository:

```bash
npm ci
```

This installs dependencies for all workspaces (apps and packages) using the versions in `package-lock.json`.

### 2. Set Up the Database

The project uses PostgreSQL with pgvector extension. The easiest way to run it locally is via Docker Compose.

#### Start the Database

```bash
cd infra/database
docker compose up -d
```

This will:
- Start a PostgreSQL 17 container with pgvector extension
- Create two databases:
  - `caseai_connect` (main database)
  - `caseai_connect_test` (test database)
- Expose PostgreSQL on port `5432`

**Database Credentials:**
- Host: `localhost`
- Port: `5432`
- User: `admin`
- Password: `passpass`
- Main Database: `caseai_connect`
- Test Database: `caseai_connect_test`

#### Grafana on the analytics schema (optional)

The compose stack also has a Grafana at [http://localhost:3300](http://localhost:3300)
(no login) with the `Platform activity` dashboard on the `analytics` schema:
activity per workspace, never a user or a conversation (see
[docs/analytics-schema.md](docs/analytics-schema.md)). The datasource is
provisioned from `infra/database/grafana`, the dashboards are the JSON files of
`deploy/helm/bayes-platform/dashboards`, the same the chart ships to the cluster;
a change made in the UI is lost at the next start, export the JSON and commit it.
It reads the `connect` database, or the one named by `GRAFANA_DATABASE` in
`infra/database/.env`.

```bash
cd infra/database
docker compose up -d --no-recreate grafana   # --no-recreate keeps the running database untouched
cd ../.. && make analytics-dev-role          # once, after the migrations: the read-only role Grafana uses
```

#### LLM traces in Phoenix (optional)

An OpenTelemetry Collector (`deploy/helm/bayes-platform/files/otel-collector.yaml`, the same traces
pipeline as the gateway of the clusters) and Phoenix at
[http://localhost:6060](http://localhost:6060) (port 6006 belongs to the web
app's Storybook). Start them, then set in `apps/api/.env`:
`OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` and
`TRACE_URL_TEMPLATE=http://localhost:6060/redirects/sessions/{traceId}`.

```bash
cd infra/database
docker compose --profile traces up -d --no-recreate otel-collector phoenix
```

#### Invitation emails in Mailpit (optional)

Mailpit is a fake SMTP server: it catches every email and sends none. The
invitation emails show up at [http://localhost:8025](http://localhost:8025).
Start it, then set in `apps/api/.env`: `SMTP_HOST=localhost`, `SMTP_PORT=1025`
and `SMTP_FROM=Platform <no-reply@connect.localhost>`. Without `SMTP_HOST` the
API sends no email.

```bash
cd infra/database
docker compose --profile mail up -d --no-recreate mailpit
```

#### Profiles of the dev stack

`infra/database/docker-compose.yaml` is the one compose project of the local
stack (`connect-db`). A plain `docker compose up -d` starts pgvector and redis;
the other services start with their profile, from `infra/database`:

| Profile | Services | Start |
|---|---|---|
| (default) | pgvector, redis | `docker compose up -d` |
| `mail` | Mailpit, http://localhost:8025 | `docker compose --profile mail up -d --no-recreate mailpit` |
| `keycloak` | Keycloak, http://localhost:8080 ([README](infra/keycloak/README.md)) | `docker compose --profile keycloak up -d --no-recreate keycloak` |
| `oidc-picker` | oidc-picker, the local sign-in, http://localhost:5556 ([README](infra/oidc-picker/README.md)) | `docker compose --profile oidc-picker up -d --no-recreate oidc-picker` |
| `traces` | otel-collector, Phoenix, http://localhost:6060 | `docker compose --profile traces up -d --no-recreate otel-collector phoenix` |
| `analytics` | Grafana, http://localhost:3300 | `docker compose --profile analytics up -d --no-recreate grafana` |
| `router` | Traefik, which routes the worktree environments on http://*.connect.localhost:8800 | `docker compose --profile router up -d --no-recreate traefik` |
| `bull-board` | Bull Board, http://localhost:3400 ([README](infra/bull-board/README.md)) | `docker compose --profile bull-board up -d --no-recreate bull-board` |

The `router` profile serves every `*.connect.localhost` host on
http://127.0.0.1:8800 (`ROUTER_PORT` in `infra/database/.env`): the worktree
environments, plus http://phoenix.connect.localhost:8800,
http://mail.connect.localhost:8800, http://grafana.connect.localhost:8800, the
files of the SeaweedFS document storage at http://seaweedfs.connect.localhost:8800 and
Traefik's own dashboard at http://traefik.connect.localhost:8800/dashboard/.
Chrome and Firefox resolve `*.localhost` by themselves; Safari does not. On the
dev VM, forward port 8800 to your laptop (VS Code does it, with the settings of
`.vscode/settings.json`). It can also serve them in https on a domain of yours:
see "HTTPS on a domain of your own" in
[infra/worktree/README.md](infra/worktree/README.md).

Keycloak and Dex used to have their own compose projects. If one of them still
runs from there, stop it once: `docker compose -p connect-keycloak down` or
`docker compose -p connect-dex down`. The `dex` profile is gone: oidc-picker replaced
Dex, and a `dex` container left from it is stopped with
`docker rm -f connect-db-dex-1`.

The services that were running come back after a reboot, until you stop them
with `docker compose stop <service>`, except Keycloak and Grafana, which you
start on demand. Postgres accepts 500 connections, for the main checkout,
worktree environments and parallel test runs at once.

#### Worktree environments

Each git worktree can run its own environment, side by side: every dev server in containers,
databases copied from yours, its own Redis, sign-in and Phoenix project, and URLs such as
http://fix-sidebar.connect.localhost:8800. [infra/worktree/README.md](infra/worktree/README.md)
describes what an environment is made of.

#### Stop the Database

```bash
cd infra/database
docker compose down
```

#### View Database Logs

```bash
cd infra/database
docker compose logs -f
```

### 3. Configure Environment Variables

#### API Environment Variables

Copy the example environment file:

```bash
cd apps/api
cp .env-example .env
```

Edit `.env` with your configuration:

```bash
# Timezone
TZ='UTC'

# OpenTelemetry (optional, for traces and metrics)
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
TRACE_URL_TEMPLATE=https://traces.example.org/redirects/sessions/{traceId}

# Database
DATABASE_URL=postgresql://admin:passpass@localhost:5432/caseai_connect

# OpenID Connect provider (local oidc-picker: see infra/oidc-picker/README.md)
OIDC_ISSUER_URL=http://localhost:5556
WEB_OIDC_CLIENT_ID=platform-web
```

**Required variables:**
- `DATABASE_URL` - PostgreSQL connection string
- `OIDC_ISSUER_URL` - Issuer of the OpenID Connect provider, equal to the `iss` claim of the access tokens
- `OIDC_AUDIENCE` - Expected `aud` claim, when the provider sets one
- `OAUTH_SIGNING_PRIVATE_KEY` / `OAUTH_SIGNING_PUBLIC_KEY` - RS256 PEM pair that signs the OAuth access tokens of MCP clients and apps (literal `\n` is accepted)

**Optional variables:**
- `VLLM_<MODEL>_URL` / `VLLM_<MODEL>_APIKEY` - OpenAI-compatible endpoint of each self-hosted LLM (see `.env-example`)
- `GOOGLE_VERTEX_PROJECT`, `GOOGLE_VERTEX_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS` - Only for the Vertex AI models (Gemini, `gemini-embedding-001`)
- `OTEL_EXPORTER_OTLP_ENDPOINT` - OpenTelemetry Collector that receives traces and metrics over OTLP (nothing is exported when unset)
- `TRACE_URL_TEMPLATE` - Link to a trace in the trace backend, `{traceId}` is replaced by our trace id
- `OIDC_ALLOW_EMAIL_LINKING` / `OIDC_TRUST_UNVERIFIED_EMAIL` - How a first sign-in is linked to the account of someone invited by email (see [ADR 0021](docs/adr/0021-generic-oidc-and-access-by-email.md))
- `OIDC_AUTHORIZATION_PARAMS` - Extra authorize parameters as a JSON object, for example `{"organization":"org_XXX"}` for an Auth0 organization

Upgrading a `.env` from Auth0: see [docs/upgrading/auth0-to-oidc.md](docs/upgrading/auth0-to-oidc.md).

**Local sign-in:** start the oidc-picker (`docker compose --profile oidc-picker up -d
--no-recreate oidc-picker` from `infra/database`). Its sign-in page lists people: click one to sign
in as them, without a password. On a fresh checkout, sign in as the sample `admin@example.org`, then
give it a platform role. To list the people of your database instead, write
`infra/oidc-picker/config.local.yaml` (the team's worktree tooling writes it for you): every account
keeps its data. See [infra/oidc-picker/README.md](infra/oidc-picker/README.md).

#### Web Environment Variables

```bash
cd apps/web
cp .env-example .env
```

Edit `.env`:

```bash
# The private API lives under /api on the API origin
VITE_API_URL=http://localhost:3000/api

# OpenID Connect provider and the public client of the web app
VITE_OIDC_AUTHORITY=http://localhost:5556
VITE_OIDC_CLIENT_ID=platform-web
```

**Optional — in-platform help chat:**

Set these two variables to embed a floating help chat bubble inside the Studio. The bubble uses the Bayes platform embed widget, so the target agent must have its embed config enabled and `VITE_AGENT_WIDGET_URL`'s origin listed in `allowedOrigins`.

| Variable | Description |
|---|---|
| `VITE_HELP_AGENT_EMBED_TOKEN` | Embed token of the help agent (found in the agent's Embed tab in the Studio). When absent, no bubble is shown. |
| `VITE_HELP_AGENT_EMBED_COLOR` | Optional hex color for the launcher button (e.g. `#f18c6e`). Falls back to the launcher's default when not set. |

#### Theming

Visual branding (logo, favicon, primary color) is controlled by static files in `apps/web/public/theme/`:

| File | Purpose |
|------|---------|
| `theme.css` | CSS overrides — primarily `--primary` (the accent color used across the UI) |
| `logo.svg` | Logo displayed in the sidebar, navbar, and onboarding screen |
| `favicon.svg` | Browser tab icon |

The repository ships a dev default (purple accent, placeholder logo). The browser reads the three files at runtime, so a deployment replaces them without rebuilding: the Helm chart mounts them from `web.theme`, a static host copies them over `dist/theme/`. No env vars or code changes needed.

The help center (`apps/help`) works the same way with one file, `apps/help/public/theme/theme.css`, which sets `--brand-primary` (the accent of its feature walkthroughs); the chart mounts it from `help.theme`.

### 3.1 Install Docling for Worker Extraction (macOS, Linux, Windows)

The embedding worker uses Docling in-process for document extraction.

- Extraction logic: `apps/api/src/domains/documents/embeddings/document-text-extractor.service.ts`
- Worker startup health check: `apps/api/src/workers-main.ts`
- Shared Docling helpers: `apps/api/src/external/docling`

Install Docling on your machine so `docling` is available in `PATH`.

**macOS**

```bash
python3 --version
python3 -m pip install --upgrade pip
python3 -m pip install docling
docling --version
```

**Linux**

```bash
python3 --version
python3 -m pip install --upgrade pip
python3 -m pip install docling
docling --version
```

If your distro blocks global Python installs, use a virtual environment:

```bash
python3 -m venv .venv-docling
source .venv-docling/bin/activate
python3 -m pip install --upgrade pip
python3 -m pip install docling
docling --version
```

**Windows (PowerShell)**

```powershell
py --version
py -m pip install --upgrade pip
py -m pip install docling
docling --version
```

If `docling` is not recognized, restart the terminal and make sure your Python Scripts directory is in `PATH`.

### Embedding models (optional, feature flag `embedding-models`)

Each project embeds its documents with the models it enabled, starting with those of `DOCUMENT_EMBEDDING_MODELS`. With the flag, a project can add others, such as the open-weight BAAI/bge-m3, served by any server of the OpenAI embeddings API (`POST /v1/embeddings`). On a laptop, Ollama or Infinity serve bge-m3; on a GPU, vLLM with `--runner pooling`. Point the API and the workers at it:

```bash
# apps/api/.env
EMBEDDER_BGE_M3_URL=http://localhost:11434   # the server's base URL, without /v1
EMBEDDER_BGE_M3_MODEL=bge-m3                  # Ollama's name for it; unset for vLLM
WORKER_QUEUE_NAMES=...,project-embedding-reembed
```

Then toggle the `embedding-models` flag on the project in the back-office, enable the model from an agent's Model tab, and pick it for the agent or make it the project's default. See ADR 0028.

Docling-related environment variables:

- `DOCUMENT_EXTRACTOR_DOCLING_ENABLED` (default: `true`)
- `DOCUMENT_CHUNKER_COMMAND` (optional path override for `apps/api/bin/document_chunker`)
- `DOCUMENT_EXTRACTOR_DOCLING_TIMEOUT_MS` (default: `60000` for extraction; worker health check uses `10000` fallback if unset)

### 4. Run Database Migrations

Before running the API, you need to apply database migrations:

```bash
cd apps/api
npm run migration:run
```

This will apply all pending migrations to the `caseai_connect` database.

The analytics migration creates a database role, which needs `CREATEROLE` on the
migration user. A database created from the current `infra/database/sql/common.sql`
has it. One created before that line does not: init scripts do not run again, and
the migration fails with `permission denied to create role`. Grant it once, then
run the migration again:

```bash
make db-grant-createrole
```

**Migration Commands:**

- `npm run migration:run` - Run all pending migrations
- `npm run migration:revert` - Revert the last migration
- `npm run migration:show` - Show migration status
- `npm run migration:generate -- -n MigrationName` - Generate a new migration from entity changes
- `npm run migration:create -- migrations/MigrationName` - Create an empty migration file

### 5. Set Up HTTPS with `connect.localhost` (Recommended)

OIDC redirects work best with a stable local domain and HTTPS. Both the API and web app auto-detect certificates and enable HTTPS when they are present.

#### 5.1 No hosts-file update needed

You do **not** need to update your hosts file:

- **macOS / Linux**: no `/etc/hosts` change required
- **Windows**: no `%SystemRoot%\System32\drivers\etc\hosts` change required

#### 5.2 Generate a self-signed certificate

Create the certificate directory and generate a certificate valid for both `localhost` and `connect.localhost`:

**Windows:**: install openssl if not already installed (by ex from :https://slproweb.com/products/Win32OpenSSL.html)

```bash
mkdir -p apps/api/.certs

openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout apps/api/.certs/key.pem \
  -out apps/api/.certs/cert.pem \
  -days 365 \
  -subj "/CN=connect.localhost" \
  -addext "subjectAltName=DNS:connect.localhost,DNS:localhost,IP:127.0.0.1,IP:::1"
```

> **Note**: The `.certs/` directory is shared between the API and the web app. Vite reads certs from `apps/api/.certs/` (see `apps/web/vite.config.ts`). The `*.pem` files are already in `.gitignore`.

#### 5.3 Trust the certificate on your system

Browsers reject self-signed certificates by default. You need to add the certificate to your system's trust store.

**macOS:**

```bash
sudo security add-trusted-cert -d -r trustRoot \
  -k /Library/Keychains/System.keychain \
  apps/api/.certs/cert.pem
```

After running this command, restart your browser. The certificate will be trusted system-wide.

**Windows:**

```powershell as administrator
certutil.exe -addstore -f "Root" "./apps/api/.certs/cert.pem"
Import-Certificate -FilePath "<SET ROOT HERE>\apps\api\.certs\cert.pem" -CertStoreLocation "Cert:\LocalMachine\Root"
```
Then restart your computer

**Linux (Ubuntu/Debian):**

```bash
sudo cp apps/api/.certs/cert.pem /usr/local/share/ca-certificates/connect-localhost.crt
sudo update-ca-certificates
```

> **Tip**: If you see "Your connection is not private" in Chrome after trusting the cert, try visiting `https://connect.localhost:3000` directly in the browser first and accepting the certificate, then reload the web app.

#### 5.4 Update environment variables for HTTPS

Once HTTPS is set up, update your `.env` files to use `https://connect.localhost`:

**`apps/web/.env`:**

```bash
VITE_API_URL=https://connect.localhost:3000/api
```

**Identity provider:** the web app client must allow `https://connect.localhost:5173` as redirect URI, post-logout redirect URI and web origin. The local oidc-picker's sample configuration accepts it. A `config.local.yaml` lists every origin of `FRONTEND_URL` as a redirect URI.

### 6. Run the Projects Locally

#### Run All Projects (Development Mode)

From the root:

```bash
npm run dev
```

This will start all apps in watch mode using Turbo.

- **With HTTPS** (certs present): API at `https://connect.localhost:3000`, web at `https://connect.localhost:5173`
- **Without HTTPS** (no certs): API at `http://localhost:3000`, web at `http://localhost:5173`
- **API paths**: the private API is served under `/api` (`/api/healthz`, `/api/organizations/...`) and the public chat API under `/public`. `/public` is the stable public surface: an incompatible change would become `/public/v1`, never a move under `/api`. In the `app` image the web front is served at `/` on the same origin.
- **PDF converter** (Go): `http://localhost:3002`, with the PDF export MCP endpoint at `/mcp`. Started when Go is installed and `apps/pdf-converter/.env` exists (copy `.env-example`), skipped otherwise. See [apps/pdf-converter/README.md](apps/pdf-converter/README.md).

#### Run Individual Projects

**API:**

```bash
cd apps/api
npm run dev
```

**Web frontend:**

```bash
cd apps/web
npm run dev
```

#### Storybook

Each front end has its own Storybook, which renders screens and components with sample data, without the API or a login:

| Package | Command | URL |
|---------|---------|-----|
| `apps/web` | `cd apps/web && npm run storybook` | `http://localhost:6006` |
| `apps/agent-widget` | `cd apps/agent-widget && npm run storybook` | `http://localhost:6007` |
| `packages/ui` | `cd packages/ui && npm run storybook` | `http://localhost:6008` |

#### Storybook MCP servers for Claude Code

`.mcp.json` declares two MCP servers, served by the Storybook MCP addon: `storybook-web` (`apps/web`, port 6006) and `storybook-ui` (`packages/ui`, port 6008). They let Claude Code read component docs, find the stories of a changed file and link to a story. The `storybook-screenshot` skill uses them alongside its own screenshot script.

1. Approve both servers when Claude Code asks, the first time you open the repo, or later from `/mcp`.
2. Start the matching Storybook: a server only connects while its Storybook runs.
3. If Storybook started after Claude Code, reconnect the server from `/mcp`.

If you had registered them yourself with `claude mcp add`, remove those copies with `claude mcp remove storybook-web -s local` (and `storybook-ui`): a local entry overrides the shared one.

### Docker Smoke Test (API + Workers + PG + Redis)

Use this when you want to validate that both runtime images boot correctly with Postgres and Redis.

From the repository root:

```bash
# Build images and start smoke stack
make docker-smoke-up PROJECT=connect REGION=eu

# Check service status and fail if api/workers exited
make docker-smoke-check PROJECT=connect REGION=eu

# Inspect logs
make docker-smoke-logs PROJECT=connect REGION=eu

# Tear down stack and volumes
make docker-smoke-down PROJECT=connect REGION=eu
```

Notes:

- The smoke stack is defined in `infra/docker-compose.api-workers-smoke.yaml`.
- API uses Docker target `api-runtime`; workers ship as two images — `cpu-workers-runtime` (no Docling) and `gpu-workers-runtime` (Docling). Both run the same entrypoint; queue selection is per-instance via `WORKER_QUEUE_NAMES`.
- Smoke stack ports:
  - API: `http://localhost:3003`
  - Postgres: `localhost:55432`
  - Redis: `localhost:56379`

### Deploy on Kubernetes

A Helm chart installs the full platform (API, workers, front ends, PDF converter) on any Kubernetes cluster, with bundled Postgres and Redis or with managed services. See [deploy/helm/bayes-platform/README.md](deploy/helm/bayes-platform/README.md).

Global roles are granted by an operator, never at sign-in: `platformSuperadmins` in the chart values (grant only, applied at every upgrade), then `npm run platform-role -- grant|revoke|list --email <email> [--role <role>]` (or the same script from the runtime image).

## Running Tests

### Run All Tests

From the root:

```bash
npm run test
```

### Run API Tests

```bash
cd apps/api
npm test
```

### Run Tests in Watch Mode

```bash
cd apps/api
npm run test:watch
```

### Run E2E Tests

The API e2e tests live next to each domain, in `src/**/e2e-tests/`, and run with the other API tests (`npm run test` or `npm run test:parallel`).

### Run the Browser Journeys

[apps/e2e](apps/e2e) replays in a real browser what a person does in the apps, on the real API and
database, with the test model. They run by hand: no merge and no release waits for them.

[apps/e2e/README.md](apps/e2e/README.md) says how to write one, by recording your clicks for example.

The app must run first. The first time, install the browser with `npx playwright install chromium`.

| Command | Use |
|---|---|
| `npm run e2e` | All the journeys |
| `npm run e2e -- conversation` | The journeys whose file name matches |
| `npm run e2e:ui` | Watch each step and go back in time |

| Variable | Default |
|---|---|
| `E2E_USER_EMAIL`: who signs in | `admin@example.org` |
| `E2E_TESTER_EMAIL`: the second person, whom a review campaign invites | `member@example.org` |
| `E2E_SECOND_REVIEWER_EMAIL`: a third person, who reviews the same session | `reviewer@example.org` |
| `E2E_BASE_URL`: the app | The worktree's environment, else `https://connect.localhost:5177` |
| `E2E_WIDGET_URL`: the chat widget | The worktree's environment, else `https://connect.localhost:5175` |
| `E2E_OIDC_ISSUER_URL`: its sign-in page | The worktree's environment, else `http://localhost:5556` |

The three people sign in through `oidc-picker`, without a password: in a worktree's environment,
give emails its sign-in page lists. It lists the users of the environment's database, so the third
person must be one of them. The first one needs the right to create an organization the first
time: the journeys keep one, named "E2E". Each journey deletes the workspace it creates.

A journey in Evaluation needs every app on one address, as the app image and a worktree's environment
have, the latter with its `desk` and `eval` profiles on. The dev servers of the main checkout give
each app its own port: only the Desk's journeys run there. A journey in the chat widget needs the
widget served on a host of its own: the app image serves it, and a worktree's environment runs it
with its `agent-widget` profile on; on the main checkout's dev servers, start the widget's dev
server too, as `apps/e2e/README.md` says.

To run them on GitHub, open the Actions tab, choose "End-to-end journeys", then "Run workflow". The
run builds the app image of the branch you pick, or tests the published image whose tag you
give: `main`, or a release from 26.11.5 on, since the journeys call routes the older ones lack.
The report of the run, with the trace of each failure, is kept 7 days. The same stack starts on your
machine with [infra/e2e/docker-compose.yaml](infra/e2e/docker-compose.yaml).

### Test Database Setup

The test database (`caseai_connect_test`) is automatically created when you start the Docker Compose service. Before running tests, make sure migrations are applied to the test database:

```bash
cd apps/api
npm run migration:test:run
```

**Test Migration Commands:**

- `npm run migration:test:run` - Run migrations on test database
- `npm run migration:test:revert` - Revert last migration on test database
- `npm run migration:test:show` - Show migration status on test database

**Note:** Tests use a separate database (`caseai_connect_test`) to avoid interfering with development data. The test database configuration is loaded from `apps/api/.env.test` (if it exists) or uses the same connection string with a different database name.

## Creating Migrations

### Generate Migration from Entity Changes

If you've modified TypeORM entities and want TypeORM to generate the migration automatically:

```bash
cd apps/api
npm run migration:generate -- -n MigrationName
```

This will create a new migration file in `apps/api/src/migrations/` based on the differences between your entities and the current database schema.

**Example:**

```bash
npm run migration:generate -- -n AddUserEmailIndex
```

### Create Empty Migration

If you need to write a custom migration manually:

```bash
cd apps/api
npm run migration:create -- migrations/AddCustomFeature
```

This creates an empty migration file that you can fill in with your custom SQL or TypeORM migration code.

**Example Migration Structure:**

```typescript
import type { MigrationInterface, QueryRunner } from "typeorm"

export class AddCustomFeature1234567890000 implements MigrationInterface {
  name = "AddCustomFeature1234567890000"

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Your migration code here
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Your rollback code here
  }
}
```

### Migration Best Practices

1. **Always test migrations** on the test database first:
   ```bash
   npm run migration:test:run
   ```

2. **Check migration status** before applying:
   ```bash
   npm run migration:show
   ```

3. **Write reversible migrations** - always implement the `down()` method to allow rollbacks.

4. **Use transactions** - TypeORM runs migrations in transactions by default, so if a migration fails, it will be rolled back.

5. **Test rollbacks**:
   ```bash
   npm run migration:revert
   ```

## Code Quality

### Linting and Formatting

From the root:

```bash
# Check and auto-fix linting and formatting issues
npm run biome:check

# Check only (CI mode)
npm run biome:ci

# Format only
npm run format
```

### Type Checking

From the root:

```bash
npm run typecheck
```

## Project Structure

```
bayes-platform/
├── apps/
│   ├── api/              # NestJS API and the BullMQ workers
│   ├── web/              # React front end: the Studio, where agents are built
│   ├── studio/           # The new Studio (the playground), being rebuilt on the ADR 0031 stack
│   ├── desk/             # The Desk, where people use the agents
│   ├── eval/             # Evaluation
│   ├── agent-widget/     # The chat widget and public page partners embed
│   ├── help/             # The bilingual help center (Astro)
│   ├── e2e/              # The browser journeys (Playwright)
│   └── pdf-converter/    # Document conversion service
├── packages/             # Shared contracts, UI and libraries (see docs/frontend/shared-packages.md)
├── infra/                # Local stack: database, sign-in, worktree environments
├── deploy/helm/          # Helm chart for Kubernetes
└── docs/                 # Architecture, ADRs and API contracts
```

## Troubleshooting

### Database Connection Issues

1. **Check if Docker is running:**
   ```bash
   docker ps
   ```

2. **Verify database is accessible:**
   ```bash
   psql postgresql://admin:passpass@localhost:5432/caseai_connect
   ```

3. **Check database logs:**
   ```bash
   cd infra/database
   docker compose logs -f
   ```

### Migration Issues

1. **Migration fails to run:**
   - Check that the database is running
   - Verify `DATABASE_URL` in `.env` is correct
   - Check migration files for syntax errors

2. **Migration already applied:**
   - Check migration status: `npm run migration:show`
   - If needed, revert and re-run: `npm run migration:revert && npm run migration:run`

### HTTPS / Certificate Issues

1. **"Your connection is not private" in Chrome:**
   - Make sure you trusted the certificate (see step 5.3)
   - Try visiting `https://connect.localhost:3000` directly and accepting the certificate
   - Restart your browser after trusting the certificate
   - On macOS, verify the cert is trusted: `security find-certificate -c "connect.localhost" /Library/Keychains/System.keychain`

2. **CORS errors with `https://connect.localhost`:**
   - The API's CORS config already allows `https://connect.localhost:5173`. If you still get CORS errors, the browser may be blocking the request because it doesn't trust the API's certificate.
   - Visit `https://connect.localhost:3000` directly and accept the certificate, then reload the web app.

3. **Certificate expired:**
   - Regenerate the certificate (step 5.2) and re-trust it (step 5.3).

4. **App falls back to HTTP:**
   - Make sure the cert files exist at `apps/api/.certs/key.pem` and `apps/api/.certs/cert.pem`.
   - Both the API (`main.ts`) and web (`vite.config.ts`) auto-detect certs — if the files are missing, they silently fall back to HTTP.

### Port Already in Use

If port 3000 is already in use:

1. Find the process using the port:
   ```bash
   lsof -i :3000
   ```

2. Kill the process or change the port in `apps/api/src/main.ts`

## Additional Resources

- [NestJS Documentation](https://docs.nestjs.com)
- [TypeORM Documentation](https://typeorm.io)
- [Turbo Documentation](https://turbo.build/repo/docs)
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)

## Citing & credit

Publishing about agents you built on the **Bayes Platform**? Please **cite** it and
add a one-line **acknowledgment** — see
[`CITING.md`](CITING.md). Using the platform doesn't require co-authorship; `CITING.md`
explains when co-authorship is (and isn't) appropriate. GitHub's "Cite this repository"
button (from [`CITATION.cff`](CITATION.cff)) exports a ready BibTeX/APA citation.
