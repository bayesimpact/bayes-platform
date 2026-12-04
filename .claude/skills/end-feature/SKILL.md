---
name: end-feature
description: Run the last steps before ending a feature. Shows a form where you can check/uncheck which final steps to run (update changelog, review the Desk, Evaluation and Playground conventions, review the apps/web conventions, CI checks, API tests, web tests, Desk checks, Evaluation checks, Playground checks, create a PR), then executes the selected steps in that order.
user_invocable: true
---

Wrap up a feature by running its final steps. Present a checklist form, then execute only the checked steps, **in the fixed order below**.

The work happens on the branch of the worktree that `/worktree-env` created at the start of the session. This skill creates no branch and never switches back to `main`.

## Before the form: bring the branch up to date

Run `git fetch origin main`, then `git rev-list --count HEAD..origin/main`. When the branch is behind `main`:

- Commit the uncommitted changes first, with a message that follows `CLAUDE.md` ▸ *Git*. Never use `git stash`: its stack is shared with every worktree.
- If the branch was never pushed (`git rev-parse --abbrev-ref @{upstream}` fails), rebase it: `git rebase origin/main`. If it was pushed, merge instead: `git merge origin/main`, so the pushed history is never rewritten and no force push follows.
- On a conflict, stop and show the user the files. In `CHANGELOG.md`, the branch's entries stay under `[Unreleased]`, never under a version `main` released since (`docs/changelog.md` ▸ *Where an entry goes*).
- In a worktree with an environment (`infra/worktree/.env` exists), run `bayes wt up` afterwards: `main` may bring migrations or dependencies the environment lacks.

Say in one line how many commits `main` brought and how the branch took them, or that it was up to date.

## Step 0: show the checklist form

First list the files the feature changes: `git diff --name-only origin/main...HEAD` plus `git status --porcelain`. The pre-selections below depend on them.

Then call `AskUserQuestion` once, with three **multi-select** questions (`multiSelect: true`). A question takes 4 options at most, so the steps are split in three:

**Question 1, `header: "Steps"`**

- **Update changelog**: add an entry under `## [Unreleased]` in `CHANGELOG.md`
- **Review the Desk, Evaluation and Playground conventions**: a subagent reviews the diff of each app of the ADR 0031 stack (`apps/desk`, `apps/eval`, `apps/studio`) against `docs/frontend/conventions.md`, `docs/frontend/shared-packages.md` and the app's `AGENTS.md`
- **Review the apps/web conventions**: a subagent reviews the diff of `apps/web` and `packages/ui` against the rules of `apps/web`, which differ from the Desk's
- **Create a PR**: push the branch and open a pull request with `gh`

**Question 2, `header: "Checks"`**

- **CI checks**: `make ci-checks` (Biome, typecheck, boundaries)
- **API tests**: `make tests-only-parallel`
- **Web tests**: `npm run test -w @bayes-platform/web`

**Question 3, `header: "App checks"`**

- **Desk checks**: `npm run check -w @bayes-platform/desk`, then `npm run build -w @bayes-platform/desk`
- **Evaluation checks**: `npm run check -w @bayes-platform/eval`, then `npm run build -w @bayes-platform/eval`
- **Playground checks**: `npm run check -w @bayes-platform/studio`, then `npm run build -w @bayes-platform/studio`

The Playground is the new Studio of `apps/studio`, served under `/playground/`. The form calls it the Playground so it is not mistaken for the Studio of `apps/web`.

Pre-select:

- **Update changelog** only when the change needs an entry, as `docs/changelog.md` ▸ *When to write an entry* says. When it is unchecked, say why in the question; the user can still check it.
- **Review the Desk, Evaluation and Playground conventions** only when the diff touches `apps/desk`, `packages/desk-contracts`, `apps/eval`, `packages/eval-contracts`, `apps/studio`, `packages/studio-contracts`, a shared package (`docs/frontend/shared-packages.md` lists them) or `docs/frontend/`.
- **Review the apps/web conventions** only when the diff touches `apps/web` or `packages/ui`.
- **Create a PR** and **CI checks** always.
- The test and app check options with the path rules of the `changes` job in `.github/workflows/ci.yml`, so the form runs what CI will run. Read the rules there; do not copy them here. Name in the question the option you left unchecked and why.

Whatever the user leaves checked is the set to run. Run the checked steps **strictly in this order** and skip the unchecked ones.

## 1. Update changelog

Only if checked. Read [`docs/changelog.md`](../../../docs/changelog.md) in full: it holds every changelog rule, and this skill copies none of them. Then:

1. Check whether the feature is behind a feature flag, as `docs/changelog.md` ▸ *Feature flags and `(beta)`* says.
2. Write the entry under `## [Unreleased]`, in its category, following every rule of the file.
3. Run the local dry run of the changelog check, as `docs/changelog.md` ▸ *Checks* says.

## 2. Review the Desk, Evaluation and Playground conventions

Only if checked. Dispatch the `frontend-conventions-reviewer` subagent (Agent tool, `subagent_type: "frontend-conventions-reviewer"`) once per app the diff touches, and name the app in the brief: `apps/desk` for a change to the Desk or `packages/desk-contracts`, `apps/eval` for a change to Evaluation or `packages/eval-contracts`, `apps/studio` for a change to the Playground or `packages/studio-contracts`. A change to `docs/frontend/` or to a shared package alone goes to the three. When several apps are reviewed, dispatch their subagents in one message so they run in parallel. Each reports what breaks the rules no tool checks, and edits nothing.

- Fix each finding. The app checks of step 4 then run on the fixed code; if the check of a reviewed app is unchecked, run `npm run check -w @bayes-platform/<desk|eval|studio>` anyway.
- A finding you disagree with goes to the user with your reasoning; do not skip it silently.
- Commit the fixes with the feature's other changes.

## 3. Review the apps/web conventions

Only if checked. `apps/web` follows its own rules, not those of the Desk: `docs/frontend/conventions.md` does not apply to it. There is no dedicated agent, so dispatch a `general-purpose` subagent (Agent tool) with this brief:

- Read in full the documents that hold the rules of `apps/web`. They are the reference; your memory of React or Redux is not:
  - `apps/web/CLAUDE.md`, the rules themselves;
  - [ADR 0011](../../../docs/adr/0011-frontend-architecture.md): routing, features, store, hooks;
  - [ADR 0012](../../../docs/adr/0012-form-architecture.md): forms;
  - [ADR 0010](../../../docs/adr/0010-factory-per-model-and-story-per-route.md): a factory per model, a story per route.
- Get the diff against the base branch (`git diff origin/main...HEAD` plus `git diff HEAD`), limited to `apps/web` and `packages/ui`. Read each changed file whole.
- Run the audits of `.claude/skills/check-factories-and-stories/SKILL.md` and `.claude/skills/check-use-state/SKILL.md`, and keep the findings on the changed files.
- Report each finding as `path:line`, the rule it breaks (quote a few words of the document), and the change that would fix it, from the most likely bug to the most cosmetic. Say plainly when there is nothing. Edit no file.

Then handle the findings as step 2 says: fix each one, take a disagreement to the user, commit the fixes with the feature.

## 4. Checks and tests

Run each checked option from the repository root, in the order of the form. When one fails, **stop** and report the failure with its output. Do not run the next ones and do not open the PR. Let the user fix and re-run.

- **CI checks**: `make ci-checks`. When Biome reports formatting, `npm run biome:check` fixes it; run `make ci-checks` again.
- **API tests**: `make tests-only-parallel`. It starts the test database if needed, runs the migrations on it, then the API suite in parallel. In a worktree with an environment, it uses that environment's test database (see "Working in a Worktree" in `CLAUDE.md`).
- **Web tests**: `npm run test -w @bayes-platform/web`.
- **Desk checks**: `npm run check -w @bayes-platform/desk`, then `npm run build -w @bayes-platform/desk`.
- **Evaluation checks**: `npm run check -w @bayes-platform/eval`, then `npm run build -w @bayes-platform/eval`.
- **Playground checks**: `npm run check -w @bayes-platform/studio`, then `npm run build -w @bayes-platform/studio`.

## 5. Create a PR

Only if checked. The rules of a PR live in other files. Read them at this step and follow them as they are written today. Do not copy them into this skill.

| Rule | Source of truth |
|------|-----------------|
| Commit and PR title format | `CLAUDE.md` ▸ *Git*, and the types table of the `commit` skill (`.claude/skills/commit/skill.md`) |
| What a public repository must never mention | `CLAUDE.md` ▸ *Git* |
| Public API contract, maintainer go, `public-contract-approved` label | `docs/public-api-contract.md` |
| Changelog entries | `docs/changelog.md` |
| Commit and PR attribution lines | the attribution reminder of the current session |

Steps:

1. **Check the branch and its PR.** Run `git branch --show-current`. On `main`, stop: the work belongs on a worktree branch, so suggest `/worktree-env`. Then run `gh pr view --json number,url,state`:
   - no PR: open one at sub-step 5;
   - an open PR: do not open another one. Sub-step 5 updates it;
   - a merged or closed PR: stop and tell the user. The branch's work already landed or was dropped, so new work needs a new branch.
2. **Commit** the uncommitted changes, with a message that follows the sources above.
3. **Check conformity** before pushing. Go through each row of the table against the commits, the planned title and body, and the diff:
   - grep the commit messages, the title and the body for the names the *Git* section forbids;
   - when the diff touches a file the public contract covers, run the local check given in `docs/public-api-contract.md`. A failure there means the PR needs a maintainer's label: tell the user before opening it;
   - when `CHANGELOG.md` changed, check each new entry against `docs/changelog.md` and run the local dry run its *Checks* section gives.

   Report one line per rule: met, fixed, or blocked with the reason. Fix what you can; ask the user about the rest before going on.
4. **Push** the branch: `git push -u origin <branch>`.
5. **Open the PR**, or update the open one.

   With an open PR, the push of sub-step 4 already added the commits. Report its URL. When its title or summary no longer describe the branch, update them with `gh api -X PATCH repos/bayesimpact/bayes-platform/pulls/<number> -f title="<title>" -f body="<body>"`: `gh pr edit` can fail with a GraphQL permission error.

   Without a PR, open one with a heredoc body that ends with the session's attribution line:
   ```bash
   gh pr create --title "<title>" --body "$(cat <<'EOF'
   ## Summary
   <what changed and why>

   <attribution line>
   EOF
   )"
   ```
6. Report the PR URL as a clickable link, new or updated, with the conformity report written before the push.

## Notes

- Respect the order: branch update → form → changelog → Desk, Evaluation and Playground review → apps/web review → checks and tests → PR. Never reorder.
- If the user unchecks everything, there is nothing to do: say so.
- If a step's precondition isn't met, point out the conflict and ask before proceeding rather than guessing.
