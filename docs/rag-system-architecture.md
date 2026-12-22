# RAG System Architecture

This document explains how the current Retrieval-Augmented Generation (RAG) system works end-to-end in production code.

It covers:

- document ingestion and embedding
- vector storage and retrieval
- how retrieval is invoked during chat
- operational dependencies and environment variables
- known limitations in the current implementation

---

## Scope

The current RAG implementation is designed for **conversation agents** and retrieves content from **project documents** that have completed embedding.

At a high level, the system has two flows:

1. **Offline indexing flow**: upload document -> extract text -> chunk -> embed -> store vectors
2. **Online answer flow**: user message -> LLM may call retrieval tool -> top chunks returned -> grounded answer generation

---

## High-Level Architecture

### Main Components

- **Upload/API layer**
  - `apps/api/src/domains/documents/documents.controller.ts`
- **Embedding queue (producer)**
  - `apps/api/src/domains/documents/embeddings/bull-mq-document-embeddings-batch.service.ts`
- **Embedding worker (consumer)**
  - `apps/api/src/domains/documents/embeddings/document-embeddings.worker.ts`
  - `apps/api/src/domains/documents/embeddings/document-embeddings-processor.service.ts`
  - `apps/api/src/workers-main.ts`
- **Text extraction**
  - `apps/api/src/domains/documents/embeddings/document-text-extractor.service.ts`
  - `apps/api/src/external/docling/docling.cli.ts`
  - `apps/api/src/external/docling/docling.constants.ts`
- **Vector retrieval service**
  - `apps/api/src/domains/documents/embeddings/document-chunk-retrieval.service.ts`
- **Chat streaming + tool loop**
  - `apps/api/src/domains/agents/shared/agent-session-messages/streaming/streaming-llm.service.ts`
  - `apps/api/src/domains/agents/shared/agent-session-messages/streaming/tools/lookup-knowledge-base.tool.ts`
  - `apps/api/src/domains/agents/shared/agent-session-messages/streaming/master-promts/conversation-agent.prompt.ts`

### Data Storage

- **Document metadata** in `document` table (`source_type`, `embedding_status`, etc.)
- **Chunks** in `document_chunk`
- **Embeddings** in `document_chunk_embedding` with `embedding vector(3072)`
- Schema introduced in:
  - `apps/api/src/migrations/1773158795873-document-chunks.ts`

---

## Flow 1: Ingestion and Indexing

### 1) Upload and document record creation

When a file is uploaded through `DocumentsController.uploadOne`:

- file type and size are validated (max 10 MB)
- file is saved via configured file storage (`local` or `s3`, from `STORAGE_BACKEND`)
- a `document` row is created with:
  - `sourceType` (`"project" | "extraction" | "evaluationExtractionRun" | "agentCsvExtractionRun" | "app"`, plus the legacy `"webCrawl"` until the maintenance job migrates it)
  - file metadata (`mimeType`, `fileName`, `storageRelativePath`, etc.)
  - initial `embeddingStatus = "pending"`

### 2) Embedding job enqueue

If `sourceType === "project"`, the API enqueues a BullMQ job:

- queue: `DOCUMENT_EMBEDDINGS_QUEUE_NAME` (defaults to `document-embeddings`)
- job: `create-embeddings`
- payload includes `documentId`, `organizationId`, `projectId`, `uploadedByUserId`, and trace metadata

This happens in:

- `documents.controller.ts` -> `enqueueCreateEmbeddingsForDocument(...)`
- `bull-mq-document-embeddings-batch.service.ts`

### 3) Worker processing

A separate workers process (`workers-main.ts`) consumes embedding jobs.
At startup, workers run a Docling health check (`document_chunker --docling-version`) when Docling extraction is enabled.

For each job, `DocumentEmbeddingsProcessorService.processDocument(...)`:

1. loads document by scoped IDs
2. sets `embeddingStatus = "processing"`
3. reads file bytes from storage
4. extracts plain text by MIME type
5. chunks text with LlamaIndex `SentenceSplitter`:
   - `chunkSize = 512`
   - `chunkOverlap = 50`
6. creates embeddings for each model of the project, through `EmbedderService`: an OpenAI-compatible embeddings server (`EMBEDDER_*_URL`) or Vertex AI
7. deletes prior chunks for the document and reinserts fresh chunks + vectors
8. sets `embeddingStatus = "completed"` on success, `"failed"` on error

### 4) Text extraction behavior

`DocumentTextExtractorService` currently supports:

- Docling-first extraction for:
  - PDF
  - DOC/DOCX
  - PPT/PPTX
  - XLS/XLSX
  - common image formats (`png`, `jpeg`, `jpg`, `tiff`, `bmp`, `webp`)
- direct UTF-8 decode for TXT/CSV
- fallback extraction when Docling fails:
  - PDF -> `@llamaindex/readers/pdf`
  - DOC/DOCX -> `mammoth`

Unsupported MIME types throw `UnsupportedMediaTypeException` during embedding.

---

## Conversation document tag filter (beta)

An agent in the 'tags' mode can let each conversation search only the documents of one of its
tags: the `documentTagFilter` of a settings revision, `{ tagIds, defaultTagId }`, edited in the
playground's settings (Sources, Conversation scope). The 'all' and 'none' modes have no tag filter.

- The pick is the id of one tag, carried by the fixed session variable `document_tag_filter`
  (`DOCUMENT_TAG_FILTER_VARIABLE`). A tag's name can change and two tags can share one, so a name
  never picks a tag. The variable counts as a session variable even when the instructions do not
  show it. The instructions may show it as `{{document_tag_filter}}`, which reads as the tag's
  current name.
- `tagIds` are the tags a conversation may pick, all among the agent's document tags. The search
  keeps the agent's tags too: a document needs one of the agent's tags and the picked tag.
- `defaultTagId` is one of these tags, for a conversation that picks none: an embed or an API call
  without the variable, an evaluation run. The defaults of the settings' `variables` never apply
  to this variable.
- A session start checks the pick (`resolveSessionStartPromptVariables`): the id must be one of
  `tagIds`. A session that picks no tag when the filter has no default, or a tag the filter does
  not offer, is refused (`MISSING_PROMPT_VARIABLES`). A pick the filter does not offer never falls
  back to the default.

The settings service checks a filter the caller sends (`resolveDocumentTagFilter`): the 'tags' mode,
every tag in the project and among the agent's tags, and a default that is one of them. A
filter that a later change leaves out of bounds is trimmed, never refused: a tag the agent no
longer searches leaves the filter, with the default when it was that tag, and another mode, or a
filter with no tag left, drops the whole filter.

How each surface sends the pick:

- The playground, the Desk and a tester of Evaluation ask for it when a conversation starts
  (`DocumentTagFilterPicker` of `packages/chat`). The Desk and Evaluation read the options from
  `documentTagFilter` of their agent (`describeDocumentTagFilter`: the id and the name of each of
  the filter's tags the agent still searches, sorted by name, and `defaultTagId`), and send
  `documentTagId` in the body that starts the session, which the API writes into
  `document_tag_filter` (`withDocumentTagFilter`). The playground sends the variable itself.
- The widget sends the variables of the page's `data-variables` attribute, a JSON object such as
  `{"document_tag_filter":"<tag id>"}`, as the public API's `variables`. The settings list the id
  of each tag of the filter. The launcher hands the variables to the widget's page in the
  fragment of the frame's URL, which no server sees. A stored session opened with other variables
  is left, and a new one opens.
- The public API takes `document_tag_filter` in `variables`, as any session variable.

At each turn, `resolveDocumentTagFilter` (`streaming/document-tag-filter.ts`) reads the tag's id
from the session's variables, else the filter's default. The search
(`DocumentChunkRetrievalService`) then requires that tag, on the document or on its document
source, on top of the usual project, status and corpus conditions. No tag (`missing`), or a tag
that the filter no longer offers or the agent no longer searches (`unknown`), returns no passage:
the search never runs unfiltered (`documentTagFilterRejection`). The search tool then tells the
model that the documents were not searched. A rejection writes a warning and sets
`ai.telemetry.metadata.documentTagFilterRejected` with the reason, and never the value. A filtered
search sets `documentTagFilterTagId`.

The filter's variable never refuses a turn. A session started before the filter was published
holds no pick: it keeps answering, takes the filter's default when there is one, and otherwise
finds no document.

A sub-agent with its own document tag filter searches the parent's pick among its own tags, and
finds nothing when the parent's filter has no pick. Under a parent without a filter, it takes its
own default. Its `{{document_tag_filter}}` reads as the name of the tag it searches, and its other
`{{variables}}` take the defaults of its own settings. A sub-agent without a document tag filter,
or outside the 'tags' mode, keeps its usual search.

The tag filter narrows for relevance only, on content the caller may already read. A caller can pick any
tag of the list: never use it as authorization for restricted data. Other tools, sub-agents and
the model's own knowledge need their own controls.

## Flow 2: Retrieval During Chat

### 1) Streaming starts

Conversation requests go through `StreamingService.streamAgentResponse(...)`:

- user message is persisted
- assistant placeholder message is persisted with `status = "streaming"`
- SSE stream starts (`start`, `chunk`, `end`, `error`)

### 2) Tool availability for conversation agents

For `agent.type === "conversation"`, `buildTools(...)` registers:

- `lookup_knowledge_base`

Tool registration and schema live in:

- `lookup-knowledge-base.tool.ts`

Tool input:

- `query` (required) — the only parameter the model provides

`topK` is not exposed to the model; retrieval always uses the `DEFAULT_TOP_K` constant (20).

### 3) Prompt instruction to use retrieval

The conversation master prompt explicitly instructs the model:

- call retrieval when user asks about project-doc information
- use returned chunks as primary context
- avoid inventing facts outside retrieved chunks

This instruction is in:

- `master-promts/conversation-agent.prompt.ts`

### 4) Retrieval query construction

`DocumentChunkRetrievalService` embeds the `query` as-is — the standalone question the model wrote, with no extra framing around it.

That text is embedded using the **first model** from `DOCUMENT_EMBEDDING_MODELS`, unless the agent picked a self-hosted model (`agent_settings.embedding_model`) that its project finished embedding with. The API then calls that model's embeddings server directly (`POST {EMBEDDER_<MODEL>_URL}/v1/embeddings`, the OpenAI embeddings API, at most `EMBEDDER_QUERY_TIMEOUT_MS`); on timeout or error the service falls back to the Vertex model with a warning. See ADR 0028.

### 5) Similarity search in pgvector

The service runs a SQL query over `document_chunk_embedding` with:

- cosine distance operator `<=>`
- ascending order by distance
- `limit topK`
- scoped filters:
  - `organization_id`
  - `project_id`
  - `model_name`
  - `document.embedding_status = "completed"`
  - `document.source_type = "project"`
  - soft-delete filters
- optional document-tag filtering via `document_document_tag`

There is currently **no re-ranking stage** after initial vector retrieval; results are used in raw similarity order from pgvector.

Each hit carries the text the model reads, at most `DOCUMENT_RETRIEVAL_MAX_CHUNK_CHARS` characters (default 8000):

- the section of the matching passage (its parent chunk) when the section fits the limit, once per section
- the matching passage with the passages before and after it when the section is over the limit
- the matching passage alone, cut to the limit, when it has no section

`lookup_knowledge_base` then keeps the best hits within its own budget for the whole lookup.

Returned chunk shape includes:

- `chunkId`, `documentId`, `documentTitle`, `documentFileName`
- `chunkIndex`, `content`, `distance`, `modelName`

### 6) Final answer generation

The tool output is fed back into the model through the AI SDK tool loop, and the assistant continues generation. Output tokens are streamed to client via SSE.

Tool executions are also persisted in message history as `"tool"` messages with arguments for audit/debug visibility.

---

## Runtime Dependencies

### Required Environment Variables (RAG-related)

- `DOCUMENT_EMBEDDING_MODELS` (comma-separated; the models a new project starts with, the first as its default)
- `DOCUMENT_RETRIEVAL_MAX_CHUNK_CHARS` (optional, default 8000; the most characters one hit gives the model)
- `BULLMQ_REDIS_URL` (defaults to `redis://localhost:6379` if unset)
- `DOCUMENT_EMBEDDINGS_QUEUE_NAME` (optional, defaults to `document-embeddings`)
- `DOCUMENT_EXTRACTOR_DOCLING_ENABLED` (optional, defaults to `true`)
- `DOCUMENT_CHUNKER_COMMAND` (optional path override for `apps/api/bin/document_chunker`)
- `DOCUMENT_EXTRACTOR_DOCLING_TIMEOUT_MS` (optional, extraction timeout and worker health-check timeout source)
- `EMBEDDER_BGE_M3_URL`, `EMBEDDER_BGE_M3_API_KEY` (API and workers, optional): the OpenAI embeddings server (`POST {url}/v1/embeddings`) serving bge-m3 for projects with the `embedding-models` feature flag. Unset, the model cannot be enabled.
- `EMBEDDER_BATCH_SIZE`, `EMBEDDER_REQUEST_TIMEOUT_MS`, `EMBEDDER_QUERY_TIMEOUT_MS` (optional embedder tuning)
- `GOOGLE_VERTEX_PROJECT`, `GOOGLE_VERTEX_LOCATION` (only for Vertex models such as `gemini-embedding-001`)

### Storage/Infra Variables Used in the Flow

- `STORAGE_BACKEND` (`s3` or `local`) and `S3_*` (bucket, endpoint and keys of the S3 backend)
- `LOCAL_STORAGE_SERVER_BASE_URL` (for local storage URL resolution where relevant)

### External Services

- An embedding model: an OpenAI-compatible embeddings server (vLLM, text-embeddings-inference, Ollama...) or Vertex AI
- PostgreSQL with `pgvector`
- Redis (BullMQ queue)
- An S3-compatible bucket (optional file storage backend, local files otherwise)
- Docling runtime available through the `document_chunker` wrapper script in worker container/host

---

## Operational Notes

### Worker process is mandatory

Document uploads do **not** synchronously compute embeddings. If the worker process is down, documents remain in `pending`/`failed` states and will not be retrievable.

In deployment, workers are started separately with:

- `node /app/apps/api/dist/workers-main.js`

When Docling extraction is enabled, workers fail fast at startup if the Docling CLI health check fails.

### Embedding models per project (feature flag `embedding-models`)

Every project has a `project_embedding_model` row per model it embeds with, whatever the provider, and one of them is its default. A new project gets the models of `DOCUMENT_EMBEDDING_MODELS` on first read, completed since it has no chunk yet. A project admin enables another model from the agent editor Model tab. This creates a `project_embedding_model` row and a `project-embedding-reembed` job: a worker sends every retrievable chunk of the project that has no vector for the model yet to the model's embeddings server (batches of `EMBEDDER_BATCH_SIZE`, conflict-safe inserts, progress on the row polled by the studio). Meanwhile new uploads are embedded with every active model of the project; an embedder failure fails the document. Once the row is `completed`, agents of the project can pick the model as their retrieval model, and an admin can make it the default of new agents.

### Re-index behavior

On reprocessing a document, existing `document_chunk` rows are deleted first, then all chunks/embeddings are inserted again. This keeps chunk set consistent with latest file content and model outputs.

---

## Known Limitations

- File-extension validator in upload currently allows only a narrower list (`png|jpeg|jpg|pdf|txt|csv`) than MIME checks.
- No ANN vector index (e.g. HNSW/IVFFlat) is created in migration for `embedding`; retrieval uses direct `<=>` ordering. The column is untyped (one dimension per `model_name`), so an index would be a per-model partial index over a cast expression.
- When an agent's model is not ready or its embedder fails (down, timeout), retrieval uses the project's next ready model; the signals are a warning log and `embeddingFallbackFrom` on the trace.
- No re-ranker is used today; chunk ranking is only the initial vector similarity ranking from pgvector.
- Retrieval only considers `source_type = "project"` and `embedding_status = "completed"`.
- Tool input caps `topK` at 10.
- `document_chunk_embedding` vector writes use raw SQL because TypeORM does not natively support `pgvector` columns in current usage.
- Docling is executed via CLI per extraction call, which adds subprocess overhead.

---

## Sequence Diagram (Textual)

1. User uploads project document.
2. API stores file + `document` row (`pending`) and enqueues embedding job.
3. Worker pulls job, extracts text, splits chunks, embeds, writes chunk/vector rows.
4. Document transitions to `completed`.
5. User asks question in conversation chat.
6. Model may call `lookup_knowledge_base`.
7. Retrieval service embeds query text and runs pgvector similarity search.
8. Tool returns top chunks + metadata.
9. Model answers with retrieved chunks as grounding context.
10. Response is streamed via SSE and persisted.

---

## Related Documents

- ADR: `docs/adr/0002-document-type-qa-processing-rag.md`
- Chat runtime architecture: `docs/chat-playground-architecture.md`
