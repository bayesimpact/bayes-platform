# Evaluation run series implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Start the same evaluation run 2 to 10 times as one series, and show how stable the agent is across the runs of the series, for conversation and extraction agents, behind the `eval-repeated-runs` project flag.

**Architecture:** One series table per agent type holds the shared settings and the fixed list of dataset records; each run of the series points to it. The API creates the series and its runs in one transaction, starts the runs with the fixed records, and computes the stability figures over all records. Evaluation adds a repetitions field to the run panels, a series page, and a badge on the runs of a series.

**Tech Stack:** NestJS, TypeORM, BullMQ, Zod schema routes (`@SchemaRoute`), Jest e2e; Vite, React, TanStack Router and Query, Lingui, MSW, Vitest, Storybook.

**Spec:** `docs/superpowers/specs/2026-12-09-eval-run-batches-design.md` (the code word is **series**, see its Naming note).

## Global Constraints

- Flag key: `eval-repeated-runs`, exported as `EVAL_REPEATED_RUNS_FEATURE_FLAG` from `packages/eval-contracts`.
- Repetitions of a series: whole number from 2 to 10 (`RUN_SERIES_MIN_REPETITIONS = 2`, `RUN_SERIES_MAX_REPETITIONS = 10`). The panel field goes from 1 to 10; 1 keeps today's single run.
- No new permission: the series routes of a kind use `EVALUATION_<KIND>_RUN_{CREATE,READ,UPDATE,DELETE}_PERMISSION`, on `"project"`.
- Evaluation calls only `eval/` routes; schemas in `packages/eval-contracts`; handlers in `apps/api/src/domains/eval/` with `@SchemaRoute`; business code in `apps/api/src/domains/evaluations/` (`apps/api/CLAUDE.md`).
- A new service never imports TypeORM: persistence goes through custom repositories using `TransactionService` (ADR 0020, `custom-repository` skill).
- The migration is generated (`npm run migration:generate`), one for the whole feature, renamed to `<timestamp>-evaluation-run-series.ts`.
- New entities go in `ALL_ENTITIES`, `test-all-repositories.ts` and `clearTestDatabase` (children before parents: runs, then series).
- No single-letter variables in loops. Neutral sample data in fixtures and stories.
- Every Evaluation text goes through Lingui, with the French translation in the same change (`npm run i18n:extract -w @bayes-platform/eval`).
- Commit only if Alexis asked for commits in the session that runs the plan; otherwise leave the changes uncommitted and report them.
- Completion: `npm run biome:check`, `npm run typecheck`, API tests of the touched folders, `npm run check:boundaries` (from `apps/api`), `npm run check -w @bayes-platform/eval`; then `/end-feature`.

## Review Focus

1. Fewer than 2 runs completed (the others running, failed or cancelled): no record can be called stable or unstable. Expect `stableRecords: null` and `isStable: null`, and the page saying so. Pinned in Task 4.
2. A record with an error in one completed run: not stable, sorted first. Pinned in Task 4.
3. A conversation dataset record deleted after the series ran: its run records lose their dataset record id but still match across runs as one row. Pinned in Task 4.
4. A dataset record deleted between two run starts: a completed run has no result for it, so the row is not stable. Pinned in Task 4 (row with a missing run) and Task 3 (start skips the missing id).
5. The flag turned off after series exist: create answers 403, every read route still answers 200, the panel hides the field. Pinned in Tasks 6 and 9.

---

### Task 1: The flag, and the project's flags in Evaluation

**Files:**
- Modify: `packages/api-contracts/src/feature-flags/feature-flags.dto.ts` (add the flag to `FeatureFlags`)
- Modify: `packages/eval-contracts/src/projects/projects.dto.ts` (`myProjectOutputSchema` gains `featureFlags`; export the constant)
- Modify: `apps/api/src/domains/eval/projects/projects.controller.ts` (`toMyProjectDto`)
- Modify: `apps/eval/src/features/agents/evaluation-projects.ts` (`EvaluationProject` keeps `featureFlags`; `hasProjectFeature`)
- Test: the existing e2e spec of `getAllMine` in `apps/api/src/domains/eval/projects/e2e-tests/`, and `apps/eval/src/features/agents/evaluation-projects.spec.ts` (create if absent)
- Modify: the eval MSW project factory in `apps/eval/src/test/factories/eval-world.factory.ts` (default `featureFlags: []`)

**Interfaces:**
- Produces: `EVAL_REPEATED_RUNS_FEATURE_FLAG = "eval-repeated-runs" as const` (eval-contracts); `MyProjectOutputDto.featureFlags: string[]`; `hasProjectFeature(project: EvaluationProject, flag: string): boolean`.

- [ ] **Step 1: Write the failing tests.** API: `it("lists the flags enabled on each project")` enables `eval-repeated-runs` with the `featureFlagRepository` helper of `organization.factory.ts`, then expects `response.body.data[0].featureFlags` to equal `["eval-repeated-runs"]`, and `[]` on a project without flags. Front: `hasProjectFeature({ ...project, featureFlags: ["eval-repeated-runs"] }, EVAL_REPEATED_RUNS_FEATURE_FLAG)` is `true`, and `false` with `featureFlags: []`.
- [ ] **Step 2: Run them and see them fail.** `cd apps/api && node --experimental-vm-modules node_modules/.bin/jest --runInBand --forceExit src/domains/eval/projects` and `npm run test -w @bayes-platform/eval -- evaluation-projects`.
- [ ] **Step 3: Implement.** Add `featureFlag({ key: "eval-repeated-runs", description: "Start the same evaluation run up to 10 times as a series, and see how stable the agent is." })`. `featureFlags: z.array(z.string())` in `myProjectOutputSchema`; the controller maps `project.featureFlags` (the `ProjectModel` from `listUserProjects` carries them). `listEvaluationProjects` keeps the field.
- [ ] **Step 4: Run the tests and see them pass.** Same commands.
- [ ] **Step 5: Commit.** `feat(eval): expose the project's feature flags and add eval-repeated-runs`

### Task 2: Series entities, run columns, migration

**Files:**
- Create: `apps/api/src/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.entity.ts`, `.factory.ts`, `.repository.ts`
- Create: `apps/api/src/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.entity.ts`, `.factory.ts`, `.repository.ts`
- Modify: `apps/api/src/domains/evaluations/conversation/runs/evaluation-conversation-run.entity.ts`, `apps/api/src/domains/evaluations/extraction/runs/evaluation-extraction-run.entity.ts`
- Modify: `apps/api/src/common/all-entities.ts`, `apps/api/src/common/test/test-all-repositories.ts`, `apps/api/src/common/test/test-database.ts`, `apps/api/src/domains/evaluations/evaluations.module.ts`
- Create: `apps/api/src/migrations/<timestamp>-evaluation-run-series.ts` (generated)
- Modify: `apps/api/baselines/madge-circular.json`, `apps/api/.dependency-cruiser-known-violations.json` (regenerated if the new relations add cycles)
- Test: `.../run-series/evaluation-conversation-run-series.repository.spec.ts`, `.../run-series/evaluation-extraction-run-series.repository.spec.ts`

**Interfaces:**
- Produces, conversation entity `EvaluationConversationRunSeries` (`@ConnectEntity("evaluation_conversation_run_series")`): `evaluationConversationDatasetId` (FK, `onDelete: "CASCADE"`), `agentId` (FK as on a run), `agentSettingsId` (FK, `onDelete: "CASCADE"`), `repetitions: number` (`int`), `recordLimit: number | null`, `judgeModel: AgentModel`, `judgeInstructions: string | null`, `judgeInstructionId: string | null` (FK, `onDelete: "SET NULL"`), `description: string | null`, `createdById: string | null` (FK to user, `onDelete: "SET NULL"`), `datasetRecordIds: string[]` (`jsonb`, `dataset_record_ids`), `runs: EvaluationConversationRun[]`.
- Produces, extraction entity `EvaluationExtractionRunSeries` (`evaluation_extraction_run_series`): the same minus the judge fields, plus `keyMapping: EvaluationExtractionRunKeyMapping` (`jsonb`).
- Produces, on each run entity: `seriesId: string | null` (`series_id`, FK to its series, `onDelete: "CASCADE"`), `seriesPosition: number | null` (`series_position`, int).
- Produces, `EvaluationConversationRunSeriesRepository` (same shape for extraction, `connectScope` first on every method):
  - `createSeries(connectScope, fields: Omit<..., ids and timestamps>): Promise<EvaluationConversationRunSeries>`
  - `findOneWithRuns(connectScope, seriesId): Promise<EvaluationConversationRunSeries | null>` (relations `agentSettings`, `runs`)
  - `listWithRuns(connectScope): Promise<EvaluationConversationRunSeries[]>` (newest first)
  - `setJudgeInstruction(connectScope, seriesId, judgeInstructionId): Promise<void>` (conversation only)
  - `setDescription(connectScope, seriesId, description: string | null): Promise<boolean>`
  - `deleteOne(connectScope, seriesId): Promise<boolean>`
- Produces, on `EvaluationConversationRunRepository` (existing custom repository) and a new `EvaluationExtractionRunRepository` if none exists: `createRunsOfSeries(connectScope, fields: {...run fields}, seriesId, repetitions): Promise<Run[]>` creating `pending` runs with positions 1..N.
- Produces, dataset record ids: `listRecordIdsInOrder(connectScope, datasetId, limit: number | null): Promise<string[]>`, ordered by `createdAt` then `id`, on the conversation dataset record repository and on a new `EvaluationExtractionDatasetRecordRepository`.

- [ ] **Step 1: Write the failing repository specs.** For each kind: `createSeries` then `findOneWithRuns` returns the series with its runs after `createRunsOfSeries(..., 3)` and their `seriesPosition` is `[1, 2, 3]`; `findOneWithRuns` with another project's scope is `null`; `listRecordIdsInOrder(scope, datasetId, 2)` returns the two oldest record ids in creation order, and `null` limit returns all.
- [ ] **Step 2: Run them and see them fail** (missing modules).
- [ ] **Step 3: Write the entities, factories and repositories; register them** (`ALL_ENTITIES`, test repositories `evaluationConversationRunSeriesRepository` / `evaluationExtractionRunSeriesRepository`, `clearTestDatabase` after the run tables, module providers and exports).
- [ ] **Step 4: Generate the migration.** `cd apps/api && npm run migration:run && npm run migration:generate`; move and rename it to `src/migrations/<timestamp>-evaluation-run-series.ts` with its class name; check it only creates the two tables and the four run columns with their FKs; `npm run migration:run`, then `migration:revert` and `migration:run` again.
- [ ] **Step 5: Run the specs and `npm run check:boundaries`.** Regenerate the two baselines if new relation cycles show, then biome-format the known-violations JSON.
- [ ] **Step 6: Commit.** `feat(api): add evaluation run series tables`

### Task 3: A run starts on the records its series fixed

**Files:**
- Modify: `apps/api/src/domains/evaluations/conversation/runs/evaluation-conversation-run.types.ts`, `evaluation-conversation-run-starter.service.ts`, `evaluation-conversation-runs.service.ts` (`enqueueExecuteRun`)
- Modify: the same three files under `apps/api/src/domains/evaluations/extraction/runs/`
- Test: `evaluation-conversation-run-starter.service.spec.ts`, `evaluation-extraction-run-starter.service.spec.ts` (create or extend)

**Interfaces:**
- Produces: `Execute...RunJobPayload.datasetRecordIds?: string[] | null`; `enqueueExecuteRun({ ..., datasetRecordIds?: string[] | null })` passes it into the job.

- [ ] **Step 1: Write the failing tests** (per kind): `it("asks the given records, in the given order")`: a dataset of records A, B, C; start with `datasetRecordIds: [C.id, A.id]`; the run records are for C then A, and B is absent. `it("skips a given record that no longer exists")`: ids `[A.id, <random uuid>]` give one run record. `it("asks the whole dataset when the payload has no ids")`: a payload without the field (an older job) behaves as today.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** With ids, load `where: { evaluation<Kind>DatasetId, id: In(ids) }` and sort by the index in `ids`; ignore `recordLimit` (the series already cut the list). Without ids (`?? null`), keep today's code.
- [ ] **Step 4: Run the starter specs and the existing runs e2e specs of `apps/api/src/domains/eval/evaluations/*/runs/e2e-tests/`.** All pass.
- [ ] **Step 5: Commit.** `feat(api): start an evaluation run on a fixed list of records`

### Task 4: Stability computation

**Files:**
- Create: `apps/api/src/domains/evaluations/run-series/run-series-stability.ts` (shared: `median`, `runSeriesStatusOf`, `figuresOf`)
- Create: `apps/api/src/domains/evaluations/conversation/run-series/conversation-run-series-stability.ts`
- Create: `apps/api/src/domains/evaluations/extraction/run-series/extraction-run-series-stability.ts`
- Test: a `.spec.ts` beside each

**Interfaces:**
- Produces, shared:
  - `median(values: number[]): number | null` (null on empty; mean of the two middle values on an even count)
  - `runSeriesStatusOf(statuses: RunStatus[]): "running" | "completed" | "failed" | "cancelled"`: `running` if one is `pending` or `running`; else `failed` if one failed; else `cancelled` if one was cancelled; else `completed`
  - `figuresOf(values: number[]): { average: number | null; median: number | null; min: number | null; max: number | null }`
- Produces, conversation: `conversationStabilityOf(input: { datasetRecordIds: string[]; runs: { runId: string; position: number; records: ConversationRunRecordLike[] }[] }): ConversationStability`, where `runs` holds only the completed runs, `ConversationRunRecordLike` = `{ evaluationConversationDatasetRecordId: string | null; input: string; expectedOutput: string; status: "graded" | "error" | "running" | "cancelled"; score: number | null }`, and
  ```ts
  type ConversationStability = {
    stableRecords: number | null // null below 2 completed runs
    totalRecords: number
    rows: {
      key: string // dataset record id, or `deleted:<occurrence>:<json [input, expectedOutput]>`
      evaluationConversationDatasetRecordId: string | null
      input: string
      expectedOutput: string
      scores: { runId: string; position: number; status: ConversationRunRecordLike["status"] | null; score: number | null }[]
      median: number | null
      spread: number | null // max - min of the graded scores
      errors: number
      isStable: boolean | null // null below 2 completed runs
    }[] // sorted: errors desc, spread desc (null last), then dataset order
  }
  ```
  The row key follows `comparisonRowsOf` in `apps/eval/src/features/conversation-runs/comparison.ts`. Dataset order is the index in `datasetRecordIds`; deleted records come after, in the order the first run holds them.
- Produces, extraction: `extractionStabilityOf(input: { datasetRecordIds: string[]; scoredKeys: string[]; runs: { runId; position; records: ExtractionRunRecordLike[] }[] }): ExtractionStability`, with `ExtractionRunRecordLike` = `{ evaluationExtractionDatasetRecordId: string; status: "match" | "mismatch" | "error" | "running" | "cancelled"; comparison: Record<string, { agentValue: unknown }> | null }` and rows `{ key, evaluationExtractionDatasetRecordId, results: { runId; position; status: ... | null }[], perfectMatches: number, varyingFields: string[], errors: number, isStable: boolean | null }`, sorted errors desc, then `perfectMatches / runs` asc, then `varyingFields.length` desc, then dataset order. A field varies when `JSON.stringify(agentValue)` differs between runs (a missing comparison counts as its own value).
- A row is stable when every completed run has a record for it, none is `error`, and (conversation) all scores are equal / (extraction) no scored field varies.

- [ ] **Step 1: Write the failing tests.** Shared: `median([3, 1, 2]) === 2`, `median([1, 2, 3, 4]) === 2.5`, `median([]) === null`; `runSeriesStatusOf(["completed", "running"]) === "running"`, `(["failed", "cancelled", "completed"]) === "failed"`, `(["cancelled", "completed"]) === "cancelled"`, `(["completed", "completed"]) === "completed"`. Conversation: three runs scoring a record `[4, 4, 4]` → `isStable: true, spread: 0, median: 4`; `[5, 2, 4]` → `isStable: false, spread: 3`, sorted before the stable row; a record with one `error` → `errors: 1, isStable: false`, sorted first; a record that run 2 lacks → `isStable: false`; two runs whose records have `evaluationConversationDatasetRecordId: null` and the same input and expected output → one row; one completed run only → `stableRecords: null` and every `isStable: null`. Extraction: all `match` with the same values → stable, `perfectMatches: 3`; same statuses but field `title` differs in one run → `varyingFields: ["title"]`, not stable; an `fyi` key that varies is not in `varyingFields` (only `scoredKeys`).
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the pure functions.** No I/O, no Nest.
- [ ] **Step 4: Run them and see them pass.**
- [ ] **Step 5: Commit.** `feat(api): compute the stability of an evaluation run series`

### Task 5: Series services

**Files:**
- Create: `apps/api/src/domains/evaluations/conversation/run-series/evaluation-conversation-run-series.service.ts` and `.service.spec.ts`
- Create: `apps/api/src/domains/evaluations/extraction/run-series/evaluation-extraction-run-series.service.ts` and `.service.spec.ts`
- Modify: `evaluation-conversation-runs.service.ts` (extract the checks of `createRun` into `validateRunFields`), `evaluations.module.ts` (provide and export both services)

**Interfaces:**
- Consumes: Task 2 repositories, Task 3 `enqueueExecuteRun({ datasetRecordIds })`, Task 4 functions, `EvaluationConversationRunsService.{deleteRun, removePendingJobsForRun, markRunCancelled, getRunRecordsPaginated}`, `EvaluationJudgeInstructionsService.linkNewRun`, `TransactionService.run`.
- Produces, conversation (extraction mirrors it without the judge fields and with `keyMapping`):
  - `createSeries({ connectScope, userId, fields: { evaluationConversationDatasetId, agentId, agentSettingsId, judgeModel, judgeInstructions, judgeInstructionId: startedFrom, description, repetitions, recordLimit } }): Promise<SeriesWithRuns>`: validate the fields once; read the ordered record ids (`listRecordIdsInOrder`); 422 `"The dataset has no records"` when empty; in one `transactionService.run()`, create the series and its N runs; link the saved judge instructions once on the first run with `linkNewRun`, and point the series and the other runs at the same id; after commit, enqueue the N runs with `datasetRecordIds`; if an enqueue throws, `deleteSeries` and rethrow.
  - `getSeries(connectScope, seriesId)`, `listSeries(connectScope)`
  - `getStability({ connectScope, series, page, limit }): Promise<{ stability figures and the page of rows }>`: load all records of the completed runs (through the run records' repository), call `conversationStabilityOf`, compute `figuresOf` over the completed runs' `summary.averageScore` (extraction: `summary.perfectMatches / summary.total`), slice the rows.
  - `getRecordAcrossRuns({ connectScope, series, key }): Promise<{ runId; position; status; record | null }[]>`: every run of the series, in position order.
  - `cancelSeries({ connectScope, series })`: for each run still `pending` or `running`, remove its pending jobs (best effort, as the run cancel does) and mark it cancelled, then notify its status.
  - `deleteSeries({ connectScope, seriesId })`: `deleteRun` for each run, then delete the series; 404 when absent.
  - `setDescription({ connectScope, series, description })`.

- [ ] **Step 1: Write the failing service specs** (transactional test DB, factories). `createSeries` with `repetitions: 3, recordLimit: 2` on a dataset of 3 records creates 3 pending runs with positions 1..3, stores the 2 oldest record ids, and the batch service mock received 3 execute jobs each with those 2 ids. Saved judge instructions → all 3 runs and the series have the same `judgeInstructionId`. An empty dataset → 422 and no series. A failing enqueue → no series and no run left. `deleteSeries` removes the series, its runs and their records. `cancelSeries` cancels the running runs and leaves a completed one completed. Deleting the dataset through `EvaluationConversationDatasetsService.deleteDataset` removes the series too (FK cascade).
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement both services.**
- [ ] **Step 4: Run them and the runs' service specs; all pass.**
- [ ] **Step 5: Commit.** `feat(api): create, read, cancel and delete evaluation run series`

### Task 6: Conversation series routes

**Files:**
- Create: `packages/eval-contracts/src/evaluations/run-series.dto.ts` (shared constants and schemas), `conversation-run-series.dto.ts`, `conversation-run-series.routes.ts`; export from `packages/eval-contracts/src/index.ts`
- Modify: `packages/eval-contracts/src/evaluations/conversation-runs.dto.ts` (`conversationRunOutputSchema` gains `seriesId: z.uuid().nullable()`, `seriesPosition: z.number().int().nullable()`)
- Create: `apps/api/src/common/context/resolvers/evaluation-conversation-run-series-context.resolver.ts`; register in `evaluation-context.module.ts`, `resource-context.guard.ts`, `require-context.decorator.ts`, `request.interface.ts` (`EndpointRequestWithEvaluationConversationRunSeries`)
- Create: `apps/api/src/domains/eval/evaluations/conversation/run-series/run-series.controller.ts`, `run-series.mappers.ts`; register in `eval.module.ts`
- Modify: `apps/api/src/domains/eval/evaluations/conversation/runs/run.mappers.ts`, `runs.controller.ts` (`deleteOne` answers 409 `"A run of a series is deleted with its series"` when `seriesId` is set)
- Test: `apps/api/src/domains/eval/evaluations/conversation/run-series/e2e-tests/{auth,create-one,get-all,get-one,get-stability,get-record,cancel-one,delete-one,update-one}.spec.ts`; add the 409 case to `.../runs/e2e-tests/delete-one.spec.ts`

**Interfaces:**
- Produces, `run-series.dto.ts`: `RUN_SERIES_MIN_REPETITIONS`, `RUN_SERIES_MAX_REPETITIONS`, `runSeriesStatusSchema = z.enum(["running", "completed", "failed", "cancelled"])`, `runSeriesFiguresSchema = z.object({ average, median, min, max }: z.number().nullable())`, `RUN_SERIES_ROWS_PAGE_SIZE = 50`, `runSeriesRowsQuerySchema` (`page`, `limit` 1..100, as the records' query).
- Produces, `EvalConversationRunSeriesRoutes` at `${PROJECT_PATH}/evaluation-conversation-run-series` and `/:evaluationConversationRunSeriesId`:
  - `getAll` → `z.array(conversationRunSeriesOutputSchema)`
  - `getOne` → `conversationRunSeriesOutputSchema`: `{ id, evaluationConversationDatasetId, agentId, agentSettings (as on a run), repetitions, recordLimit, judgeModel, judgeInstructions, judgeInstructionId, description, status: runSeriesStatusSchema, runs: { id, position, status: conversationRunStatusSchema, summary: conversationRunSummarySchema.nullable() }[], createdAt, updatedAt }`
  - `createOne` (POST, body `conversationRunInputSchema.extend({ repetitions: z.number().int().min(2).max(10), recordLimit: z.number().int().min(1).nullable() })`) → series
  - `getStability` (GET `/stability`, query rows page) → `{ completedRuns, totalRuns, figures, stableRecords: nullable, totalRecords, rows, total, page, limit }` with the row shape of Task 4
  - `getRecord` (GET `/record`, query `{ key: z.string().min(1) }`) → `{ key, runs: { runId, position, status, record: conversationRunRecordOutputSchema.nullable() }[] }`
  - `cancelOne` (POST `/cancel`) → series; `deleteOne` → `successOutputSchema`; `updateOne` (PATCH, body `conversationRunUpdateInputSchema`) → series
- Activities: `evaluationConversationRunSeries.{create,cancel,delete,update}`.
- `createOne` handler: copy the checks of the run's `createOne` (judge model available, version resolved and not a draft, saved instructions of the project), then `projectsService.hasFeature({ connectScope, feature: "eval-repeated-runs" })` false → `ForbiddenException("Repeated runs are not enabled on this project")`, before any write.

- [ ] **Step 1: Write the failing e2e specs** with `testSchemaRequester` and `expectSchemaResponse`. `create-one`: with the flag, `repetitions: 3` answers 201 with 3 `pending` runs, positions 1..3; without the flag 403 and no series; `repetitions: 1` and `11` answer 400; a draft version 422. `get-stability`: seed a series of 3 completed runs with run records (factories) scoring one record `[4, 4, 4]` and another `[5, 2, 4]` → `stableRecords: 1`, first row is the unstable one, `figures.median` is the median of the three `summary.averageScore`. `get-record` returns 3 entries in position order. `delete-one` removes the series and its runs. Flag removed after creation: `getOne` and `getStability` still 200. `auth.spec.ts`: no token 401, a member without the run permission 403, the evaluator role allowed, for every route. Runs' `delete-one`: a run of a series answers 409.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement contracts, resolver, controller, mappers.** Rebuild the contracts (`npm run build -w @bayes-platform/eval-contracts`) so the API requires the new exports.
- [ ] **Step 4: Run the folder's e2e specs, `src/domains/eval/routes.spec.ts`, and the runs' e2e specs; all pass.**
- [ ] **Step 5: Commit.** `feat(api): serve conversation run series to Evaluation`

### Task 7: Extraction series routes

**Files:** the extraction counterparts of Task 6: `packages/eval-contracts/src/evaluations/extraction-run-series.{dto,routes}.ts`, `extraction-runs.dto.ts` (`seriesId`, `seriesPosition`), `evaluation-extraction-run-series-context.resolver.ts`, `apps/api/src/domains/eval/evaluations/extraction/run-series/`, extraction `run.mappers.ts` and `runs.controller.ts` (409), e2e specs in `.../extraction/run-series/e2e-tests/`.

**Interfaces:**
- Produces `EvalExtractionRunSeriesRoutes` at `${PROJECT_PATH}/evaluation-extraction-run-series`, same keys as Task 6. Create body: `extractionRunInputSchema.extend({ repetitions, recordLimit })`. Series output: the conversation one with `evaluationExtractionDatasetId` and `keyMapping` instead of the judge fields, runs' `summary: extractionRunSummarySchema.nullable()`. Stability rows: Task 4's extraction row plus `datasetRecordData: z.record(z.string(), z.unknown())` (what names the record on screen, as the run records carry it). `getRecord` entries carry `record: extractionRunRecordOutputSchema.nullable()`.
- The create handler keeps the run's extra check: an archived version answers 422.

- [ ] **Step 1: Write the failing e2e specs**, as in Task 6, with extraction cases: a field whose value differs in one run shows in `varyingFields`; `figures` are over `perfectMatches / total`.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them, `routes.spec.ts` and the extraction runs' e2e specs; all pass.**
- [ ] **Step 5: Commit.** `feat(api): serve extraction run series to Evaluation`

### Task 8: Evaluation data layer for series

**Files:**
- Create: `apps/eval/src/features/conversation-run-series/{index.ts, api/keys.ts, api/queries.ts, api/mutations.ts, load-conversation-run-series.ts}`
- Create: `apps/eval/src/features/extraction-run-series/` (same files)
- Create: `apps/eval/src/test/msw/run-series-handlers.ts`, `apps/eval/src/test/factories/run-series.factory.ts`; register the handlers in `apps/eval/src/test/msw/handlers.ts`
- Modify: `apps/eval/src/test/factories/conversation-runs.factory.ts` and the extraction run factory (`seriesId: null`, `seriesPosition: null`)
- Test: `apps/eval/src/features/conversation-run-series/api/queries.spec.ts`, `.../mutations.spec.ts` (and extraction)

**Interfaces:**
- Produces: `conversationRunSeriesKeys`, `conversationRunSeriesQueryOptions(params)` (polls with `pollWhile` while `status === "running"`, `ACTIVE_RUN_REFETCH_INTERVAL_IN_MILLISECONDS`), `conversationRunSeriesStabilityQueryOptions(params, page)` (same polling, keyed by page), `conversationRunSeriesRecordQueryOptions(params, key)`, `useStartConversationRunSeries(project)` (one call to `createOne`; on settled invalidates the project's runs and series), `useCancelConversationRunSeries`, `useDeleteConversationRunSeries`, `loadConversationRunSeries(queryClient, params)`. Same names with `Extraction` for the other kind. Params type: `ConversationRunSeriesParamsDto = ProjectParamsDto & { evaluationConversationRunSeriesId: string }`.

- [ ] **Step 1: Write the failing tests** on the MSW handlers: the series query of a running series has a refetch interval and of a completed one none; `useStartConversationRunSeries` posts `{ ..., repetitions: 3, recordLimit: null }` and returns the series.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them; pass.**
- [ ] **Step 5: Commit.** `feat(eval): read and start run series`

### Task 9: Repetitions in the run panels, series badge in the runs list

**Files:**
- Modify: `apps/eval/src/features/conversation-runs/schemas.ts` (`repetitions: z.number().int().min(1).max(10)`), `components/RunEvaluationPanel.tsx`, `components/conversation-run-columns.tsx`
- Modify: `apps/eval/src/features/extraction-runs/schemas.ts`, `components/RunExtractionPanel.tsx`, `components/extraction-run-columns.tsx`
- Modify: the dataset pages that open the panels (`ConversationDatasetPage.tsx`, `ExtractionDatasetPage.tsx`) to pass `canRepeat`
- Create: `apps/eval/src/components/shared/RepetitionsField.tsx`, `apps/eval/src/components/shared/RunSeriesBadge.tsx`
- Test: `RunEvaluationPanel.spec.tsx`, `RunExtractionPanel.spec.tsx` (extend or create), the runs list spec `apps/eval/src/routes/.../evaluations/runs.spec.tsx`

**Interfaces:**
- Consumes: Task 1 `hasProjectFeature`, Task 8 `useStart*RunSeries`.
- Produces: panel prop `canRepeat: boolean`; `RepetitionsField` (number input 1..10, label "Repetitions", description "Runs the same evaluation several times to see how stable the agent is."); `RunSeriesBadge({ position, repetitions, href params })` showing `2/5` and linking to the series page of Task 10.

- [ ] **Step 1: Write the failing tests.** Without `canRepeat`, no "Repetitions" field and a start creates one run (today's test still passes). With `canRepeat` and repetitions 3, the panel posts to the series route with `repetitions: 3` and navigates to `.../series/$seriesId`. Repetitions 11 shows the field's error. A run with `seriesId` and `seriesPosition: 2` in a series of 5 shows a `2/5` link in the runs list; a run without shows none.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** With repetitions 1, the panel keeps `useStart*Run`; with 2 or more it calls `useStart*RunSeries` with `recordLimit` from the scope field. The badge needs the series' repetitions: read them from the project series query of Task 8.
- [ ] **Step 4: Run them; pass.**
- [ ] **Step 5: Commit.** `feat(eval): start a run series from the run panels`

### Task 10: The series page

**Files:**
- Create: `apps/eval/src/routes/_authenticated/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId/series/$seriesId.tsx` (search: `page`, `record` key of the open sheet)
- Create: `apps/eval/src/components/shared/RunSeriesFigures.tsx` (average, median, min, max, "Stable records: {stable} of {total}", "{completed} of {total} runs completed", "Not enough completed runs to measure stability" when `stableRecords` is null)
- Create: `apps/eval/src/features/conversation-run-series/components/{ConversationRunSeriesPage.tsx, ConversationSeriesRows.tsx, ConversationSeriesRecordSheet.tsx}`
- Create: `apps/eval/src/features/extraction-run-series/components/{ExtractionRunSeriesPage.tsx, ExtractionSeriesRows.tsx, ExtractionSeriesRecordSheet.tsx}`
- Create: `apps/eval/src/stories/RunSeries.stories.tsx`
- Modify: `apps/eval/src/locales/*.po` (extract; translate `fr`)
- Test: `apps/eval/src/routes/.../evaluations/series.spec.tsx`, component specs beside the rows

**Interfaces:**
- Consumes: Task 8 queries and mutations, Task 4 row shapes through the contracts.
- Page layout: header with the version (`RunVersionButton`), judge or key mapping, status (`RunStatusBadge`), Cancel (while running) and Delete (with `canDelete`); `RunSeriesFigures`; the rows table, paged with `page`; the sheet opened by `record=<key>`.
- Conversation row: input (truncated), one score cell per completed run (header `Run 1`..`Run N` by position), median, spread with a warning icon when > 0, "Stable" when `isStable`. Extraction row: label from `datasetRecordData` (the input columns, as `comparisonRowsOf` of extraction builds it), one status cell per run, `3/5`, the varying field names.
- Sheet: for each run in position order, its answer and score with the judge's grade (conversation) or its field values with mismatches marked (extraction); a run that has no record for it says "Not asked in this run".

- [ ] **Step 1: Write the failing route tests** on MSW: a completed conversation series shows the median figure and "Stable records: 1 of 2", the unstable row first; clicking a row opens the sheet with 3 answers in run order; a series with 1 completed run shows "Not enough completed runs to measure stability"; an extraction series shows `varyingFields`; an unknown series id shows the not-found state.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the route, components and stories;** run `npm run i18n:extract -w @bayes-platform/eval` and translate the new French entries.
- [ ] **Step 4: Run `npm run check -w @bayes-platform/eval`;** it passes.
- [ ] **Step 5: Commit.** `feat(eval): show the stability of a run series`

### Task 11: Whole-feature checks

- [ ] **Step 1:** `npm run biome:check`, `npm run typecheck`, `cd apps/api && npm run check:boundaries`, the API tests of `src/domains/eval/` and `src/domains/evaluations/` (`npm run test:parallel` per `apps/api/CLAUDE.md`), `npm run check -w @bayes-platform/eval`. All exit 0.
- [ ] **Step 2:** Run `/end-feature` (changelog entry per `docs/changelog.md`, frontend conventions review, PR).
