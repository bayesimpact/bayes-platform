# Save a reply as a test case from a review campaign

Status: approved on 2026-12-16.

## Intent

A reviewer reads a tester's session in Evaluation and finds a reply worth keeping, good or bad.
They save it as a record of a conversation dataset from that page, with the flow the Studio offers
on a feedback.

## Goals

- Each reply of the agent in the reviewer's session page has a "Save as test case" button.
- The flow is the Studio's: judge the reply, pick or create a dataset, check the input and the
  expected answer an LLM drafted, anonymize if needed, save.
- Only a person who is a reviewer of the campaign and a `project_evaluator` of its project sees the
  button and can call the routes.

## Non-goals

- No new role, permission or grant, and no migration.
- No change to the Studio, its routes or who may read a conversation through them.
- No choice of a subset, as in the Studio today.
- Nothing for testers, nor for an evaluator who does not review the campaign.

## Approaches

- **A, picked.** Routes of their own under the session of the campaign, and the dialog written in
  `apps/eval` from the one of `apps/studio`. Access stays within the campaign and the change stays
  small. The dialog lives in two apps, so a change to one is made in the other by hand.
- **B.** Let a campaign's reviewer pass the read check of the existing test case routes, and move
  the dialog to a shared package. One dialog to maintain, but the Studio's routes open to campaign
  conversations, and it needs a new shared package and an amendment of ADR 0031.

## API

Four routes in `packages/eval-contracts`, under
`eval/.../review-campaigns/:reviewCampaignId/agent-sessions/:sessionId/test-cases`:

| Route | Does |
|---|---|
| `POST /draft-input` | Drafts the input, from the conversation or the last message |
| `POST /draft-expected-output` | Drafts the expected answer from what is wrong with the reply |
| `POST /anonymize` | Takes the personal data out of a text |
| `POST /` | Saves the record, in an existing dataset or a new one |

The list of datasets is the existing `EvalConversationDatasetsRoutes.getAll`.

**Access.** Each route checks `review_campaign.reviewer_session.read` on the session's campaign and
`evaluation.conversation.dataset.update` on the project. A new dataset also asks for
`evaluation.conversation.dataset.create`. A missing permission answers 403. Both checks are on
permissions, never on the name of a role (ADR 0019).

**Reading the conversation.** `EvaluationConversationTestCasesService` is reused. Its callers can
name the session the route already authorized: the message must then belong to that session, and a
message of any other session answers 404. Without a session, the rule of today applies unchanged.
The save reads no message, since the session gives the origin: it sends no message id.

**Campaign status.** Active or closed, as for reading a session. A draft campaign answers 403.

**Record.** Origin `review_campaign`, status `draft`. A run uses draft records too, as today.

**Activity.** Each route is recorded in the activity journal, as the Studio's are: the drafting
routes with the session they read.

## Evaluation app

- A new feature `features/test-cases`: the button, the dialog, its two steps, its mutations.
- `ReadOnlyConversation` takes `renderReplyActions` and passes it to `ChatMessageView`, which
  already accepts it. The shared `chat` package does not change.
- The button shows when the project's permissions hold the dataset update permission, and when
  there is a dataset to pick or the right to create one. It is disabled until the datasets load. If
  they fail to load, the transcript still shows.
- An empty reply has no button.
- The dialog starts on "Good answer" with an empty comment. Nothing of the tester's rating or
  comment is prefilled or shown, so the review stays blind.
- The button shows before and after the review, and on a closed campaign.
- After a save, a toast names the dataset, and the dataset queries are read again.
- Texts in the six languages of the app. They say workspace, never project.

## Errors

The same as the Studio: a failed draft offers Retry and Back, and a failed save keeps the texts and
says so. A reply that failed or was cut answers 422: the dialog then says it has no content to save
and offers no Retry.

## Tests

- API: both permissions held; each one missing; a message of another session of the campaign; a
  message of another campaign; a draft and a closed campaign; a new dataset with and without the
  create permission; the origin and the status of the record. `routes.spec.ts` covers the routes.
- API: the Studio's test case specs still pass, unchanged.
- App: the button shows for a reviewer who evaluates, and not for a reviewer alone; the good and
  the bad path; a failed draft; a blind session shows nothing of the tester's feedback.
- A story of the reviewer's session with the dialog.

## Left to the builder

The names of the files and of the types, the split of the components, and how the second permission
check is shared between the four handlers.
