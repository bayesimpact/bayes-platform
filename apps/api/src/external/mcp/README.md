# MCP Server Integration

Generic integration for external MCP (Model Context Protocol) servers. Supports preset servers (e.g., Bayes Social) and future custom user-provided servers.

## Architecture

- **`mcp_server`** table: catalog of available servers (presets and custom), with encrypted connection config
- **`agent_mcp_server`** table: junction enabling specific servers per agent
- At runtime, the streaming service queries all enabled servers for the agent, connects to each, and merges their tools

## Checking a server from the studio

`POST …/mcp-servers/:mcpServerId/inspect` connects to the server once and answers with its status (`connected`, `authorizationRequired`, `failed`), its tools (name and description) and, when the connection failed, an error code with what the client reported (`describeMcpConnectionError`, `external/mcp/mcp-connection-error.ts`). Nothing is stored: the studio asks again each time the MCP servers page opens, after a server is created or edited, and on demand. `McpClientService.inspect` gives up after 10 seconds.

The URL of a server a project configured goes through the outbound URL guard first (`oauth/outbound-url-guard.ts`), whatever its authentication method, as it does in the OAuth discovery: a URL that is not public https answers `urlNotAllowed` and no request is sent. An agent turn applies the same check and leaves such a server out. A redirect from one of these servers fails the request, since its target was never checked. The check of the URL resolves the host once, and the connection resolves it again: so the client of a server on a public address uses the transport of `@modelcontextprotocol/client` with a fetch whose connections refuse a private address (`createPublicAddressLookup`, `common/network/public-address.ts`). A DNS answer that changes between the check and the call cannot lead the request into the platform's network, and answers `urlNotAllowed`. The built-in servers skip both rules: the platform configures them and runs them inside its own network. An internal MCP service deployed beside the platform is reached through `MCP_ALLOWED_INTERNAL_HOSTS`, a comma-separated list of host names that the deployment sets. In local development, `MCP_OAUTH_ALLOW_INSECURE_LOCAL=true` lets a server at `http://localhost` through.

## Editing a server

`PATCH …/mcp-servers/:mcpServerId` edits a custom server in place, so the agents it is enabled on keep it. The API key and the header values are write-only: the listing only returns `headerNames`, an empty `apiKey` keeps the stored key, and a header sent with a `null` value keeps its stored value. A header name left out of `headers` is removed. Changing the URL or leaving the OAuth method drops the OAuth client and tokens, which were discovered from that URL. Built-in servers answer 403.

## Request headers

Every call to an MCP server (tool calls and `resources/read`) carries the conversation context as HTTP headers, built by `buildMcpRequestHeaders` (`external/mcp/mcp-request-headers.ts`). They are plumbing, never prompt text, so a server can rely on them.

| Header | Value |
|--------|-------|
| `X-Bayes-Agent-Id` | The agent the call runs for |
| `X-Bayes-Session-Id` | The conversation or public session |
| `X-Bayes-External-Visitor-Id` | Visitor identifier of a public/embed session, when the embedding page set one |
| `Accept-Language` | The agent's configured language (`fr`, `en`), so a server can localize what it returns, e.g. an MCP App card |

Static headers from a server's configuration are sent too, but the context headers always win over them.

## Calls that commit a person to an action

The outbound client removes tools declaring `readOnlyHint: false`, `destructiveHint: true`
or `_meta["bayes.org/requiresConfirmation"]: true` before building any model tools.
This applies even to idempotent writes and to every duplicate of a blocked name.
Inspection still shows the server's full inventory. It grants no execution rights.

**Before connecting a server that can write**, give the model read-only credentials and
pin its automatic calls by server ID in `MCP_AUTOMATIC_TOOLS`. For example,
`{"*":[],"example-server-id":["find_slots"]}` denies all other servers and names, including
newly discovered tools. A declared write stays blocked even on that list. Check the URL,
credentials and semantics again whenever a server changes. A name or an annotation cannot
prove a remote tool is safe. For compatibility, servers without an entry or a wildcard
retain unannotated tools. Inventory these before enabling the empty wildcard. Invalid
configuration disables automatic MCP connections. This policy covers outbound MCP, not
tools exposed by the platform to external clients or unrelated application writes.

### Integrating a provider

Import `McpModule` and inject `ConfirmedActionService` in a trusted server handler.
Set a separate high-entropy `ACTION_CONFIRMATION_KEY` (at least 32 characters) across
replicas and configure the shared Redis store. Keep the key stable across deployments.
Do not rotate it with unresolved operations. No model tool, public chat route or MCP
card should ever get the tickets or have access to the handler.

1. Authenticate the person and check their rights. Derive tenant, actor, session, provider
   account and operation on the server. An external visitor ID or an agent's assertion is
   insufficient. Collect private fields in a separate form. Authorize the immutable draft
   on every read. Use a typed adapter with a fixed destination and separate credentials.
2. Call `prepare(scope, adapter)`. Render the returned summary as plain text in a trusted
   view, including the destination, exact changes, data shared and any costs. A null result
   gives no authority. The service allows ten preparations per actor and tenant per minute.
3. On an explicit user click, a CSRF-protected POST calls `confirm(scope, adapter, ticket)`.
   Use `dismiss` when the user declines. Tickets last five minutes. The second review must
   check availability and bind all data through the revision. Submit only that immutable
   revision with the supplied idempotency key. A change requires a fresh confirmation.
4. Only a verified provider receipt means success. Treat an unrecognized response or a lost
   connection as uncertain. Use `reconcile` with the original authorized proposal and a
   read-only lookup. A pending result or a delayed record is unknown, never a final rejection.
   A refused ticket says nothing about a previous submission. Never retry by changing the key.
5. The business key identifies one intended effect across sessions. A cancellation or a
   modification is a new operation with its own review. The Redis record lasts 24 hours.
   Require provider-side deduplication and a durable status lookup across expiry, store
   loss and restarts. If unavailable, keep the user on the provider's booking page.
   Store required audit evidence in the host application's restricted audit trail.
   Logs here contain an opaque operation identifier and status only.

Run the concurrency, expiry and reconciliation tests with `ACTION_TEST_REDIS_SOCKET`
pointing to the Unix socket of a disposable Redis instance. They use simulated providers.

## Built-in servers

Some MCP servers are provided by the platform itself. They carry one of the slugs allowlisted in `BUILT_IN_PRESET_SLUGS` (`domains/mcp-servers/built-in/built-in-mcp-servers.ts`), belong to no project (`project_id` is null), are listed in every project and cannot be deleted — admins only toggle them per agent. Other preset rows (seeded by `npm run seed:mcp-preset`) are not built-in: they stay out of the listings and remain deletable.

| Slug | Server | Requires |
|------|--------|----------|
| `pdf-export` | "PDF export" (`apps/pdf-converter`) | `PDF_CONVERTER_URL` |

- **Boot sync**: `BuiltInMcpServersService.syncFromEnvironment()` runs once in `main.ts`, before the API listens. It upserts the row on its preset slug, so it creates the row, refreshes its URL when the service moves, and restores it if it was deleted by hand. Without `PDF_CONVERTER_URL` the server is skipped, and an existing row is soft-deleted: it disappears from every project's listing and from the enabled servers of the agents that had it. The per-agent links are kept, so setting the variable again brings the same row back with those agents still linked.
- **Deletion**: `DELETE …/mcp-servers/:mcpServerId` on a built-in server answers 403, both in the policy and in `McpServersService.deleteMcpServer`.
- **Storage**: temporary PDF exports are swept by the workers; see `apps/api/src/domains/documents/pdf-exports/README.md`.

## Configuration

| Env var | Description |
|---------|-------------|
| `MCP_ENCRYPTION_KEY` | 64-character hex string (32 bytes) for AES-256-GCM encryption of server configs |
| `PDF_CONVERTER_URL` | Enables the built-in "PDF export" server, at `<PDF_CONVERTER_URL>/mcp` |

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## Setup

### 1. Create an MCP server preset

```bash
cd apps/api && npm run seed:mcp-preset
```

### 2. Enable the server for an agent

```sql
INSERT INTO agent_mcp_server (id, agent_id, mcp_server_id, enabled, created_at, updated_at)
VALUES (gen_random_uuid(), '<agent_id>', '<mcp_server_id>', true, now(), now());
```
