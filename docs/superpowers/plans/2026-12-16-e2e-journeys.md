# End-to-end journeys, started by hand: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person starts a browser test of the Desk's conversation journey, from GitHub on any branch or on their machine.

**Architecture:** A new workspace, `apps/e2e`, holds the Playwright journeys. A fixture prepares a workspace and a published agent through the API, then deletes them. A compose file starts the production image with its database and sign-in, and a workflow started by hand runs the journeys on it.

**Tech Stack:** Playwright 1.66.0 (Chromium), TypeScript, Node 24, Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-16-e2e-journeys-design.md`

## Global Constraints

- `@playwright/test` is pinned to `1.66.0`, in `apps/e2e/package.json` only. No other new dependency.
- Never run a plain `npm install`. The lockfile diff holds only `apps/e2e`, `@playwright/test`, `playwright`, `playwright-core` and the `fsevents` version they ask for.
- `release.yml`, `publish-images.yml` and `ci.yml` do not change.
- No secret, no real model, no write to the database by the tests.
- Elements are found by role and label, in English. No fixed delay.
- The repository is public: no internal URL, no private repository, no personal email.
- Sample data is neutral: "E2E", "Helpful Assistant", `admin@example.org`.

## Review Focus

1. The page reloads before the API saved the reply: the journey waits for the reply to be complete, so it never fails at random (Task 1).
2. The journey fails halfway: its workspace is deleted all the same (Task 1).
3. The person already accepted the terms, or never did: both work (Task 1).
4. The app is not running: the error names the address tried and the variable that changes it (Task 1).
5. An image tag that does not exist: the workflow fails on the pull, before the journeys, with the tag in the message (Task 3).

---

### Task 1: The conversation journey, against a local environment

**Files:**
- Create: `apps/e2e/{package.json,tsconfig.json,playwright.config.ts}`
- Create: `apps/e2e/src/target.ts`, `apps/e2e/src/api.ts`, `apps/e2e/src/fixtures.ts`
- Create: `apps/e2e/journeys/desk-conversation.spec.ts`
- Modify: root `package.json` (scripts `e2e`, `e2e:ui`), `package-lock.json`
- Test: `apps/e2e/src/target.test.ts`

**Interfaces:**
- Produces, `target.ts`: `type Target = { baseUrl: string; issuerUrl: string; userEmail: string }` and `resolveTarget(env: Record<string, string | undefined>, worktreeEnv: Record<string, string>): Target`.
- Produces, `api.ts`: `openApi(request: APIRequestContext, target: Target): Promise<Api>`, where `Api` has `acceptTerms()`, `ensureOrganization(name): Promise<string>`, `createWorkspace(organizationId, name): Promise<string>`, `createPublishedAgent(organizationId, projectId, name): Promise<string>` and `deleteWorkspace(organizationId, projectId)`.
- Produces, `fixtures.ts`: `test`, extended with `target: Target` and `agent: { url: string; name: string }`, and `expect`.
- Produces, scripts: `npm run e2e`, `npm run e2e:ui`, `npm run test -w @bayes-platform/e2e`.

- [ ] **Step 1: Create the workspace.** Package `@bayes-platform/e2e`, private, ESM, scripts `e2e` (`playwright test`), `e2e:ui` (`playwright test --ui`), `test` (`node --test src/*.test.ts`), `typecheck` (`tsc --noEmit`). The root scripts are `npm run e2e -w @bayes-platform/e2e --` and the same for `e2e:ui`, so `npm run e2e -- conversation` filters. Add the lockfile entries from `npm install --package-lock-only`, then drop every unrelated change. Run `npm ci`: exit code 0, and `git diff --stat package-lock.json` shows additions only.

- [ ] **Step 2: Write the failing test of `resolveTarget`**, with `node:test`:

| Test | Given | Expected |
|---|---|---|
| `uses the main checkout by default` | nothing | `https://connect.localhost:5177`, `http://localhost:5556`, `admin@example.org` |
| `uses the worktree's environment` | `WT_ORIGIN=http://demo.connect.localhost:8800`, `WT_AUTH_ISSUER=http://demo-auth.connect.localhost:8800` | these two addresses |
| `lets a variable win` | the same, and `E2E_BASE_URL`, `E2E_OIDC_ISSUER_URL`, `E2E_USER_EMAIL` | the three variables |
| `drops a trailing slash` | `E2E_BASE_URL=http://localhost:3100/` | `http://localhost:3100` |

- [ ] **Step 3: Run it.** `npm run test -w @bayes-platform/e2e`. Expected: FAIL, `target.ts` is missing.

- [ ] **Step 4: Implement `resolveTarget`.** Run the same command. Expected: 4 tests pass.

- [ ] **Step 5: Write the journey**, in `journeys/desk-conversation.spec.ts`:

```ts
const MESSAGE = "Hello from the end-to-end journey"
const REPLY = "Hello, I'm the stream default mock value!"

test("a person sends a message and finds the conversation again", async ({ page, agent, target }) => {
  await page.goto(agent.url)
  await page.getByRole("button", { name: target.userEmail }).click()

  await page.getByRole("textbox", { name: `Message to ${agent.name}` }).fill(MESSAGE)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByText(REPLY)).toBeVisible()
  await expectReplyComplete(page)
  await expect(page).toHaveURL(/\/as\/[0-9a-f-]{36}$/)

  await page.reload()
  await expect(page.getByText(MESSAGE)).toBeVisible()
  await expect(page.getByText(REPLY)).toBeVisible()
  // The title comes from the test model and changes each time: the address names the conversation.
  await expect(page.locator(`a[href="${new URL(page.url()).pathname}"]`)).toBeVisible()
})
```

`expectReplyComplete(page)` waits for the reply's feedback button, which `packages/chat` shows once the reply ended. Take its label from `GoodReplyButton.tsx`.

- [ ] **Step 6: Run it.** `npm run e2e`. Expected: FAIL, the `agent` fixture is missing.

- [ ] **Step 7: Implement `playwright.config.ts`.** Folder `journeys`, project `chromium` with locale `en-US`, one worker, `retries: 1` when `CI` is set and 0 otherwise, `trace: "retain-on-failure"`, `ignoreHTTPSErrors: true` (local certificates), reporters `list` and `html` (`open: "never"`). It reads `infra/worktree/.env` when the file exists.

- [ ] **Step 8: Implement `openApi`.** It gets a token from `<issuerUrl>/token` (password grant, client `platform-web`, scope `openid profile email offline_access`), then calls `<baseUrl>/api`. A failed call throws with the method, the address, the status and the body. An unreachable app throws `No answer from <baseUrl>. Start the app, or set E2E_BASE_URL.`

| Method | Calls |
|---|---|
| `acceptTerms` | `GET desk/me`, then `POST desk/me/terms-acceptances` with `aiUsagePolicyAccepted: false` only when `user.termsAccepted` is false |
| `ensureOrganization` | `GET organizations/mine`, then `POST organizations` when none has the name |
| `createWorkspace` | `POST organizations/:id/projects` |
| `createPublishedAgent` | `POST .../agents` (type `conversation`), `PATCH .../update-settings` with `model: "mock-language-model-v3"`, `POST .../settings/:revision/createOne` with `setAsProduction: true` |
| `deleteWorkspace` | `DELETE organizations/:id/projects/:id` |

- [ ] **Step 9: Implement the `agent` fixture.** Organization "E2E", workspace `Journey <random id>`, agent "Helpful Assistant", `url` = `/app/o/<organization>/p/<workspace>/a/<agent>`. The deletion sits in a `finally` that starts right after the workspace is created.

- [ ] **Step 10: Run the journey in the worktree's environment.** `bayes wt up --with desk`, `npx playwright install chromium`, then `E2E_USER_EMAIL=<your email> npm run e2e -- --repeat-each=10`. Expected: 10 passed, and the person's workspaces list holds no "Journey".

- [ ] **Step 11: Prove that it catches a failure.** Change `REPLY` for one run. Expected: FAIL on the reply, a trace in `apps/e2e/test-results`, and the workspace deleted. Undo the change. Run once with `E2E_BASE_URL=http://localhost:1`. Expected: the message of Step 8.

- [ ] **Step 12: Check and commit.** `npm run biome:check && npm run typecheck`, then `git commit -m "test(e2e): add the Desk's conversation journey"`.

### Task 2: The same journey on the production image

**Files:**
- Create: `infra/e2e/docker-compose.yaml`, `infra/e2e/oidc-picker.yaml`

**Interfaces:**
- Consumes: the scripts and the variables of Task 1.
- Produces: the compose project `bayes-e2e`. It reads `E2E_APP_IMAGE`, serves the app on `http://localhost:3100` and the sign-in on `http://localhost:5656`.

- [ ] **Step 1: Write the compose file.** The ports differ from the dev stack's, so both run side by side.

| Service | What it does |
|---|---|
| `postgres` | `pgvector/pgvector:pg17` with `infra/database/sql/common.sql`, no published port |
| `redis` | `redis:7-alpine`, no published port |
| `auth` | `ghcr.io/bayesimpact/oidc-picker:0.1.0` with `oidc-picker.yaml`. It publishes 5656 and 3100 |
| `migrate` | The app image, the command of the chart's `migrate-job.yaml` |
| `superadmin` | The app image, after `migrate`: `platform-role.js grant --email admin@example.org --role platform_superadmin` |
| `app` | The app image, after `superadmin`, `PORT=3100`, `network_mode: "service:auth"`, health check on `/api/healthz` |

`app` shares the network of `auth`, so the API and the browser both reach the sign-in at `http://localhost:5656`, on macOS and on Linux. The other variables are those of the `api` service in `infra/docker-compose.api-workers-smoke.yaml`, with `OIDC_ISSUER_URL`, `WEB_OIDC_CLIENT_ID=platform-web`, `FRONTEND_URL` and `APP_PUBLIC_URL` set for these addresses, and no `OIDC_AUDIENCE`.

`oidc-picker.yaml` has the client `platform-web`, the redirect addresses `http://localhost:3100/app/auth/callback` and `http://localhost:3100/app/`, and the profile `admin@example.org`.

- [ ] **Step 2: Build the image and start the stack.**

```bash
docker build -f apps/api/Dockerfile --target app-runtime -t bayes-platform-app:e2e .
E2E_APP_IMAGE=bayes-platform-app:e2e docker compose -f infra/e2e/docker-compose.yaml up -d --wait app
```

Expected: exit code 0, and `curl -f http://localhost:3100/api/healthz` answers.

- [ ] **Step 3: Run the journey on it.** `E2E_BASE_URL=http://localhost:3100 E2E_OIDC_ISSUER_URL=http://localhost:5656 npm run e2e -- --repeat-each=10`. Expected: 10 passed.

- [ ] **Step 4: Stop it and commit.** `docker compose -f infra/e2e/docker-compose.yaml down -v`, then `git commit -m "test(e2e): run the journeys on the production image"`.

### Task 3: The workflow started by hand, and the docs

**Files:**
- Create: `.github/workflows/e2e.yml`
- Modify: `README.md`, `docs/adr/0031-frontend-stack-for-agent-built-apps.md` (2.11 and the CI line that mentions Playwright), `docs/frontend/conventions.md` (Tests), `.claude/skills/storybook-screenshot/SKILL.md` (the Playwright rule)

**Interfaces:**
- Consumes: `E2E_APP_IMAGE` and the addresses of Task 2, the scripts of Task 1.

- [ ] **Step 1: Write the workflow.** Name `End-to-end journeys`, `workflow_dispatch` with one optional text input, `image_tag`. Permissions `contents: read` only. One job on `ubuntu-latest`, 45 minutes at most:
  1. Check out the branch, Node 24, `npm ci`, `npm run test -w @bayes-platform/e2e`, `npx playwright install --with-deps chromium`.
  2. With an `image_tag`: pull `ghcr.io/bayesimpact/bayes-platform/app:<tag>`. The input reaches the shell through `env`, never inside the script.
  3. Without one: build `app-runtime` with `docker/build-push-action@v6`, `load: true`, `push: false`, reading the cache `ghcr.io/bayesimpact/bayes-platform/cache:app`.
  4. Start the stack, then run `npm run e2e`.
  5. On a failure, print the logs of the stack. Unless cancelled, upload `apps/e2e/playwright-report` for 7 days.

- [ ] **Step 2: Check the workflow.** `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest .github/workflows/e2e.yml`. Expected: exit code 0. Then run the commands of steps 2 and 4 of the job locally with `image_tag=does-not-exist`. Expected: the pull fails and names the tag.

- [ ] **Step 3: Update the docs.** The README gets the three commands, the variables and how to start the workflow. The ADR and the conventions say that the journeys run locally and on the production image, started by hand. The skill's rule excepts `apps/e2e`.

- [ ] **Step 4: Check and commit.** `npm run biome:check && npm run typecheck`, then `git commit -m "ci: start the end-to-end journeys by hand"`.

- [ ] **Step 5: Run `/end-feature`.** The PR needs the review of the code owner of `.github/`.

- [ ] **Step 6: After the merge,** start the workflow once with `image_tag: main` and once on a branch without a tag. Expected: both green. GitHub shows the button only from then on.
