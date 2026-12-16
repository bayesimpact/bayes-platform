# Status and Origin of a Dataset Record Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each record of a conversation dataset shows where its review stands and where it comes from.

**Architecture:** Two columns on the record entity. The Evaluation contracts expose them, with one new route that sets the status of several records. The API derives the origin: from the conversation's session type for a saved answer, from the caller otherwise. Evaluation counts and filters on the client, since it already loads every record.

**Tech Stack:** NestJS, TypeORM, Zod 4 schema routes, React 19, TanStack Query/Router/Table v8, Lingui, Jest, Vitest with MSW.

**Spec:** `docs/superpowers/specs/2026-12-16-eval-record-status-design.md`

## Global Constraints

- Statuses: `draft`, `needs_changes`, `validated`. Labels: Draft, Needs changes, Validated.
- Origins: `desk`, `playground`, `review_campaign`, `manual`, `mcp`, or null. Labels: Desk, Playground, Review campaign, Added by hand, MCP, –.
- A run asks the same records as before, whatever their status.
- `evaluation.conversation.dataset.update` covers the status. No new permission.
- The migration is generated, never written by hand. Service code adds no `Repository<T>`.
- Evaluation texts exist in en, fr, de, es, it and pl. No function over 200 lines.
- MCP has no tool to change a status. Its server version becomes `1.8.0`.

## Review Focus

1. A subset-only change of a record saved with spaces around its text: the form sends it trimmed, and the record keeps its status (Task 1).
2. A conversation purged between the draft and the save: the test case still saves, with its origin (Task 2).
3. A save that names a conversation the person may not read: 404, and nothing is written (Task 2).
4. More than 1,000 records selected: every one gets the status (Task 4).
5. A record that leaves the filtered list after its status changed: the selection lets it go (Task 4).

---

### Task 1: Status and origin in the API

**Files:**
- Create: `apps/api/src/domains/evaluations/conversation/datasets/records/evaluation-conversation-dataset-record.types.ts`
- Create: `apps/api/src/migrations/<timestamp>-evaluation-dataset-record-status.ts` (generated)
- Modify: the record entity, factory and repository in the same folder, `evaluation-conversation-datasets.service.ts`
- Modify: `packages/eval-contracts/src/evaluations/conversation-datasets.{dto,routes}.ts`
- Modify: `apps/api/src/domains/eval/evaluations/conversation/datasets/{datasets.controller,dataset.mappers}.ts`
- Test: `e2e-tests/{records-status,update-record,create-record,create-records,duplicate-one,get-all,auth}.spec.ts` beside the controller

**Interfaces:**
- Produces, types file: `EvaluationConversationDatasetRecordStatus`, `EvaluationConversationDatasetRecordOrigin`.
- Produces, contracts: `conversationDatasetRecordStatusSchema`, `ConversationDatasetRecordStatusDto`, `conversationDatasetRecordOriginSchema`, `ConversationDatasetRecordOriginDto`, `ConversationDatasetRecordsStatusInputDto` (`{ recordIds, status }`), `CONVERSATION_DATASET_RECORDS_STATUS_MAX = 1_000`, `status` and `origin` on the record output, `validatedRecordCount` on the dataset output, route `EvalConversationDatasetsRoutes.setRecordsStatus` (`POST .../records/status`, 200, `successOutputSchema`).
- Produces, service: `setRecordsStatus({ connectScope, datasetId, recordIds, status }): Promise<void>`, `countValidatedRecordsByDatasetId({ connectScope, datasetIds? }): Promise<Record<string, number>>`, and a required `origin` on `createRecord` and `createRecords`.

- [ ] **Step 1: Write the failing tests**
  - `records-status.spec.ts`: sets `validated` on two of three records and records the activity `evaluationConversationDataset.setRecordsStatus`; accepts an id given twice; one id of another dataset answers 404 and changes nothing; an empty list and an unknown status answer 400.
  - `update-record.spec.ts`: a validated record becomes `draft` when its input changes, and when its expected output changes; it stays `validated` when only its subset changes; a record stored as `"  Original question  "` stays `validated` when the trimmed text is sent.
  - `create-record.spec.ts`, `create-records.spec.ts`: `{ status: "draft", origin: "manual" }`.
  - `duplicate-one.spec.ts`: the copies keep `validated`/`desk` and `needs_changes`/null, and the answer's `validatedRecordCount` is 1.
  - `get-all.spec.ts`: `validatedRecordCount` counts the validated records only, and is 0 without any.
  - `auth.spec.ts`: a `setRecordsStatus` case shaped like `updateRecord`.
- [ ] **Step 2: Run them.** `npx jest src/domains/eval/evaluations/conversation/datasets` in `apps/api`. Expected: FAIL.
- [ ] **Step 3: Implement.** `copyRecords` lists its columns by hand in SQL: add both. `updateRecord` compares trimmed texts. `setRecordsStatus` follows `moveRecords`: one transaction, rolled back when the count differs.
- [ ] **Step 4: Generate the migration,** rename it and move it out of `pending/`, then run it.
- [ ] **Step 5: Run the tests again.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(eval): status and origin of a dataset record in the API`

### Task 2: Origin of a saved answer

**Files:**
- Modify: `evaluation-conversation-test-cases.{service,controller}.ts`
- Modify: `packages/api-contracts/src/evaluations/evaluation-conversation-test-cases.dto.ts`, `packages/studio-contracts/src/test-cases/test-cases.dto.ts`
- Modify: `apps/studio/src/features/test-cases/test-cases.ts` and `components/SaveAsTestCaseDialog.tsx`
- Modify: `apps/web/src/studio/features/test-cases/{test-cases.spi,test-cases.thunks}.ts` and `external/test-cases.api.ts`
- Test: `test-cases/e2e-tests/create-one.spec.ts`, the playground's `test-cases.spec.tsx`

**Interfaces:**
- Consumes: `EvaluationConversationDatasetRecordOrigin`.
- Produces: an optional `agentMessageId` in both create payloads; `testCaseInputOf(source, judgement, reviewed)`.

- [ ] **Step 1: Write the failing tests.** API: `live` gives `desk`, `playground` gives `playground`, `review_campaign_tester` gives `review_campaign`; no `agentMessageId` gives null; a purged conversation still saves; someone else's conversation answers 404 and writes nothing. Playground: the saved payload holds the reply's `agentMessageId`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Extract the access check of `loadSavedAnswer` into `findReadableAnswer`, which both use. Map the session type with a `satisfies Record<ConversationAgentSessionType, …>`.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(eval): keep the origin of an answer saved as a test case`

### Task 3: MCP

**Files:**
- Modify: `apps/api/src/domains/mcp-endpoint/{mcp-evaluation-tools.service,agent-creation-mcp-server}.ts`, `docs/mcp-endpoint.md`
- Test: `e2e-tests/mcp-evaluation-tools.spec.ts`

- [ ] **Step 1: Write the failing test.** Records added by `add_dataset_records` are listed with `status: "draft"` and `origin: "mcp"`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement,** set `MCP_SERVER_VERSION` to `1.8.0` and describe both fields in `list_dataset_records`.
- [ ] **Step 4: Run it again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(mcp): return the status and the origin of dataset records`

### Task 4: Evaluation

**Files:**
- Create in `apps/eval/src/lib/`: `record-status.ts` (`RECORD_STATUS_ORDER`, `RECORD_STATUS_LABELS`, `RECORD_ORIGIN_LABELS`, `countRecordsByStatus`)
- Create in `features/conversation-datasets/components/`: `RecordStatusBadge.tsx`, `RecordsStatusSummary.tsx`, `RecordsStatusFilter.tsx`, `SetRecordsStatusMenu.tsx`, `RecordActionsMenu.tsx`
- Modify: `ConversationRecordsSection.tsx`, `RecordsSelectionBar.tsx`, `conversation-record-columns.tsx`, `ConversationDatasetPage.tsx`, `api/mutations.ts`, `lib/dataset-search.ts`, the dataset route, `dataset-columns.tsx`, `DatasetsTable.tsx`, the factory and MSW handlers, the six catalogs, `apps/eval/AGENTS.md`
- Test: `evaluations/record-status.spec.tsx` beside the route; `subsets.spec.tsx`, whose "no box without a subset" test changes

**Interfaces:**
- Consumes: the contracts of Task 1.
- Produces: `useSetConversationDatasetRecordsStatus(dataset)`, which sends chunks of `CONVERSATION_DATASET_RECORDS_STATUS_MAX`; the `recordStatus` search param.

- [ ] **Step 1: Write the failing tests**
  - The summary reads "2 validated", "1 needs changes", "9 drafts", and follows the subset that shows.
  - `?recordStatus=validated` shows only validated records, combined with `?subset=`; a status no record has says "No record has this status."
  - A record's menu marks it as validated, with a toast, and offers no item for its current status.
  - The selection bar sets the status of two records, and the selection empties.
  - 1,001 records selected: all are validated.
  - A dataset with no subset shows the boxes and the status menu, and no "Move to subset".
  - Without the update permission: statuses show, and no box or menu does.
  - The list shows "2 / 12" under Validated; the list of extraction datasets has no such column.
- [ ] **Step 2: Run them.** `npx vitest run record-status subsets` in `apps/eval`. Expected: FAIL.
- [ ] **Step 3: Implement,** then `npm run i18n:extract -w @bayes-platform/eval` and write the five translations.
- [ ] **Step 4: Run** `npm run check -w @bayes-platform/eval`. Expected: exit code 0.
- [ ] **Step 5: Look at the page** in the worktree's environment, in light and dark themes.
- [ ] **Step 6: Commit** `feat(eval): show, filter and set the status of dataset records`

### Task 5: Full checks

- [ ] **Step 1:** `npm run biome:check`, `npm run typecheck`, `npm run test`, and the `check` of eval and studio. Expected: exit code 0 each.
- [ ] **Step 2:** `/end-feature`, which writes the changelog entry and opens the pull request.
