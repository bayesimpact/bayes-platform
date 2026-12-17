# End-to-end journeys, started by hand

Status: approved (2026-12-16), with the manual start only.

## Intent

Today a person opens the app and replays by hand the scenarios they know, to check that a change
broke nothing. It is repetitive, and it does not keep up with the pace of the changes.

A browser replays these scenarios in their place, when a person asks: from GitHub, or on their
machine. This first version is a pilot with one scenario: it proves the whole chain before the other
scenarios are written.

## Goals

- A person starts the journeys in CI at any time, on any branch.
- The journeys test the production image of the app, not its dev servers.
- The same journeys run locally with one command, against the main checkout or a worktree.
- A failure leaves a trace that shows each step, the page and the network calls.

## Non-goals

- Blocking a release, a merge or a deployment (decided on 2026-12-16: by hand only for now).
  `release.yml` and `publish-images.yml` do not change.
- Document and CSV journeys: they also need the workers and the file storage.
- Journeys in the Studio of `apps/web`, the new Studio or Evaluation. (Added after the pilot: a
  review campaign in Evaluation, with a second person, `E2E_TESTER_EMAIL`. Then six more on
  campaigns: closing and the report, the final survey, invitations, a declined invitation, two
  reviewers with a third person, `E2E_SECOND_REVIEWER_EMAIL`, and a reply saved as a test case.)
- Checking the quality of a model's answers, or the visual design.
- Firefox and WebKit. The pilot runs Chromium only.

## Anti-goals

- A test that passes or fails at random: people would learn to ignore it.
- A test that calls a real model, or that touches the data a person works with.
- A test that an agent edits until it passes, hiding a real bug.

## Approaches

1. **Started by hand only (chosen).** The simplest, and it delays nobody. Nothing stops a
   release that nobody tested.
2. **At the release tag.** A failed journey stops the release. `release.yml` starts on the tag and
   waits for nothing, so it would first have to wait for the journeys.
3. **On each push to `main`.** The failing change is known at once, and a tag already waits for the
   green run of its commit. Each publication of `main` would wait for the journeys.

The workflow can be called by another one later, so 2 and 3 stay open.

## Starting them by hand

`.github/workflows/e2e.yml` is new. A person starts it on GitHub's site, with the "Run workflow"
button of the Actions tab. Starting it from a terminal or from another tool is out of this version.

- The person picks a branch. The run builds the app image of that branch, for this run only, and
  never publishes it: a branch has no image of its own before it is merged.
- An optional field takes the tag of a published image instead, such as `main` or a past release. It
  skips the build. The first release the journeys pass on is 26.11.5.
- A run started by hand publishes nothing and blocks nothing. It shows its result and, on a failure,
  its trace.

## The stack in CI

A compose file starts, on a GitHub runner:

- the `app` image, which holds the API, `apps/web`, the Desk, Evaluation and the new Studio;
- Postgres with pgvector, and Redis, as in `infra/docker-compose.api-workers-smoke.yaml`;
- `oidc-picker`, the local sign-in page, with one neutral person, `admin@example.org`.

Before the journeys, the app image runs the migrations, then gives `admin@example.org` the
`platform_superadmin` role with `platform-role.js`, as the Helm chart does.

The browser and the API must reach the sign-in page at the same address. The app container shares
the network of the sign-in container, so both read `http://localhost:5656`, on a Mac as on the
runner. The app answers on `http://localhost:3100`: neither port is one of the dev stack's.

No secret is needed: the sign-in has no password and no model is called.

## The journeys

They live in a new workspace, `apps/e2e`, with `@playwright/test`.

### The pilot: a conversation in the Desk

1. Open the agent's page in the Desk and sign in by picking a person.
2. Write a message and send it.
3. See the reply.
4. Reload the page: the conversation is in the history, with the message and the reply.

### Data

The test prepares its data through the API's existing routes, with a token from the sign-in page's
password grant. It never writes to the database, so it works on any local environment.

- One organization named "E2E" is created once, then reused: the API has no route to delete one.
- Each test creates its own workspace and agent, publishes the agent, and deletes the workspace at
  the end, after a failure too. The creator owns the workspace, which is enough to use its agents in
  the Desk. The deletion is a soft one: the workspace disappears from the apps, its rows stay in the
  local database.
- The test accepts the terms for its person when they are not accepted yet.

### The model

The agent uses the test model the API already has (`AgentModel._Mock`). With no scripted answer it
streams a fixed sentence, which the test expects. Choosing answers from a test is not possible yet
and stays out of the pilot.

### Writing rules

- Find elements by role and label, in English, as `docs/frontend/conventions.md` asks.
- Wait for what a person sees, never for a fixed delay.
- One retry in CI. A test that passes on the retry is reported as flaky.
- Playwright's healer agent runs only when a person asks, and they review what it changes.

## Running them locally

| Command | Use |
|---|---|
| `npm run e2e` | All the journeys |
| `npm run e2e -- conversation` | One journey |
| `npm run e2e:ui` | Watch each step and go back in time |

Three variables choose the target: `E2E_BASE_URL` for the app, `E2E_OIDC_ISSUER_URL` for the sign-in
page and `E2E_USER_EMAIL` for the person who signs in. Each has a default for the main checkout. In a
worktree with an environment, the two addresses come from `infra/worktree/.env`. The app
must already run, and the person needs the right to create an organization the first time.

## What else changes

- `@playwright/test` enters the root `package-lock.json`. The `storybook-screenshot` skill forbids
  Playwright in a `package.json`: its rule then excepts `apps/e2e`.
- ADR 0031 (section 2.11) and `docs/frontend/conventions.md` say where the journeys run: a local
  environment, and the production image in CI, started by hand.
- The README explains the commands and the workflow.

## How we know it works

1. The journey passes locally, ten times in a row.
2. With the expected reply deliberately changed, the journey fails and its trace shows why.
3. The journey passes on the production image, with the compose file that CI uses.
4. The journey passes in CI, started by hand, on an image of `main` and on a branch.

GitHub shows the button of a workflow only once its file is on `main`, so step 4 comes after the merge.

## Left to check while building

- That the app image starts on the sign-in container's network, over plain HTTP.
- That publishing an agent on the test model goes through the API's checks in the production image.

If one of them does not hold, the work stops and the design is reviewed.
