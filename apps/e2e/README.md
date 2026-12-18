# Browser journeys

Each file of `journeys/` replays in a real browser what a person does in an app. The root
[README](../../README.md#run-the-browser-journeys) says how to run them, here and on GitHub. This
file says how to write one.

## Record a journey by clicking

1. Create `journeys/<app>-<journey>.spec.ts`, with a `page.pause()` where the recording starts:

   ```ts
   import { expect, test } from "../src/fixtures.ts"

   test("a person deletes a conversation", async ({ page, agent, target }) => {
     await page.goto(agent.url)
     await page.getByRole("button", { name: target.userEmail }).click()
     await page.pause()
   })
   ```

2. From the root of the repository, run it in a browser you can see, with the email you sign in with:

   ```bash
   E2E_USER_EMAIL=<your email> npm run e2e -- <app>-<journey> --headed
   ```

3. The journey signs in, then stops. In the Playwright Inspector, the small window beside the
   browser, click "Record", then do the journey in the browser. The Inspector writes the code of each
   click.
4. Record what must be true at the end too: the "Assert visibility" and "Assert text" buttons of the
   recording bar write an `expect`.
5. Copy the new lines in place of `page.pause()`. Stop the run with Ctrl+C: it deletes its workspace.
6. Reread the code with the rules below, then run the journey without `--headed`.
7. Check that it catches a failure: change the text it expects, run it, see it fail, and undo.

## What a journey receives

| Name | What it is |
|---|---|
| `page` | The browser's page, signed out, in English |
| `agent` | A published conversation agent in a workspace of its own, with its embed turned on: its `url` in the Desk, its `evaluationUrl`, its `embedToken`, its `name`, and the `organizationId` and `projectId` of its workspace. The workspace is deleted at the end, after a failure too |
| `testerPage` | The page of a second person, `target.testerEmail`, in a browser session of its own, signed out |
| `secondReviewerPage` | The same, for a third person, `target.secondReviewerEmail` |
| `target` | Where the journey runs: the app, the chat widget's origin, its sign-in page, and the three people, `userEmail`, `testerEmail` and `secondReviewerEmail` |

`src/fixtures.ts` prepares them through the API's existing routes (`src/api.ts`), never in the
database. The agent runs on the API's test model, which always replies "Hello, I'm the stream
default mock value!". A journey on documents or CSV files needs an extraction agent, which no
fixture prepares yet.

The journeys of review campaigns share their steps in `src/review-campaign.ts`: create and activate
a campaign, invite, accept, test a session, review it. A new one reuses them and spells out only
what it checks.

A journey in the chat widget needs the widget served on a host of its own. The app image serves it,
and a worktree's environment runs it with its `agent-widget` profile on. On the main checkout's dev
servers: build the launcher once with `npm run build:launcher -w @bayes-platform/agent-widget`, copy
`apps/agent-widget/.env.example` to `apps/agent-widget/.env` so the widget's dev server reaches the
API, then run `npm run dev -w @bayes-platform/agent-widget`. The journey reaches it at
`https://connect.localhost:5175`, or at `E2E_WIDGET_URL`.

## Rules

- End on an `expect`. A journey that only clicks passes on a wrong screen.
- Find elements by role and label, in English: `getByRole("button", { name: "Send", exact: true })`.
  Replace any CSS class or generated id the recorder wrote.
- Wait for what a person sees, never for a fixed delay. The "Good reply" button says that a reply is
  complete and saved.
- A journey with several people or stages names each one with `test.step`: the report says which failed.
- Use `agent.name` and `target.userEmail` in place of the values the recorder wrote: they change from
  one environment to another.
- Leave no `page.pause()` or `test.only` behind.
- Keep one journey per test, named after what the person does. Sample data stays neutral.
