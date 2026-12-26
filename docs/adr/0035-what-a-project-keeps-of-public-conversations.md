# ADR 0035: What a project keeps of its public conversations

* **Status**: Proposed
* **Date**: 2026-12-26
* **Deciders**: Jérémie
* **Scope**: `apps/api` (public chat, retention sweep, LLM telemetry, conversation review, a migration), the project settings of `apps/web`, the project DTO. The public API contract does not change.

---

## 1. Context

A project keeps the text of its conversations for `conversation_retention_days`: 30 days by
default, 1 day at least. Some public-facing agents need another promise: the text exists for the
time of the exchange, and only counters stay. Today nobody can make that promise. Even with one
day of retention, the traces hold the questions and the answers for as long as the trace backend
keeps them.

Keeping conversations for a limited time stays the default, and it is enough for most public
services: people can resume a conversation, and the team can fix wrong answers and measure use.
Counters only is an option for a project that has to promise more.

The need for that option, as stated: the choice belongs to each project, text in transit is fine, and the counters
to keep are the number of conversations and messages, the theme, the duration and the cost.

### Where the text of a conversation is written today

| Place | Text it holds | Kept for | Who can read it |
|---|---|---|---|
| `agent_message.content` | Questions and answers | N days, then emptied by the nightly purge | Holders of `agent.conversation.review`, for public conversations |
| `agent_message.tool_calls` | Tool arguments and results, the title, follow-up questions, source excerpts | Same | Same |
| Session title, form state | Text derived from the conversation | Same | Same |
| `public_agent_session.variables` | Values given by the host page | **Never cleared before this change** | The API |
| Attachments, spoken replies | Files in object storage. The public stream takes no attachment | N days | The API |
| Feedback comments | Free text | N days. The vote stays | Project owners and admins |
| Agent memory | Facts drawn from conversations | 180 days, signed-in users only | The agent, for that person |
| Test cases, evaluation datasets | Copies made by the team | Until deleted. Public conversations cannot feed them today | Evaluators |
| Review campaigns | Conversations of invited testers | Outside the purge on purpose | Reviewers |
| Traces (`ai` spans) | Prompt, history, tool calls, answer, post-turn classification | Set in the trace backend, not in the platform | Holders of trace access |
| Application logs | Some errors quote text: refused classification output, MCP tool errors, provider and parsing errors | Set by the log backend | Operators |
| Redis queues | None. A public turn runs in the request, and its classification too | | |
| `llm_usage`, `activity`, analytics views | None: ids, tokens, dates, categories | A retention of their own | Dashboards |
| Widget storage in the browser | The session id and its token, not the text | Until cleared | The person |
| Database backups and replicas | Everything PostgreSQL holds | Set by each deployment | Operators |
| Model host | The whole prompt | Set by the host (see below) | The host |
| External MCP servers | Tool arguments, visitor id | Set by each server | Their owners |

Evidence in the code: `conversation-agent-session-purge.service.ts` (what the purge empties),
`harness-tracer.ts` (what a span records), `log-redaction.ts` (request URLs),
`turn-classification.ts`, `tools.service.ts`, `docs/analytics-schema.md`.

On the model host, two facts from public documentation. OpenAI calls already set `store: false`.
Vertex AI caches prompts for up to 24 hours by default. The cache can be turned off for a whole
Google Cloud project, and nothing in this repository does it
([Vertex AI and zero data retention](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/data-governance)).

## 2. Two ways to keep counters only

**A. The text is never written.** The client sends the whole history with each message.

**B. The text is written for the exchange, then erased.** The platform keeps it in PostgreSQL while
the conversation lives, and empties it after a short time without a message.

| | A. Never written | B. Erased after inactivity |
|---|---|---|
| Public API | New request field, new version, every client changes | No change. An erased session answers `410 SESSION_EXPIRED`, as it does after the nightly purge |
| Connected apps | Not possible: the platform holds the history for them | Works |
| Forms, handoffs, tool results | Must travel through the browser, signed | Work as they are |
| Trust in the history | A client can write false answers of the agent | The platform wrote it |
| Backups | Hold nothing | Can hold a copy until they expire |
| Size of the change | Large | Small |
| Honest sentence | "Your conversations are not kept" | "The text of your conversation is erased 30 minutes after your last message" |

## 3. Decision

**B, after 30 minutes without a message, for public conversations only.**

### The setting

`project.conversation_storage` is `keep` by default, or `counters_only`. It sits in the Retention
policy tab. No current project changes.

### The scope

Only the conversations of `public_agent_session` follow it: the embedded chat, the public API and
connected apps. The conversations of the team in the Studio, the Desk, Evaluation and review
campaigns keep the N days rule. The team needs its own tests to improve the agent, and its members
are signed in and know the tool. A project whose public uses the Desk is not covered.

### Each conversation carries its rule

`public_agent_session.counters_only` is set when the session opens, and again at each message when
the project has the rule. It is never taken back. A person who was told that the text goes away is
not affected when the project later returns to `keep`.

### The erasure

A job runs every 5 minutes on the retention queue. It empties the sessions idle for 30 minutes with
the code of the nightly purge, under a lock on the session. The text is gone 35 minutes after the
last message, when the workers run. A failed erasure is logged, counted
(`retention.counters_only.failed`) and tried again on the next run. A message opens its turn with
one `UPDATE` that refuses a session already erased, so no text is written after the last erasure.

What stays: the rows of the session and its messages with their dates, the categories, the votes
and the token ledger. The kind of request a person makes has no counter of its own. The
conversation categories can carry it.

### Traces and logs

The decision is taken when the span is written, from the flag of the session. The collector is
shared by all projects, so a filter there would blind them all. `contentFreeTracer` keeps a list of
allowed attributes: names, ids, timings, tokens, status. An attribute that someone adds later is
dropped until it is on the list. Error messages are replaced by their kind, in spans and in logs.
The flag follows the turn into sub-agents, form consolidation and post-turn classification.

### Review

A counters-only conversation reads as erased from its first message. The review shows its dates and
the number of messages, with no text, title or visitor id.

### What stops working

The screen says it next to the choice, before saving:

- nobody on the team can read these conversations;
- a person who comes back after 30 minutes starts a new conversation;
- a wrong answer is harder to explain, because its trace has no text;
- backups, the model host and connected tools follow their own rules.

### Switching a project that already has conversations

Saving the setting erases nothing by itself. Conversations already kept stay until their N days. One
exception, said on the screen: when the person writes again in an old conversation, the whole
conversation takes the new rule. A box, unticked at first, also erases the public conversations
kept so far. It asks for a second confirmation. The API refuses this request for a project that
keeps text.

The switch does not reach existing traces and backups. They need an operator, or their own expiry.

## 4. The sentence a public page can show

**A project that keeps its conversations** can say this today, with its own durations:

> Your messages are kept for 30 days at most, then erased automatically. We use them to let you
> resume a conversation, to fix wrong answers and to measure use. A copy can remain in our backups
> for a few more days. Please do not share personal information.

> Vos messages sont conservés 30 jours au plus, puis effacés automatiquement. Ils servent à reprendre
> la conversation, à corriger les erreurs et à mesurer l'usage. Une copie peut rester quelques jours
> de plus dans nos sauvegardes. Évitez de donner des informations personnelles.

The duration to show is the longest of the project setting and the trace backend, since the traces
hold the text too.

**A counters-only project** can say this once the setting is online, and after the checks below:

> The text of your conversation is erased about 30 minutes after your last message. We only keep
> counters: number of messages, theme, duration and cost. A copy can remain in our database backups
> until they expire.

> Le texte de votre conversation est effacé environ 30 minutes après votre dernier message. Nous
> gardons seulement des compteurs : nombre de messages, thème, durée et coût. Une copie peut rester
> dans les sauvegardes de la base jusqu'à leur expiration.

It does **not** allow "Your conversations are not kept", nor any claim that the data is anonymous.

Before a page shows it, someone checks on the deployment:

- the setting is on for every project that holds an agent of the page;
- an alert fires on `retention.counters_only.failed` and on workers that stopped;
- the older traces and conversations of these projects are erased or expired;
- the prompt cache of the model host is off, or the page names it;
- the page sends messages with `POST`. The deprecated `GET` puts the message in the URL, which
  proxies outside the platform can log.

## 5. Not planned: a promise that nothing is kept

The backups are what separates B from "not kept". No project needs that promise today. If one does,
two ways close the gap:

- **Encrypt the live text** with a key per conversation, held only in Redis with a 30 minute expiry.
  When the key expires the text is unreadable everywhere, backups included.
- **Hold the live text outside the backed-up database**, in Redis with an expiry. A Redis that
  restarts or fills up then loses conversations in progress.

The first one keeps the code of the turn as it is, behind the reads and writes of messages, tool
calls, forms, titles and variables.

## 6. Voluntary share, described only

For a counters-only project, after a rating, the chat can offer: "Share this conversation to improve
the service". The box is unticked at first. The person sees the exact text that would leave, with
names and contact details masked, and can remove lines. Nothing is sent before they press "Share".

The shared text is a new record with its own retention, its own permission and the date of the
consent. It does not point back to the session. Automatic masking misses things, so the screen asks
the person to read the text again. This needs a new public route, so a maintainer's approval of the
contract.

## 7. Traces in a dedicated table (#1316)

[#1316](https://github.com/bayesimpact/bayes-platform/issues/1316) stores readable traces in the
platform database, for the Studio and evaluations only. That scope fits this decision: the public
chat records none. Two rules follow. The writer refuses a session with `counters_only`, whatever the
caller asks. If the scope ever reaches public conversations, the purge empties this table with the
messages.

## 8. Limits

- A conversation that stays active keeps its text while it is active, N days at most.
- Counters can still say something about a person when very few people use an agent. A dashboard
  should not cross theme, hour and place on small numbers.
- The Purge log of the screen counts the nightly purge only.
- Tool servers receive what the agent sends them. The setting does not change that.
- Not verified here: the retention of traces, logs and backups on a given deployment, versioning of
  its storage buckets, and what the model host keeps to detect abuse.

## 9. Rejected

- **A shorter retention for everyone** (hours in place of days): it does not touch the traces, and
  it takes from the team the conversations it needs.
- **A filter in the collector**: global, and the text would already have left the API.
- **All conversations of the project**: it stops the review of the team's own tests, and the public
  promise does not need it.
