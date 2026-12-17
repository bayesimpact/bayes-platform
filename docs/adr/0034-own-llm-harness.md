# ADR 0034: Our own LLM harness

* **Status**: Accepted
* **Date**: 2026-12-16
* **Deciders**: Jérémie
* **Scope**: `apps/api`: the LLM layer (`src/external/llm/`), its callers in `src/domains/`, and the MCP client (`src/external/mcp/`).

---

## 1. Context

The API talks to models through the AI SDK. It uses two layers of it:

- `@ai-sdk/provider` and the provider packages (`@ai-sdk/google-vertex`, `@ai-sdk/anthropic`,
  `@ai-sdk/openai`...). They turn a call into the request of each provider and parse its
  answer, through the `LanguageModelV3` interface (`doStream`, `doGenerate`).
- `ai`, the core. It runs the agent loop (`ToolLoopAgent`, `streamText`, `generateText`),
  the structured output, the retries, the tool call repair and the telemetry.

The core is where the platform fights the AI SDK:

- The agent loop has rules of its own: fire-and-forget and terminal tools, the recovery of
  tool calls a model writes in its text, the repair of broken tool arguments, the removal of
  a text a model repeats after a tool result. Each one is a hook bent into the core
  (`stopWhen`, `experimental_repairToolCall`, a middleware around the model).
- Six layers of base classes and thirteen providers sit on top of it, mixing what a model is
  with how the loop runs.
- The domain imports the core's types (`ToolSet`, `tool()`, `ModelMessage`, `FilePart`,
  `JSONParseError`), so a change of the core reaches business code.
- The telemetry of AI SDK v7 (`@ai-sdk/otel`, `gen_ai.*` attributes) only exists inside
  `streamText` and `generateText`. A loop of our own cannot use it.

The provider layer is the part worth keeping: it is what makes a new model cheap to add.

## 2. Decision

The platform owns its LLM harness, in `src/external/llm/harness/`. It keeps the AI SDK for
the providers only.

- **Kept**: `@ai-sdk/provider` (`LanguageModelV3`) and the provider packages.
- **Removed**: `ai`, the core. The harness replaces the agent loop, the generation, the
  structured output, the retries and the telemetry. Embeddings still use `ai` until they move
  to an embedder of their own, in a later change.
- **The harness is plain TypeScript**: no `ai` import and no Nest import. Its objects are the
  business of a turn: `Message`, `Tool` and its `ToolBox`, `TurnEvent`, `StopPolicy`,
  `TokenUsage`, `OutputSanitizer`, `RepeatedStepTextFilter`, `LeakedToolCallDetector`,
  `StructuredOutputError`.
- **One port to the models**: a `ModelGateway`, implemented on `LanguageModelV3`. It converts
  messages, downloads the URLs a model does not read itself, retries, falls back from flex to
  standard, and captures the raw exchange.
- **One loop**: `AgentTurn` calls the gateway step by step, runs the tools, applies the
  `StopPolicy` and emits `TurnEvent`s. The recovery of broken or leaked tool calls is part of
  it.
- **Providers by composition**: a provider becomes a `ModelProfile` (its model factory, its
  options and what the model can do). One `HarnessLlmProvider` runs every profile, behind the
  existing `LLMProvider` interface, and each provider class only gives it its profile.
- **Tracing by the harness**: a `HarnessTracer` emits the spans. It keeps today's names and
  attributes (`ai.streamText`, `ai.streamText.doStream`, `ai.toolCall`,
  `ai.telemetry.metadata.*`), so the traces and the collector mapping do not change. The move
  to `gen_ai.*` comes with the AI SDK v7 upgrade.
- **Token metering is unchanged** ([ADR 0033](0033-token-consumption-metering.md)): the
  harness meters the same calls, with the same call kinds.
- **The rule is enforced**: dependency-cruiser forbids `ai` and `@ai-sdk/*` in `src/domains/`,
  `src/common/` and `src/external/mcp/`, except the embeddings. The MCP client moves to
  `@modelcontextprotocol/client`.

The change ships as one pull request, in steps that each build and pass the tests. It is tested
on staging before a release, and a revert is the way back.

## 3. Consequences

- The loop's rules become classes with unit tests, with no mock of the AI SDK.
- Adding a model stays cheap: a profile on top of an AI SDK provider package.
- The AI SDK v7 upgrade only touches the gateway and the profiles (provider spec V4).
- The platform now maintains what the core did: the loop, the retries, the URL downloads, the
  prompt conversion and the spans. The wire tests (`ai-sdk/non-regression/`), the metering
  tests and the live provider regressions guard that it behaves as before.
