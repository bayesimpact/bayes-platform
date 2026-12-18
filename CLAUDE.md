# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Structure

This is a Turborepo monorepo with the following structure:

- `apps/api` - NestJS backend application (runs on port 3000)
- `apps/pdf-converter` - Go service rendering PDFs to PNG page images in the platform bucket (S3-compatible) for image-only LLMs (Gemma, MedGemma), runs on port 3002 and serves the PDF export MCP endpoint at `/mcp`; `npm run dev` starts it when Go is installed and `apps/pdf-converter/.env` exists
- `apps/desk` - The Desk, rebuilt on the frontend stack of ADR 0031 (Vite, TanStack Router and Query, shadcn on Base UI, Lingui), runs on port 5177 at `/app/`; see `apps/desk/AGENTS.md`
- `apps/eval` - Evaluation, rebuilt on the same frontend stack of ADR 0031, runs on port 5179 at `/eval/`; see `apps/eval/AGENTS.md`
- `apps/studio` - The Studio, being rebuilt on the same frontend stack of ADR 0031 and called the playground, runs on port 5181 at `/playground/`, beside the Studio of `apps/web` at `/studio/`, which links each agent to it: the frame, the command center, an agent's playground, settings and versions, and the pages about an agent, while `apps/web` still holds the Studio people use and the pages of a project; see `apps/studio/AGENTS.md`
- `apps/web` - Vite + React frontend application (runs on port 5173)
- `apps/agent-widget` - The chat widget partners embed: its page, and the launcher script their pages load
- `apps/e2e` - The browser journeys (Playwright), on the real API and database with the test model, started by hand: `npm run e2e`, or the "End-to-end journeys" workflow on GitHub. See "Run the Browser Journeys" in `README.md`
- `packages/@bayes-platform/api-contracts` - Shared API contracts and DTOs
- `packages/@bayes-platform/desk-contracts` - The Desk's contracts: its `desk/` routes and their Zod schemas. `apps/desk` reads its source and checks each response; `apps/api` requires its CommonJS build and checks each request and each JSON response with the same schemas
- `packages/@bayes-platform/eval-contracts` - Evaluation's contracts: its `eval/` routes and their Zod schemas. `apps/eval` reads its source and checks each response; `apps/api` requires its CommonJS build and checks each request and each JSON response with the same schemas
- `packages/@bayes-platform/studio-contracts` - The new Studio's contracts: the routes of the API it calls, at their existing paths, and the Zod schemas of what it reads. `apps/studio` reads its source; the API does not require it yet
- `packages/@bayes-platform/{permissions,schema-route,chat-contracts,sign-in,api-client,frontend-lib,chat,app-ui,frontend-config,mcp-app-host}` - The shared packages: no app owns them, and the apps of the ADR 0031 stack (the Desk, Evaluation) import them, the API, `apps/web` and `apps/agent-widget` too for some. `docs/frontend/shared-packages.md` is the one list of them: what each one holds, who imports it, what it may depend on, what it must not hold and what to run after a change. Read a package's row before you change it, and follow its last section before you add one
- `packages/@repo/typescript-config` - Shared TypeScript configurations
- `packages/@bayes-platform/ui` - Shared React component library

## Development Commands

All commands should be run from the root directory using Turbo (via npm scripts):

### Development
- `npx turbo dev` - Start all applications in development mode
- `npx turbo dev --filter=api` - Start only the API application
- `npx turbo dev --filter=web` - Start only the web application

### Building
- `npx turbo build` - Build all applications and packages
- `npx turbo build --filter=api` - Build only the API application
- `npx turbo build --filter=web` - Build only the web application

### Testing
- `npx turbo test` - Run all tests
- `npx turbo test --filter=api` - Run API tests only
- `npx turbo test --filter=web` - Run web tests only

### Code Quality
- `npx turbo lint` - Lint all packages and applications

### TypeScript Compilation Check
- `cd apps/api && npx tsc --noEmit` - Check API TypeScript without emitting files
- `cd apps/web && npx tsc --noEmit` - Check web TypeScript without emitting files

## Architecture Notes

### API Application
- Built with NestJS framework
- Entry point: `apps/api/src/main.ts`
- Main module: `apps/api/src/app.module.ts`
- Modular structure with feature-based modules under `apps/api/src/domains/`
- Uses dependency injection and decorators pattern
- See `apps/api/CLAUDE.md` for detailed API rules

### Desk Application
- The first app rebuilt on the stack of [ADR 0031](docs/adr/0031-frontend-stack-for-agent-built-apps.md): an app of its own that shares no code with `apps/web` beyond the shared packages. It calls only its own endpoints, under `desk/` (one exception, a library file link, is named in `apps/desk/AGENTS.md`), which `apps/api/src/domains/desk/` serves with `@SchemaRoute` (see `apps/api/CLAUDE.md`)
- Its rules: `docs/frontend/conventions.md`, shared by every app of that stack, and `apps/desk/AGENTS.md`
- Its gate: `npm run check -w @bayes-platform/desk`, on top of the completion criteria below

### Evaluation Application
- The second app rebuilt on the stack of [ADR 0031](docs/adr/0031-frontend-stack-for-agent-built-apps.md): an app of its own that shares no code with `apps/web` beyond the shared packages. It calls only its own endpoints, under `eval/` (one exception, a library file link, is named in `apps/eval/AGENTS.md`), which `apps/api/src/domains/eval/` serves with `@SchemaRoute` (see `apps/api/CLAUDE.md`)
- Its rules: `docs/frontend/conventions.md`, shared by every app of that stack, and `apps/eval/AGENTS.md`
- Its gate: `npm run check -w @bayes-platform/eval`, on top of the completion criteria below

### Studio Application (new)
- The third app on the stack of [ADR 0031](docs/adr/0031-frontend-stack-for-agent-built-apps.md), set up to replace the Studio of `apps/web` feature by feature: an app of its own that shares no code with `apps/web` beyond the shared packages. It has no endpoints of its own yet: it calls the existing API routes its contracts declare (`docs/frontend/conventions.md`, "Endpoints")
- Its rules: `docs/frontend/conventions.md`, shared by every app of that stack, and `apps/studio/AGENTS.md`
- Its gate: `npm run check -w @bayes-platform/studio`, on top of the completion criteria below

### Web Application
- Vite + React (SPA) with React Compiler enabled via `babel-plugin-react-compiler`
- Redux for state management with feature-based slices/thunks/selectors
- Integrates with shared UI component library from `@bayes-platform/ui`
- Entry point: `apps/web/src/main.tsx`
- See `apps/web/CLAUDE.md` for detailed web rules

### API contracts
- `api-contracts`: DTOs and route definitions shared between API and web
  - All DTOs consolidated per domain: `packages/api-contracts/src/{domain}/{domain}.dto.ts`
  - All routes defined with `defineRoute` in `*.routes.ts` files
  - Everything exported from `packages/api-contracts/src/index.ts`
- All packages use TypeScript with strict configuration
- API tests run on Jest with `@swc/jest` (`apps/api/jest.config.js`), web tests on Vitest

## Public API contract

The routes under `PUBLIC_PATH_PREFIX` (`/public/...`) are a frozen contract with external integrators. Read `docs/public-api-contract.md` before touching `packages/api-contracts/src/public-chat/`, the public chat controller, guards, CORS or the public help pages. No change without a maintainer's written go and the `public-contract-approved` label.

## Architecture decisions and skills

Decisions live in `docs/adr/`. Two of them apply to every API change, and each has a skill that walks through the steps:

- **Authorization** follows [ADR 0019](docs/adr/0019-rbac-permission-catalog.md). A permission is one string declared in `packages/permissions` (`@bayes-platform/permissions`, which `api-contracts` re-exports), granted on a role in the RBAC catalog, checked on the route with `@CheckPermission`, and used through `PermissionService` to list what the caller can see. Use the `rbac` skill, then `check-permission-matrix`. ADR 0004 and ADR 0013 are superseded: do not implement the three membership tables, role checks inside services, or an org-wide `project.read` grant.
- **Persistence** follows [ADR 0020](docs/adr/0020-custom-repositories.md). A service never imports TypeORM. It calls a named method on an `{Entity}Repository` provider, and transactions come from `transactionService.run()` in the service. Use the `custom-repository` skill. Many existing services still inject `Repository<T>`. Do not copy them.

Working plans and design specs written while a feature is built, such as the ones the superpowers plugin writes to `docs/superpowers/`, stay on your machine: git ignores that folder, so do not commit them elsewhere either. A decision that must outlast the feature goes into an ADR.

## Package Management

- Uses npm workspaces for monorepo management
- Private packages with internal dependencies using `*` version specifier
- Engines requirement: Node.js >= 18

### TypeScript 7 and 6 side by side

`tsc` is TypeScript 7 (the native compiler), declared once at the root as `"@typescript/native": "npm:typescript@^7"`. It only type-checks and emits, since TypeScript 7 has no JavaScript API yet. The root `typescript` dependency is an alias of `@typescript/typescript6`, so tools that `require("typescript")` (dependency-cruiser, Astro, Storybook) still get the 6.0 API. Do not add `typescript` to a workspace or reinstall it under its own name: that brings back a second `tsc` that shadows TypeScript 7. The API never loads the compiler: it builds, runs and tests through SWC (`apps/api/.swcrc`).

## Changelog

Any edit to `CHANGELOG.md` follows `docs/changelog.md`, whether or not a skill is invoked. Read it before you write an entry: it is the single source of the changelog rules.

## Git

- Use semantic commit messages consistent with the repo history: `feat: ...`, `fix: ...`, `chore: ...`.
- Use scoped variants only when they match existing history and add clarity.
- This repository is **public**. Never mention private GitHub repos (especially `bayesimpact/internal-issues`) in commits, PR titles/bodies, comments, docs, or `Closes`/`Refs`/`Fixes` trailers. Link public `bayes-platform` issues only, or omit the reference.
- An issue or an issue comment on this repository is public too: it names no client, partner or confidential project, and it holds no internal URL, secret or client identifier. Describe the case in generic terms.

## Working in a Worktree (Claude Code)

Claude Code worktrees live under `.claude/worktrees/`. Gitignored config (`.env`, `.env.test`, root `dontsave/*.json`, `apps/api/.certs/*.pem`) is copied in automatically via `.worktreeinclude`.

A worktree can run its own dev environment, described in `infra/worktree` (see its README): every dev server in containers, with databases copied from the main checkout's (`connect_wt_<name>` and `connect_wt_<name>__test`), its own Redis, and URLs on `http://<name>.connect.localhost:8800`, or `https://<name>.<DEV_DOMAIN>` when the shared stack sets `DEV_DOMAIN` (see "HTTPS on a domain of your own" in that README). A worktree has one when `infra/worktree/.env` exists, and its `WT_ORIGIN` there is its web app's URL.

1. Never run `npm install`: it rewrites `package-lock.json` with cosmetic peer-flag churn that pollutes the diff. In a fresh worktree, `npm ci` at the worktree root comes first.
2. In a worktree with an environment, never start `npm run dev`, `npm run dev:workers-main` or a Storybook on the host: the environment runs them and reloads on edits. Their logs are those of the containers of the compose project `wt-<name>`.
3. In a worktree with an environment, host commands (tests, typecheck, `migration:run`, scripts) use that environment's databases and Redis, through its rewritten `.env` files. The main checkout's data is never touched.
4. In a worktree without an environment (agent worktrees `agent-*` never get one), Postgres and Redis are the main checkout's: start no dev server or workers there, and remember that migrations hit the shared `connect` database.
5. Never run `docker compose up` in a worktree's `infra/database`: that copy would recreate the shared Postgres on an empty data folder. The shared stack is managed from the main checkout.

## Code Style

### Descriptive Variable Names in Loops

**Rule**: NEVER use single-letter variables in loops (for, map, forEach, etc.). Always use descriptive, human-readable variable names based on the type of object being iterated.

```typescript
// ❌ Wrong
projects.map((p) => p.name)

// ✅ Correct
projects.map((project) => project.name)
```

### Neutral Sample Data in Mocks, Stories, and Fixtures

**Rule**: When generating sample/mock data (Storybook stories, test fixtures, seed scripts, factory overrides), use domain-neutral examples — generic agent names like "Helpful Assistant", tags like "Product/Pricing/Support", schemas with `{ title, summary }`. Do NOT infer a vertical from weak signals (the `MedGemma` model enum, a `gemma` feature flag, the repo name). Only use domain-specific samples if the user explicitly asks for them; if unsure, ask rather than guess.

## Communication

Mirror the user's language. When replying in French, use simplified technical French: short sentences, simple words, active voice, one idea per sentence — no nominal chains, no nested clauses. When replying in English, use Simplified Technical English (STE): the same plain, short, active style.

This rule is for replies in the conversation. Write GitHub issues and their comments in English, whatever language the user writes in.

## Completion Criteria

Before marking any work as completed, run and verify:

1. `npm run biome:check` — formatting and linting must pass
2. `npm run typecheck` — no TypeScript errors
3. `npm run test` — all tests must pass (API work)
4. `npm run check -w @bayes-platform/desk` — when the Desk, its contracts or a shared package changed
5. `npm run check -w @bayes-platform/eval`: when Evaluation, its contracts or a shared package changed
6. `npm run check -w @bayes-platform/studio`: when the Studio, its contracts or a shared package changed (no CI job runs it yet)
7. What `docs/frontend/shared-packages.md` (Build and checks) asks for a shared package, when one changed

Work is NOT complete until all applicable commands pass with exit code 0.

When a feature is done, run `/end-feature`, every time: it brings the branch up to date with `main`, writes the changelog entry, reviews the frontend conventions, runs the checks CI will run and opens or updates the PR.
