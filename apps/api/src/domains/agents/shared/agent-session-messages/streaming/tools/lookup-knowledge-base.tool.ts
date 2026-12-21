import { type EmbeddingModel, ToolName } from "@bayes-platform/api-contracts"
import { Logger } from "@nestjs/common"
import { z } from "zod"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import type { DocumentChunkRetrievalService } from "@/domains/documents/embeddings/document-chunk-retrieval.service"
import {
  type DocumentTagFilterInput,
  documentTagFilterRejection,
} from "@/domains/documents/embeddings/document-tag-filter-rejection"
import { defineTool } from "@/external/llm/harness"
import type { RetrievedChunksRegistry } from "./retrieved-chunks-registry"
import type { ToolExecutionLog } from "./tool-execution-log"

const logger = new Logger("LookupKnowledgeBaseTool")

export const DEFAULT_TOP_K = 20

/**
 * Upper bound on the characters one lookup returns to the model, all chunks
 * together. topK bounds the number of chunks, never their size: a parent
 * chunk is a whole heading section and one lookup was measured at 203k
 * characters (~65k tokens), half of the 131k-token window of Gemma 4 on
 * vLLM. Two lookups in one step overflowed it and the turn failed.
 *
 * 60k characters is ~20k tokens: three lookups in one step fit next to a
 * large MCP result, the history and the 16k tokens reserved for the output.
 */
export const MAX_LOOKUP_OUTPUT_CHARACTERS = 60_000

/**
 * A chunk cut to fewer characters than this is noise rather than a passage,
 * so the budget stops before it instead of returning a stub.
 */
const MIN_TRUNCATED_CHUNK_CHARACTERS = 200

/**
 * Keeps chunks in score order until the budget is reached. The first chunk
 * that does not fit is cut to the remaining budget, the rest are dropped.
 */
export function fitChunksToBudget<Chunk extends { content: string }>({
  chunks,
  budget,
}: {
  chunks: Chunk[]
  budget: number
}): { chunks: Chunk[]; truncatedChunkCount: number } {
  const keptChunks: Chunk[] = []
  let remaining = budget
  for (const chunk of chunks) {
    if (chunk.content.length <= remaining) {
      keptChunks.push(chunk)
      remaining -= chunk.content.length
      continue
    }
    if (remaining >= MIN_TRUNCATED_CHUNK_CHARACTERS) {
      keptChunks.push({ ...chunk, content: chunk.content.slice(0, remaining) })
      return { chunks: keptChunks, truncatedChunkCount: 1 }
    }
    break
  }
  return { chunks: keptChunks, truncatedChunkCount: 0 }
}

/**
 * Wording is tuned for small open-weight models (Gemma class), which under-call
 * retrieval tools whenever the decision to call is left to them as a judgement.
 *
 * The framing is deliberately epistemic rather than topical: users never ask
 * "about documents", they just ask questions, and the model has no way to
 * recognise a question as document-shaped. So the description does not describe
 * what the knowledge base holds — it tells the model that the knowledge base is
 * absent from its training data and that it therefore does not know the answer.
 * That turns "should I call this?" into a default ("assume you do not know")
 * with a short, closed list of exceptions, which is a decision a small model
 * makes reliably.
 */
export const LOOKUP_KNOWLEDGE_BASE_DESCRIPTION = [
  "Look up this assistant's knowledge base and return the passages that answer a question.",
  "The knowledge base holds information that is not in your training data. You have never seen it and cannot know what it says — so you do not know the answer to the user's question, even when it feels familiar.",
  "Assume you do not know. Call this tool before replying, and answer only from the passages it returns.",
  "The only exceptions are greetings, thanks and goodbyes, and questions about what was already said in this conversation.",
].join("\n")

/**
 * Master-prompt instruction for the lookup tool. Complements the tool
 * description: the description carries the epistemic call-decision framing,
 * this instruction adds the usage rules (standalone rewriting, answer only
 * from passages). Exported so the live regression scenarios use the exact
 * production wording instead of drifting hand-written copies.
 */
export function lookupKnowledgeBaseInstruction(): string {
  return `The knowledge base holds information that is not in your training data, so you do not know the answer to the user's question — assume you must look it up. Call the ${ToolName.LookupKnowledgeBase} tool BEFORE replying to anything except greetings and questions about what was already said in this conversation, including follow-up questions and questions that feel familiar. Rewrite the question as a standalone sentence before passing it. Answer only from the returned passages; if they do not contain the answer, say so instead of inventing one.`
}

/**
 * Inline citation rule, appended to the lookup tool (description and master
 * prompt line) only when the project reports sources: the model marks each
 * sentence that relies on a passage with the passage alias, and the server
 * turns the markers into source cards (see inline-citations.ts). Without
 * this rule the aliases are still shown to the model, but nothing asks it to
 * cite them.
 */
export function inlineCitationInstruction(): string {
  return "Cite your sources inline: right after each sentence that relies on a retrieved passage, write the passage id in square brackets, copied exactly from the lookup results, e.g. [c1] or [c1, c3]. Never invent an id and never cite in any other form; the ids are turned into source cards for the user."
}

/**
 * What the model reads with the empty result of a search whose document tag filter cannot run:
 * the conversation has no tag to search within, or one the agent no longer offers.
 */
export const DOCUMENT_TAG_FILTER_REJECTED_NOTICE =
  "No document was searched: this conversation has no usable document tag to search within. Tell the person that you cannot read the documents in this conversation, and that a new conversation can."

const lookupKnowledgeBaseInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      'The question to look up, rewritten as a standalone sentence that makes sense on its own. Resolve pronouns and shorthand ("it", "that one", "and for last year?") from the conversation.',
    ),
})

/**
 * The model-visible shape of a retrieved chunk: a short alias id (c1, c2, ...)
 * plus only what the model actually uses to answer. UUIDs, distances, file
 * names, etc. stay server-side (in the retrieved-chunks registry) — they cost
 * hundreds of prompt tokens per turn and small models mangle UUIDs when
 * asked to copy them back.
 */
type ModelVisibleChunk = {
  /** Short chunk id (c1, c2, ...), cited inline as [c1]. */
  id: string
  documentTitle: string
  content: string
}

export type LookupKnowledgeBaseExecution = {
  input: z.infer<typeof lookupKnowledgeBaseInputSchema>
  result: {
    chunkIds: string[]
    documentIds: string[]
    documentTagIds: string[]
    /** Chunks the retrieval found, before the output budget. */
    retrievedChunkCount: number
    /** Chunks returned to the model, after the output budget. */
    returnedChunkCount: number
    /** 1 when the last returned chunk was cut to the budget, 0 otherwise. */
    truncatedChunkCount: number
    topK: number
    /** The model that embedded the query, read from the chunks: unknown when none came back. */
    embeddingModel?: string
  }
}

export function buildLookupKnowledgeBaseToolExecutionLog(
  execution: LookupKnowledgeBaseExecution,
): ToolExecutionLog {
  return {
    toolName: ToolName.LookupKnowledgeBase,
    arguments: {
      query: execution.input.query,
      topK: DEFAULT_TOP_K,
      documentTagIds: execution.result.documentTagIds,
      retrievedChunkCount: execution.result.retrievedChunkCount,
      returnedChunkCount: execution.result.returnedChunkCount,
      truncatedChunkCount: execution.result.truncatedChunkCount,
      chunkIds: execution.result.chunkIds,
      documentIds: execution.result.documentIds,
      embeddingModel: execution.result.embeddingModel,
    },
  }
}

export function lookupKnowledgeBaseTool({
  connectScope,
  documentTagIds = [],
  documentTagFilter,
  retrievalService,
  embeddingModel,
  retrievedChunksRegistry,
  citeInline = false,
  onExecute,
}: {
  connectScope: RequiredConnectScope
  documentTagIds?: string[]
  /** The conversation's document tag filter (document-tag-filter.ts). Undefined: the agent has none. */
  documentTagFilter?: DocumentTagFilterInput
  retrievalService: DocumentChunkRetrievalService
  /** The agent's retrieval model; undefined means the platform default. */
  embeddingModel?: EmbeddingModel
  retrievedChunksRegistry?: RetrievedChunksRegistry
  /** Adds the inline citation rule to the description (sources reporting on). */
  citeInline?: boolean
  onExecute: (toolExecution: ToolExecutionLog) => void | Promise<void>
}) {
  return defineTool({
    name: ToolName.LookupKnowledgeBase,
    description: citeInline
      ? `${LOOKUP_KNOWLEDGE_BASE_DESCRIPTION}\n${inlineCitationInstruction()}`
      : LOOKUP_KNOWLEDGE_BASE_DESCRIPTION,
    inputSchema: lookupKnowledgeBaseInputSchema,
    execute: async (input) => {
      const retrievedChunks = await retrievalService.retrieveTopChunks({
        connectScope,
        query: input.query,
        topK: DEFAULT_TOP_K,
        documentTagIds,
        documentTagFilter,
        embeddingModel,
      })
      const { chunks: returnedChunks, truncatedChunkCount } = fitChunksToBudget({
        chunks: retrievedChunks,
        budget: MAX_LOOKUP_OUTPUT_CHARACTERS,
      })
      if (returnedChunks.length < retrievedChunks.length || truncatedChunkCount > 0) {
        logger.warn("Knowledge base lookup output cut to the character budget", {
          projectId: connectScope.projectId,
          retrievedChunkCount: retrievedChunks.length,
          returnedChunkCount: returnedChunks.length,
          truncatedChunkCount,
          retrievedCharacters: retrievedChunks.reduce(
            (total, chunk) => total + chunk.content.length,
            0,
          ),
          budget: MAX_LOOKUP_OUTPUT_CHARACTERS,
        })
      }
      // Only returned chunks get an alias: the model can cite nothing else.
      const modelVisibleChunks = returnedChunks.map(
        (chunk): ModelVisibleChunk => ({
          id: retrievedChunksRegistry?.register(chunk) ?? chunk.chunkId,
          documentTitle: chunk.documentTitle,
          content: chunk.content,
        }),
      )
      const documentIds = [...new Set(returnedChunks.map((chunk) => chunk.documentId))]
      await onExecute(
        buildLookupKnowledgeBaseToolExecutionLog({
          input,
          result: {
            chunkIds: returnedChunks.map((chunk) => chunk.chunkId),
            documentIds,
            documentTagIds,
            retrievedChunkCount: retrievedChunks.length,
            returnedChunkCount: returnedChunks.length,
            truncatedChunkCount,
            topK: DEFAULT_TOP_K,
            embeddingModel: retrievedChunks[0]?.modelName,
          },
        }),
      )
      const isFilterRejected =
        documentTagFilter !== undefined &&
        documentTagFilterRejection(documentTagFilter, documentTagIds) !== null
      return {
        retrievedChunks: modelVisibleChunks,
        retrievalMetadata: {
          returnedChunkCount: returnedChunks.length,
          topK: DEFAULT_TOP_K,
        },
        // The model would otherwise read an empty result as a knowledge base with no answer.
        ...(isFilterRejected ? { notice: DOCUMENT_TAG_FILTER_REJECTED_NOTICE } : {}),
      }
    },
  })
}
