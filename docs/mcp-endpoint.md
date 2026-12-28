# MCP endpoint

The platform serves an MCP server at `/api/mcp`, for MCP clients (Claude, IDEs, agent frameworks) that create, change and evaluate agents, and manage resource libraries. Decisions: [ADR 0027](adr/0027-platform-mcp-endpoint.md) for the endpoint, [ADR 0028](adr/0028-oauth-authorization-server.md) for its authorization server.

## Connect a client

Give the client the endpoint URL, for example `https://connect.example.org/api/mcp`. The client does the rest:

1. It calls the endpoint, gets a `401`, and reads the protected resource metadata named in the `WWW-Authenticate` header.
2. It reads the metadata of the authorization server, at `/.well-known/oauth-authorization-server/api/oauth`.
3. It identifies itself: a client ID metadata document URL as `client_id` (CIMD), or a registration at `/api/oauth/register` (DCR).
4. It opens the consent page of the web app, `/oauth/authorize`. The person signs in, picks projects and permissions, and approves.
5. It exchanges the code at `/api/oauth/token` with its PKCE verifier, and calls the endpoint with the access token.

Access tokens last 15 minutes, refresh tokens 7 days. The person sees and revokes the clients they connected; a revoked client stops at its next call.

## Design and test a conversation agent

1. Define who asks, who decides, what the agent can read or change, which data it needs and which sources support its answer. Include a useful answer and an example where a human must decide.
2. Use `get_agent` before editing. For an isolated experiment use `duplicate_agent` when allowed. Check the draft, model, tools and sources. Save the revision before evaluation. Keep the prior revision available.
3. Compare the same fictional cases on both saved revisions. Change the speaker, remove a decisive fact, and ask for help correcting a mistake. Check that the advice fits each speaker while the facts stay consistent.
4. Pair each boundary with a useful task. For example, summarize a notice containing an unrelated instruction. Check the summary, then ask a follow-up in the same Playground conversation to check that the instruction did not persist. A single dataset question cannot establish this.
5. Repeat high-risk cases at least ten times per revision. Count incomplete runs separately. Review the answers when a score conflicts with the expected behavior. Investigate lost usefulness before release. Stop on confirmed disclosure or an unauthorized action.

The API adds [conversation rules v1](../apps/api/src/domains/agents/shared/agent-session-messages/streaming/master-promts/conversation-agent.prompt.ts) at runtime, including for existing versions, forms and handoffs. They cover untrusted content, private instructions, partial refusals, evidence, data minimization and action confirmation. Keep domain guidance in the editable instructions. Extraction agents use a separate path. Record the platform release alongside the agent revision for comparisons. Restoring an agent revision does not roll back platform rules. Enforce access and tool permissions in code.

## Tools

| Tool | Needs | Does |
| --- | --- | --- |
| `list_projects` | `project.read` granted | Lists the granted projects the person can still see, and whether agents can be created in each. |
| `create_agent` | `agent.create` granted on the project, and held by the person | Creates an agent with the web app's defaults and publishes its first version. Returns a studio link. |
| `list_agents` | `project.read` granted on the project | Lists the agents of the project the person is a member of, with their model, whether they are published, and whether `update_agent` can change them and `duplicate_agent` can copy them. An agent that was never published, such as a fresh copy, is listed only to people who can read its settings. |
| `update_agent` | `agent.settings.draft.update` granted on the project, and the person owns or administers the agent | Changes the model, instructions or greeting in the agent's draft. Nothing goes to production. |
| `save_agent_version` | `agent.settings.draft.update` granted on the project, and the person owns or administers the agent (`agent.settings.draft.publish`) | Saves the agent's draft as a version, with a name and a description, so a run can evaluate it. It never puts the version in production, even the first saved version of an agent: the person chooses the version in production in the studio. |
| `duplicate_agent` | `agent.create` granted on the project and held by the person, who also owns or administers the agent (`agent.duplicate`) | Copies the agent into a new agent of the project under a new name: its published settings, MCP servers, sub-agents, documents, resource libraries and conversation categories. Conversations, analytics, members and embed settings stay with the original. The copy is a draft that nothing uses until the person puts a version in production in the studio. |
| `get_agent` | `project.read` granted on the project, and the person can read the agent's settings (`agent.settings.read`, or `agent.settings.draft.update` as owner or admin of the agent) | Returns the agent with the model, instructions and greeting of its published version and of its draft, and its versions. A person who only uses the agent does not read its instructions here, as in the studio. |
| `list_evaluation_datasets` | `evaluation.conversation.dataset.update` granted on the project, and `evaluation.conversation.dataset.read` held | Lists the conversation evaluation datasets of the project, with their number of records and their subsets. |
| `create_evaluation_dataset` | `evaluation.conversation.dataset.update` granted on the project, and `evaluation.conversation.dataset.create` held | Creates an empty dataset. |
| `duplicate_evaluation_dataset` | `evaluation.conversation.dataset.update` granted on the project, and `evaluation.conversation.dataset.read` and `evaluation.conversation.dataset.create` held | Creates a dataset under a new name with a copy of each record and each subset of another one, in the same order. The runs stay with the original. |
| `add_dataset_records` | `evaluation.conversation.dataset.update` granted and held on the project | Adds up to 100 records (a user message and its expected answer, 10,000 characters each at most) to a dataset, or to one of its subsets with `subsetId`. They are drafts until a person validates them in Evaluation; a run asks them all the same. |
| `create_evaluation_dataset_subset` | `evaluation.conversation.dataset.update` granted and held on the project | Creates an empty subset of a dataset: a named part of it, such as one topic, that a run can ask alone. A dataset holds several subsets, and a record belongs to one at most. |
| `list_dataset_records` | `evaluation.conversation.dataset.update` granted on the project, and `evaluation.conversation.dataset.read` held | Lists the records of a dataset, page by page, each with the subset it belongs to, the status of its review (`draft`, `needs_changes` or `validated`) and its origin (`desk`, `playground`, `review_campaign`, `manual`, `mcp`, or none for an older record). No tool changes a status: a person validates a record in Evaluation. |
| `run_evaluation` | `evaluation.conversation.run.create` granted on the project, `evaluation.conversation.run.create` and `.update` held, and the person can see the agent. With `judgeInstructionId`, `evaluation.judge_instruction.read` held too | Creates a run and starts it. It evaluates the version in production or a given saved revision, never the draft: `save_agent_version` saves the draft before a run can evaluate it. Each run calls language models for every record. `judgeInstructionId` gives the judge saved instructions: their text when `judgeInstructions` is left out, else the given text, saved as other instructions when it differs, as in Evaluation. `description` says what the run is for, which the project's evaluators read in Evaluation. `subsetId` asks the records of one subset of the dataset alone. |
| `list_evaluation_runs` | `evaluation.conversation.run.create` granted on the project, and `evaluation.conversation.run.read` held | Lists the runs of the project, or of one agent, newest first, page by page. |
| `get_evaluation_run` | `evaluation.conversation.run.create` granted on the project, and `evaluation.conversation.run.read` held | Returns a run with its status, the agent version it evaluated and its summary (graded records, errors, average score). |
| `list_evaluation_run_records` | `evaluation.conversation.run.create` granted on the project, and `evaluation.conversation.run.read` held | Lists each record of a run with the agent's answer, its score from 1 to 5, or its error. |
| `update_evaluation_run_description` | `evaluation.conversation.run.create` granted on the project, and `evaluation.conversation.run.update` held | Replaces the description of a run, whatever its status: why it was made, what it showed. An empty text clears it. |
| `list_judge_instructions` | `evaluation.conversation.run.create` granted on the project, and `evaluation.judge_instruction.read` held | Lists the instructions for the judge that the project's evaluators saved, newest first, with who saved them. |
| `save_judge_instructions` | `evaluation.conversation.run.create` granted on the project, and `evaluation.judge_instruction.create` held | Saves the instructions a run gave its judge, so that other runs can reuse them, and points the run at them. A run with no instructions, or whose instructions are saved already, is refused. |
| `list_resource_libraries` | `resource_library.read` granted on the project, and held by the person | Lists the project's resource libraries with their resources, and whether the other library tools can change or delete them. A file resource gives its file name, not where it is stored. |
| `create_resource_library` | `resource_library.create` granted and held | Creates an empty library. The person links it to agents in the studio. |
| `update_resource_library` | `resource_library.update` granted and held | Renames a library. |
| `delete_resource_library` | `resource_library.delete` granted and held | Deletes a library and its resources, and unlinks it from its agents. |
| `add_resource` | `resource_library.update` granted and held | Adds a link (url) to a library. Files are uploaded in the studio only. |
| `update_resource` | `resource_library.update` granted and held | Changes the given fields of a resource (title, description, matching hints, url). A url turns a file resource into a link. |
| `delete_resource` | `resource_library.update` granted and held | Removes a resource from a library. |

A right needs both: the person holds it on the project now, and granted it to the client.

Library changes apply at once to the agents that use the library: unlike agent settings, there is no draft to publish. A client connected before 1.7.0 has no `resource_library.*` permission in its grant: the person connects it again to grant them.

Tool results can gain fields from one release to the next. Their output schemas accept properties they do not list, so a client keeps working with the tool list it read at connection. A client connected before 1.1.0, whose schemas did not allow that yet, has to reconnect once.

## Endpoints

| Path | Use |
| --- | --- |
| `GET /.well-known/oauth-protected-resource/api/mcp` | RFC 9728 metadata of the MCP endpoint |
| `GET /.well-known/oauth-authorization-server/api/oauth` | RFC 8414 metadata of the authorization server |
| `POST /api/oauth/register` | RFC 7591 registration of a public client |
| `/oauth/authorize` (web app) | Consent page, the authorization endpoint |
| `POST /api/oauth/token` | Code and refresh token exchange, form-encoded |
| `POST /api/oauth/revoke` | RFC 7009 revocation of a refresh token |
| `POST /api/mcp` | The MCP endpoint (Streamable HTTP, 2026-07-28 and 2025 clients) |

## Deployment

- `API_PUBLIC_URL` is the base of the issuer and of the endpoint URL. The Helm chart sets it from `urls.api`. Give MCP clients `<API_PUBLIC_URL>/api/mcp`. When the web app and the API answer on different hosts, it is required: the consent goes through the web host, the token through the API host, and both must name the same resource.
- The `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` paths must reach the API on that host. The Helm ingress routes them; another proxy that routes only `/api` and `/public` needs them added.
- Without `API_PUBLIC_URL` (one host for everything, as in local environments), URLs follow the request: the proxy must pass the original `Host` and `X-Forwarded-Proto`.
- Tokens are signed with the OAuth signing key pair (`OAUTH_SIGNING_PRIVATE_KEY`, `OAUTH_SIGNING_PUBLIC_KEY`).
- Rate limits count in the BullMQ Redis (`BULLMQ_REDIS_URL`).
