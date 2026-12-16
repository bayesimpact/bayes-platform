# Evaluation: status and origin of a dataset record

Status: approved (Alexis, 2026-12-16).

## Intent

A person who maintains a conversation dataset wants to see at a glance which part of it is
validated and which part is not yet. Records also come from several places, including real
conversations, and nothing says so once they are saved.

Each record gets two separate fields: a **status**, which says where its review stands, and an
**origin**, which says where it comes from.

## Goals

- Each record of a conversation dataset has a status: Draft, Validated or Needs changes.
- The dataset's page shows how many records have each status, and filters them by status.
- A person changes the status of one record, or of several at once.
- The list of datasets shows how many records of each dataset are validated.
- Each new record keeps its origin, which the API sets and nobody edits.

## Non-goals

- The status changes nothing in a run: an evaluation asks the same records as today (decided by
  Alexis, 2026-12-16). A filter on validated records can come later on the same field.
- Extraction datasets: their records come from CSV files.
- No link from a record back to its conversation, and no stored message id.
- No name or date of the person who validated, and no reason on Needs changes.
- No new "save as test case" button in the Desk.

## Anti-goals

- A record shown as validated whose text nobody reviewed.
- An origin lost because the record was validated.

## Approaches

1. **Two fields, status and origin (chosen).** Each answers one question, and validating a record
   keeps its origin. It costs two columns instead of one.
2. **One status field with a "from real conversation" value.** The smallest change, but validating
   such a record erases where it came from.
3. **Free tags.** Flexible, but the share of validated records cannot be counted reliably when each
   person names tags their own way.

## Status

| Value | Label | Meaning |
|---|---|---|
| `draft` | Draft | Not reviewed yet. The default of every new record. |
| `validated` | Validated | A person confirmed the input and the expected output. |
| `needs_changes` | Needs changes | Reviewed, and something has to be corrected. |

- Any status can change to any other.
- Changing the input or the expected output puts the record back to Draft, whatever its status.
  Moving it to another subset keeps its status.
  The dialog that edits a record with another status says so before it is saved.
- The existing permission to update a dataset covers the status. There is no new permission.

A change of status names the texts the person read (`contentHash`). When one of them changed
meanwhile, the API answers 409 and no status changes, so nobody validates a text they did not see.
The page sends more than 1,000 records in several requests, and says so when only some went through.

## Origin

| Value | Label | Set when |
|---|---|---|
| `desk` | Desk | Saved from an answer of a `live` conversation |
| `playground` | Playground | Saved from an answer of a `playground` conversation |
| `review_campaign` | Review campaign | Saved from an answer of a `review_campaign_tester` conversation |
| `manual` | Added by hand | Added in Evaluation, one by one or in bulk |
| `mcp` | MCP | Added by `add_dataset_records` |
| none | – | Records that exist before this change |

An answer from the Desk reaches a dataset through the Feedback page, as today. The API reads the
origin from the type of the conversation. The save request therefore also sends `agentMessageId`,
and the API applies the access check the drafting routes already use. The field is optional, so a
page opened before the deployment still saves, with no origin. So does a save whose answer is gone,
because its conversation was deleted after the draft, or that the person may not read.

## Existing records and copies

- Existing records become Draft with no origin. The database does not say where they came from.
- Duplicating a dataset copies the status and the origin of each record.

## Screens in Evaluation

```
Records                                        [+ Add a record] [Bulk add]
60 records
███████████████░░░░░   42 validated · 5 need changes · 13 drafts

[Subset: All records v]  [Status: All v]    2 selected [Set status v] [Move to subset v]

[ ]  #  Input            Expected output      Status          Origin        ...
[ ]  1  How do I ...     You can ...          Validated       Desk          ...
[ ]  2  What is ...      It is ...            Draft           Added by hand ...
```

- The bar and its counts cover the subset that shows, or the whole dataset.
- The status filter combines with the subset filter and lives in the URL (`recordStatus`:
  `status` already filters the runs of the page's other tab).
- A record's menu sets its status. The selection bar sets it for the records picked.
- Boxes to select records show for anyone who can edit. Today they need a subset to exist.
- The list of datasets shows "42 / 60 validated".
- A person who can only read sees the statuses and cannot change them.
- Texts exist in the six languages of the app. A status is never told by its colour alone.

## API and MCP

- Two columns on `evaluation_conversation_dataset_record`: `status` (not null, default `draft`) and
  `origin` (nullable), in one generated migration.
- One route sets the status of several records of a dataset, for all of them or none, as the route
  that moves records does.
- A record's output gains `status` and `origin`. A dataset's output gains its number of validated
  records.
- MCP returns the status and the origin of the records it lists. It has no tool to change a status:
  a validation is a person's act.

## Tests

- API: defaults, the return to Draft on a text change and not on a move, all or none on several
  records, permissions, records of another dataset or project, the origin of each conversation
  type, the save without `agentMessageId`, and the copy of a dataset.
- Evaluation: counts, the two filters together, one record and several, and the read-only view.
- Playground and the Studio of `apps/web`: the save sends `agentMessageId`.

## Left to the builder

Names of the route and components, colours and icons of the statuses, and how the counts are
queried. `apps/eval/AGENTS.md` and `docs/mcp-endpoint.md` are updated with the change.
