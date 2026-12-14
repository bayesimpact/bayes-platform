# Evaluation: run batches to measure an agent's stability

Status: approved (Alexis, 2026-12-09).

## Intent

A person who evaluates an agent wants to know whether the agent gives the same result when it is
asked the same thing several times. Today a run is one pass of one saved version of the agent over
a dataset: one score per record, and nothing says how much of it is chance.

This change lets the person start the same run up to 10 times at once. The runs form a **batch**.
A batch page shows how stable the agent is: per record, the result of each run and how far apart
they are, and at the top, the figures of the whole batch. It covers both agent types: conversation
(a judge model scores each answer) and extraction (each field is matched against the dataset).

A dedicated project feature flag, `eval-repeated-runs`, turns on the start of a batch.

## Goals

- From the panel that starts a run, the person picks a number of repetitions, from 1 to 10. With 1
  nothing changes. With 2 or more, the API creates a batch and its runs, starts them all, and
  Evaluation opens the batch page.
- Every run of a batch uses the same version of the agent, the same dataset, the same records and
  the same settings (judge model and instructions, or key mapping).
- The batch page shows, for a conversation batch:
  - at the top: the average, the median, the lowest and the highest of the runs' average scores,
    and how many records are stable out of all records;
  - one row per record: the score of each run, the median of those scores, and the spread
    (highest minus lowest), the least stable records first.
- The batch page shows, for an extraction batch:
  - at the top: the average, the median, the lowest and the highest of the runs' perfect-match
    rates, and how many records are stable out of all records;
  - one row per record: the result of each run (perfect match, mismatch, error), how many runs got
    it right (for example 3/5), and the fields whose value changes from one run to another, the
    least stable records first.
- From a row, the person opens the record and sees what each run produced side by side: the
  answers and scores (conversation), or the field values (extraction). For a conversation batch
  this tells a change of the agent's answer apart from a change of the judge's score.
- The runs of a batch stay ordinary runs: each keeps its own page, and the existing comparison of
  runs still works on them.

## Non-goals

- MCP tools, the Studio of `apps/web` and the playground do not start or show batches.
- No new permission: the run permissions of each agent type cover its batches (see Decisions).
- No change to how a run is graded. The start of a run changes in one point only: a run of a
  batch asks the records the batch fixed (see Data).
- No batch of different versions or different settings: that is the existing comparison of runs.

## Anti-goals

- The runs of one batch ask different records. The comparison would then mix two causes.
- A batch's figures computed by Evaluation from the pages it loaded. Extraction records are paged,
  so the figures would be wrong on any dataset larger than one page.
- A project without the flag that can start a batch through the API.

## Constraints

- Evaluation calls only its own routes, under `eval/`, declared in `packages/eval-contracts` with
  Zod schemas and served by `apps/api/src/domains/eval/` with `@SchemaRoute`
  (`apps/api/CLAUDE.md`). Business code stays in `apps/api/src/domains/evaluations/`.
- Persistence goes through custom repositories (ADR 0020). A new service never injects
  `Repository<T>`, even though the run services still do.
- The migration is generated with `npm run migration:generate`. New entities go in
  `ALL_ENTITIES`, the test repositories and `clearTestDatabase`.
- Evaluation follows `docs/frontend/conventions.md` and `apps/eval/AGENTS.md`. It polls the status
  of runs: no stream.
- Today a run's start loads the dataset records with no `ORDER BY`, then takes the first N with a
  record limit (`allDatasetRecords.slice(0, recordLimit)` in both run starters). The execute queues
  have no concurrency setting, so the N runs of a batch start one after another, and a person can
  change the dataset in between. Starting at the same time is therefore no guarantee: the batch
  fixes its records itself (see Data).
- The record queues are shared by all projects, first in, first out, with 10 workers each by
  default (`DEFAULT_EVALUATION_*_RUN_CONCURRENCY`). A batch of 10 runs over a few thousand
  records puts tens of thousands of LLM calls in that queue, and other projects' runs wait behind
  it. Alexis accepts that load (2026-12-09): no cap on records times repetitions and no queue
  priority for batches. The feature flag limits who starts a batch.
- The feature flag keys contain no underscore (`packages/api-contracts/src/feature-flags/feature-flags.dto.ts`).

## Approaches

1. **A batch id on each run.** Two columns on each run table (`batch_id`, position), no batch
   table. The smallest change, but the batch has no life of its own: its settings and description
   are those of its runs.
2. **A batch table (picked by Alexis).** The batch is an object of its own: its settings, its
   number of runs, its author, its description. The runs point to it. Cleaner if the batch is to
   be cancelled, described or deleted as one, at the cost of more code.
3. **Evaluation alone.** The panel starts N runs, then opens the existing comparison. Nothing keeps
   the runs together, and the paging of extraction records makes the figures impossible. Dropped.

## Design

Naming (2026-12-09, at planning): the code already says "batch" for the BullMQ job batches of a
run (`EvaluationConversationRunBatchModule`, `bull-mq-evaluation-*-run-batch.service.ts`). The
batch of this design is called a **series** in the code, the routes and the screens
(`evaluation_conversation_run_series`, `seriesId`, "Series of 5 runs", « Série de 5 runs »). The
sections below keep the word batch.

### Data

Two tables, one per agent type, as the runs, datasets and permissions already are:
`evaluation_conversation_run_batch` and `evaluation_extraction_run_batch`. Each is a connect
entity (organization and project) with:

- the dataset, the agent and the pinned agent version (`agent_settings_id`), with the same
  relations as a run;
- `repetitions`: the number of runs, from 2 to 10;
- `record_limit`: nullable, as the run start takes it;
- the shared settings: `judge_model`, `judge_instructions`, `judge_instruction_id` for a
  conversation batch; `key_mapping` for an extraction batch;
- `description`: nullable, as on a run;
- `created_by_id`: the person who started it;
- `dataset_record_ids`: the ordered ids of the dataset records the batch asks, fixed when it is
  created (the dataset records in a stable order, `created_at` then `id`, cut to the record
  limit).

Each run of a batch is started with that list: the run start takes an optional list of dataset
record ids and, when it is given, asks those records in that order instead of loading the whole
dataset. A record deleted before a run starts is left out of that run. A run outside a batch
starts as today. Each run still copies a record's input and expected output when it starts, so a
record edited between two starts reaches the later runs with its new text: that risk is accepted,
as the starts follow each other within seconds.

Each run table gets two nullable columns: `batch_id` (foreign key to its batch table, cascade on
delete) and `batch_position` (1 to N). A run outside a batch has both null.

The batch stores no status. Its status comes from its runs when it is read: `running` while one
run is pending or running; once none runs, `failed` when one at least failed, else `cancelled`
when one at least was cancelled, else `completed`. This keeps nothing in sync with the runs.

Other ways a run or a record goes away:

- Deleting the agent version deletes the batch, as it deletes its runs: the batch's
  `agent_settings_id` cascades on delete, as a run's does.
- Deleting a dataset deletes its batches first, then its runs, in the dataset services that delete
  the runs today. The 409 on deleting one run of a batch is a rule of the Evaluation route, not of
  the service those paths call.
- Deleting a dataset record leaves the batch whole: its run records keep the input and expected
  output they asked (conversation), or their dataset record id (extraction, where the column is
  not nullable). Rows whose dataset record id is gone are matched across runs as the comparison of
  runs already matches them (`comparisonRowsOf` in `apps/eval/src/features/conversation-runs/`:
  input, expected output and occurrence).

### API

New routes in `packages/eval-contracts`, one routes object per agent type, under the same project
paths as the runs (`eval/organizations/:organizationId/projects/:projectId/...`):

- `createOne`: creates the batch and its N runs in one transaction, then starts the N runs
  (the same path as `executeOne`). It answers 403 when the project lacks `eval-repeated-runs`.
  The payload is the payload of a run's `createOne`, plus `repetitions` (2 to 10) and
  `recordLimit`. The checks of a run's `createOne` (judge model, version not a draft, saved judge
  instructions of the project) apply once, to the batch. The saved judge instructions are linked
  once and every run points to the same saved instructions.
- `getAll`: the batches of the project, with their derived status, as the runs' `getAll`.
- `getOne`: one batch, its derived status, and its runs (id, position, status, summary).
- `getStability`: the figures of the batch and its rows, computed by the API over all the records
  of all its runs. The rows are paged (`page`, `limit`, as the records of a run), sorted least
  stable first. The figures at the top are computed over all rows, not over the page.
- `getRecord`: for one dataset record, what each run of the batch produced: the run record of each
  run, in the order of the positions.
- `cancelOne`: cancels every run of the batch that has not ended.
- `deleteOne`: deletes the batch and its runs.
- `updateOne`: sets the batch's description.

A run's DTO gains `batchId` and `batchPosition` (both nullable). Deleting a run that belongs to a
batch answers 409: a batch is deleted whole, so its figures always cover N runs. Retrying or
cancelling one run of a batch stays allowed.

`myProjectOutputSchema` (`GET eval/projects/mine`) gains `featureFlags`, the keys enabled on the
project, so Evaluation knows whether to show the repetitions field.

### Stability figures

A record is **stable** when every run of the batch has a result for it, none of them is an error,
and:

- conversation: every run gave it the same score;
- extraction: every run gave the same value for every scored field.

A record with an error in one run or more is not stable; its row shows the errors.

Conversation rows: the score of each run (null when not graded), the median and the spread of the
graded scores. Sort: errors first, then largest spread first, then dataset order.

Extraction rows: the record status of each run, the count of runs with a perfect match, and the
scored fields whose agent value is not the same in every run (values compared after JSON
serialization). Sort: errors first, then fewest perfect matches relative to the runs, then most
varying fields, then dataset order.

Only the runs that completed count, in the rows as at the top: a run that failed or was
cancelled shows in the list of runs with its status, but takes no column in the rows and plays
no part in "stable". So 4 runs that agree make a stable record even when the fifth was cancelled.
The page says how many runs count ("4 of 5 runs completed"). While runs are still running, the page
shows the figures of the runs completed so far and says the batch is not finished.

### Evaluation

- The run panels (`RunEvaluationPanel`, `RunExtractionPanel`) show a "Repetitions" field, 1 to 10,
  default 1, only when the project has `eval-repeated-runs`. With 2 or more, they call the batch's
  `createOne` and open the batch page.
- A new page per batch:
  `/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/batches/$batchId`. It shows
  the version and settings of the batch, its status, the figures at the top, the paged rows, and a
  side sheet with the record side by side (`getRecord`). It polls while the batch runs, as the run
  page does. It offers to cancel and to delete the batch.
- The runs list of a dataset shows, on a run of a batch, a badge with its position ("2/5") that
  links to the batch page.

### Tests

- API e2e specs in `e2e-tests/` beside each new controller: one `auth.spec.ts` for all its routes
  and one spec per action, including the 403 without the flag and the 409 on deleting a run of a
  batch.
- A service spec for the batch service and a unit spec for the stability computation (stable,
  spread, median, errors, sort).
- Evaluation: unit specs of the stability display helpers, stories of the batch page for both
  agent types, MSW handlers for the new routes.

## Decisions made in the design (Claude's calls, to check)

- Two batch tables, one per agent type, as everything else in evaluations is split.
- The run permissions (`evaluation.<kind>.run.create|read|update|delete`) protect the batch routes:
  a batch is a set of runs, and a new permission would need a catalog change and a data migration
  for no new access rule.
- The batch's status is derived from its runs, never stored; `failed` wins over `cancelled`.
- The batch fixes its dataset record ids when it is created, and the run start takes them. A
  record edited between two starts reaches the later runs with its new text.
- Only the completed runs count in the rows, the stable count and the figures.
- Deleting the version or the dataset deletes the batch. Deleting a dataset record leaves the
  batch whole, matched as the comparison of runs does.
- The median and the min and max at the top are over the runs' average scores (conversation) or
  perfect-match rates (extraction). The median per row is over the scores of that record.
- Deleting one run of a batch is refused. Retrying or cancelling one run is allowed.
- When the flag is turned off, existing batches stay readable; only the start of a new one is
  refused.
- The flag key is `eval-repeated-runs`.

## Left to the builder

- Names of files, classes, routes and DTO fields, following the existing patterns.
- Whether the stability computation runs in SQL or in the service, as long as it covers all
  records and stays correct for datasets of a few thousand records times 10 runs.
- The exact layout of the batch page, within the conventions of `apps/eval`.
- How to split the work into pull requests.
