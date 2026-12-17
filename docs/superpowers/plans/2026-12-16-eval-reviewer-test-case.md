# Save a reply as a test case from a review campaign: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A reviewer of a campaign who also evaluates the project saves a reply of a tester's session as a record of a conversation dataset, from Evaluation.

**Architecture:** Four `eval/` routes under the session of the campaign call the existing `EvaluationConversationTestCasesService`, which learns to read an answer of a session its caller already authorized. `apps/eval` gets a `features/test-cases` with the button and the two-step dialog, shown under each reply through the `renderReplyActions` slot the shared chat already has.

**Tech Stack:** NestJS with `@SchemaRoute`, Zod 4 contracts, React 19, TanStack Query, React Hook Form, Lingui, Vitest with MSW, Jest.

**Spec:** `docs/superpowers/specs/2026-12-16-eval-reviewer-test-case-design.md`

## Global constraints

- Work in a worktree on the branch `feat/eval-reviewer-test-case`. `npm ci`, never `npm install`. No new dependency.
- Commit only when the user asks for it. Each task ends with its checks green and the diff left uncommitted.
- Checks are on permissions, never on a role's name: `REVIEW_CAMPAIGN_REVIEWER_SESSION_READ_PERMISSION` on the campaign, `EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION` on the project, and `EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION` for a new dataset.
- No new permission, grant or migration. No change in `apps/studio`, `apps/web`, `packages/chat` or `packages/studio-contracts`.
- `apps/eval` imports nothing from another app and copies no file: write the dialog again, with the Studio's behavior and texts, in Evaluation's own patterns.
- Texts say workspace, never project. Six languages: en, fr, de, es, it, pl.
- Sample data is neutral. No single-letter variable in a loop.

## Review focus

- A reply that failed or was cut: the draft answers 422, and the dialog says the reply has no content to save, with no Retry (Task 3).
- The dataset is deleted, or the evaluator role removed, between the draft and the save: the save fails, the dialog stays open and keeps the edited texts (Task 3).
- The datasets fail to load: the transcript still shows and the button stays disabled (Task 3).
- A message id of another session, even of the same campaign: 404, and the LLM is not called (Tasks 1 and 2).
- A closed campaign: the reviews are locked, but saving a test case still works (Tasks 2 and 3).

---

### Task 1: The service reads an answer of an authorized session

**Files:**
- Modify: `apps/api/src/domains/evaluations/conversation/test-cases/evaluation-conversation-test-cases.service.ts`
- Modify: `apps/api/src/domains/evaluations/evaluations.module.ts` (export the service)
- Test: `apps/api/src/domains/evaluations/conversation/test-cases/evaluation-conversation-test-cases.service.spec.ts`

**Interfaces:**
- Produces, on `draftInput`, `draftExpectedOutput` and `anonymize`: an optional `authorizedSessionId?: string`, added to `AnswerReference`. When set, an answer is readable when `session.id === authorizedSessionId`, and nothing else is checked. When absent, `canReadConversation` decides as today.
- Produces, on `createTestCase`: an optional `origin?: EvaluationConversationDatasetRecordOrigin`. When set, it is the record's origin and no message is read. `agentMessageId` stays `string | null`.

- [ ] **Step 1: Write the failing tests**, in a `describe("with a session its caller authorized")`. The caller is a colleague who owns nothing of the conversation (`addUserToOrganization`, as the spec's other tests do):
  - `drafts from an answer of that session`: `draftInput({ ..., inputMode: "lastMessage", authorizedSessionId: answer.sessionId })` resolves with `draft.lastUserMessage` equal to the seeded question and `agentSessionId` equal to `answer.sessionId`.
  - `does not find an answer of another session`: with `authorizedSessionId` of a second seeded session, `draftInput`, `draftExpectedOutput` and `anonymize` each reject with `NotFoundException`, and `mockProvider.getCalls()` has length 0.
  - `does not find the caller's own answer in another session`: the owner of the conversation, with another `authorizedSessionId`, gets `NotFoundException`.
  - `takes the origin it is given`: `createTestCase({ ..., agentMessageId: null, origin: "review_campaign" })` saves a record with `{ origin: "review_campaign", status: "draft" }`.
- [ ] **Step 2: Run them**, in `apps/api`: `npm run test -- src/domains/evaluations/conversation/test-cases/evaluation-conversation-test-cases.service.spec.ts`. Expected: the new tests fail.
- [ ] **Step 3: Implement** in `findReadableAnswer` and `createTestCase`. Update the class comment: it says who may read a conversation. Add the service to the module's `exports`.
- [ ] **Step 4: Run the whole `test-cases` folder.** Expected: all pass, and no existing test changed.

### Task 2: The contracts and the four routes

**Files:**
- Create: `packages/eval-contracts/src/review-campaigns/reviewer-test-cases.dto.ts`
- Modify: `packages/eval-contracts/src/review-campaigns/review-campaigns.routes.ts`, `packages/eval-contracts/src/index.ts`
- Create: `apps/api/src/domains/eval/review-campaigns/reviewer/reviewer-test-cases.controller.ts`
- Modify: `apps/api/src/domains/eval/eval.module.ts`, `docs/rbac-permission-matrix.md`
- Test: `apps/api/src/domains/eval/review-campaigns/reviewer/e2e-tests/test-cases.spec.ts`

**Interfaces:**
- Consumes: `authorizedSessionId` and `origin` of Task 1.
- Produces `EvalReviewerTestCasesRoutes`, all POST, with `params: campaignSessionParamsSchema`, under `${CAMPAIGN_PATH}/agent-sessions/:sessionId/test-cases`:

| Route | Path | Body | Response |
|---|---|---|---|
| `createOne` | (none) | `createReviewerTestCaseInputSchema` | `{ datasetId: uuid, recordId: uuid }` |
| `draftInput` | `/draft-input` | `{ agentMessageId: uuid, inputMode: testCaseInputModeSchema.nullable() }` | `testCaseInputDraftOutputSchema` |
| `draftExpectedOutput` | `/draft-expected-output` | `{ agentMessageId: uuid, comment: trimmed, min 1 }` | `{ expectedOutput: string }` |
| `anonymize` | `/anonymize` | `{ agentMessageId: uuid, text: trimmed, min 1 }` | `{ text: string }` |

- `testCaseInputModeSchema = z.enum(["conversation", "lastMessage"])`, type `TestCaseInputModeDto`.
- `testCaseInputDraftOutputSchema = { inputMode, input: string, lastUserMessage: string, earlierTurnCount: number }`, type `TestCaseInputDraftOutputDto`.
- `createReviewerTestCaseInputSchema = z.strictObject({ datasetId: uuid.nullable(), newDatasetName: trimmed string, min DATASET_NAME_MIN_LENGTH, nullable, input: trimmed min 1, expectedOutput: trimmed min 1, comment: trimmed string, nullable })`, type `CreateReviewerTestCaseInputDto` (`z.input`).

- [ ] **Step 1: Write the contracts**, then `npm run build -w @bayes-platform/eval-contracts`.
- [ ] **Step 2: Write the failing e2e spec**, on `EvalModule` and `ActivitiesModule`, with `testSchemaRequester`. Seed a tester's session with one exchange before the last answer, and a caller who holds `review_campaign_reviewer` on the campaign and `OWNER_EVALUATOR_PROJECT_MEMBERSHIP` on the project, each of which a test can leave out. For each of the four routes:
  - no token: 401; an unknown session: 404; a malformed session id: 400;
  - a reviewer who does not evaluate: 403; an evaluator who is a tester only: 403; an evaluator with no campaign role: 403;
  - a draft campaign: 403 with `reviewCampaignStatusErrorMessage("draft")`; a closed campaign: 201.

  Then:
  - the three drafting routes answer 404 for a message of another session of the same campaign, and the LLM is not called;
  - `draftInput` in `lastMessage` answers `{ inputMode: "lastMessage", input, lastUserMessage, earlierTurnCount: 1 }`, and the activity journal holds `reviewCampaignTestCase.draftInput` with the session (`entityType: "agentSession"`);
  - `draftExpectedOutput` and `anonymize` answer the text given to `AISDKMockProvider`;
  - `draftInput` on an answer whose status is `error`: 422;
  - `createOne` in a dataset of the project saves `{ origin: "review_campaign", status: "draft" }` with its comment; with a new name, it creates the dataset; with a dataset of another project, 404 and no record;
  - `createOne` with a new name, for a caller whose role lacks the create permission: 403 and no dataset. No catalog role holds update without create, so spy on `PermissionService.has` for that key only.
- [ ] **Step 3: Run it.** Expected: 404 on every route, since nothing serves them.
- [ ] **Step 4: Implement `EvalReviewerTestCasesController`.** Each handler:
  - has `@SchemaRoute(route, { permission: { key: REVIEW_CAMPAIGN_REVIEWER_SESSION_READ_PERMISSION, on: "review_campaign" }, context: ["organization", "project", "agentSessionInCampaign"], activity: { action: "reviewCampaignTestCase.<create|draftInput|draftExpectedOutput|anonymize>", entityFrom: "agentSession" } })`, with no `entityFrom` on `create`;
  - first calls the controller's private `assertCanSaveTestCases(request)`, which throws `ForbiddenException(AUTH_ERRORS.UNAUTHORIZED_RESOURCE)` without the dataset update permission, then calls `assertReviewCampaignIsNotDraft(request.reviewCampaign)`. `createOne` checks the create permission the same way when `datasetId` is `null`;
  - passes `authorizedSessionId: request.agentSessionInCampaign.sessionId`, or `origin: "review_campaign"` and `agentMessageId: null` for `createOne`, and calls `attachTrackedActivity` with the session on the drafting routes.
- [ ] **Step 5: Document the access.** In `docs/rbac-permission-matrix.md`, in the paragraph on the reviewer routes: saving a test case from a campaign session asks for `review_campaign.reviewer_session.read` on the campaign and `evaluation.conversation.dataset.update` on its project, so for both roles.
- [ ] **Step 6: Run** the new spec, the folder `src/domains/eval/review-campaigns/reviewer`, and `src/domains/eval/routes.spec.ts`. Expected: all pass. Then `npx tsc --noEmit` in `apps/api`: no error.

### Task 3: The button and the dialog in Evaluation

**Files:**
- Create, in `apps/eval/src/features/test-cases/`: `index.ts`, `test-cases.ts`, `test-cases.spec.ts`, `schemas.ts`, `api/mutations.ts`, `hooks/use-test-case-review.ts`, `components/SaveAsTestCase.tsx`, `components/SaveAsTestCaseDialog.tsx`, `components/TestCaseJudgeStep.tsx`, `components/TestCaseReviewStep.tsx`, `components/TestCaseInputField.tsx`
- Modify: `apps/eval/src/features/conversation/components/ReadOnlyConversation.tsx`, `apps/eval/src/features/conversation-datasets/index.ts`, `apps/eval/src/features/campaign-review/components/{SessionTranscript,ReviewerSessionPage}.tsx`, the route `review/sessions/$sessionId.tsx`
- Modify: `apps/eval/src/test/msw/campaign-handlers.ts`, `apps/eval/src/test/factories/eval-world.factory.ts`, `apps/eval/src/locales/*.po`
- Test: `apps/eval/src/routes/_authenticated/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/review/sessions/test-cases.spec.tsx`

**Interfaces:**
- Consumes: `EvalReviewerTestCasesRoutes` and its DTOs.
- Produces:
  - `SaveAsTestCase({ session: CampaignSessionParamsDto, projectPermissions: string[], reply: TestCaseReply })`, with `type TestCaseReply = { agentMessageId: string; answer: string }`. The only export of the feature's `index.ts`.
  - `ReadOnlyConversation` takes `renderReplyActions?: (message: ChatMessage) => ReactNode` and passes it on.
  - `ReviewerSessionPage` and `SessionTranscript` take `projectPermissions: string[]`. The route reads them from `useEvaluationWorkspace().projects` by `projectId`, and gives `[]` when the project is not there, as for a reviewer alone.
  - `conversation-datasets` exports `projectConversationDatasetsQueryOptions` and `conversationDatasetRecordsQueryOptions`.
  - `buildReviewerEvaluatorWorld(): EvalWorld`: `buildParticipantWorld` whose project also holds `EVALUATION_UI_READ_PERMISSION`, the dataset read, create and update permissions, with one dataset named "Regression set". `EvalWorld` gains `savedTestCases: CreateReviewerTestCaseInputDto[]`.

**Behavior the Studio fixes, to keep:**
- The button is an icon with the tooltip and label "Save as test case". It is hidden without the update permission, and when there is no dataset and no create permission. It is disabled until the datasets load (`useQuery`, with its `// useQuery:` comment).
- Step 1: the reply, "Good answer" or "Bad answer", the comment (required for a bad one), the dataset, or "New dataset" and its name (3 characters or more).
- Step 2: the input with "Conversation context", "Exact last message" and "Anonymize", and the expected answer, both editable and required. Back keeps what step 1 settled. A good answer is its own expected answer, with no LLM call.
- A save invalidates the project's datasets and the records of the dataset it went to, then shows "Test case saved to {name}".

**What differs:** no report prefills the comment; the reply with an empty text has no button; a draft refused with a 422 says "This answer has no content to save as a test case." with a Close button alone.

- [ ] **Step 1: Write the mock world and handlers**, from the routes with `mockRoute`. `createOne` pushes its payload to `savedTestCases`, and adds the dataset when it is new.
- [ ] **Step 2: Write the failing specs**, with `renderApp(reviewSessionUrlOf(world, "Pricing questions", 0))`:
  - `saves a good answer in a dataset of the workspace`: `savedTestCases` equals one payload with the dataset's id, `newDatasetName: null`, the drafted input, the reply's text as `expectedOutput` and `comment: null`; the toast shows and the dialog closes;
  - `asks what is wrong with a bad answer, and drafts the answer to aim for`;
  - `switches the input to the last message, and anonymizes it`;
  - `creates a dataset with the record`;
  - `keeps the texts when the save fails`: `createOne` answers 404; the alert shows, and the edited input keeps its value;
  - `says a cut reply has no content to save`: `draftInput` answers 422; no Retry button;
  - `starts with an empty comment on a blind session`: the comment is empty, and the tester's comment is nowhere on the page;
  - `is offered on a closed campaign`: on "Spring review";
  - `is not offered to a reviewer who does not evaluate`: on `buildParticipantWorld`, the transcript shows and no button does;
  - `is not offered without a dataset nor the right to create one`;
  - `stays disabled when the datasets fail to load`, and the transcript shows;
  - `is not under the person's messages, nor under an empty reply`.

  In `test-cases.spec.ts`: the payload for an existing and a new dataset, and a blank comment that becomes `null`.
- [ ] **Step 3: Run them:** `npm run test -w @bayes-platform/eval -- test-cases`. Expected: they fail on the missing button.
- [ ] **Step 4: Implement** the feature, then the wiring.
- [ ] **Step 5: Translate.** `npm run i18n:extract -w @bayes-platform/eval`, then fill the new entries of `fr`, `de`, `es`, `it` and `pl`, with every plural form. Use the words the app's catalogs already have for dataset and record.
- [ ] **Step 6: Run** `npm run check -w @bayes-platform/eval`. Expected: exit code 0.

### Task 4: Story, documents and final checks

**Files:**
- Modify: `apps/eval/src/stories/Reviewer.stories.tsx`, `apps/eval/AGENTS.md`, `CHANGELOG.md`

- [ ] **Step 1: Add the story `SaveAsTestCase`**: `buildReviewerEvaluatorWorld` on the first session of "Pricing questions", with a `play` that opens the dialog, as `Tester.stories.tsx` does for its own. Look at it with the `storybook-screenshot` skill, in English and French, and at phone width.
- [ ] **Step 2: Update `apps/eval/AGENTS.md`**: where the reviewer's session page is described, say that a reviewer who also evaluates the project saves a reply as a test case, that both permissions are checked, and that the Studio's dialog is written here again, so a change to one is made in the other by hand.
- [ ] **Step 3: Add the changelog entry** under `[Unreleased]`, `### Added`, before the `(beta)` entries: "Test cases from review campaigns: reviewers who are also evaluators save an agent's answer into a conversation dataset."
- [ ] **Step 4: Run the completion criteria** from the root: `npm run biome:check`, `npm run typecheck`, `npm run test`, `npm run check -w @bayes-platform/eval`. Expected: exit code 0 for each. Run a failing API suite again alone before calling it a failure.
