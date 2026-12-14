import {
  type ConversationMessageOutputDto,
  type ConversationSessionOutputDto,
  type CsvExtractionRunDetailOutputDto,
  conversationMessageOutputSchema,
  conversationSessionOutputSchema,
  csvExtractionRunDetailOutputSchema,
  type ExtractionRunOutputDto,
  extractionRunOutputSchema,
  toolCallOutputSchema,
} from "@bayes-platform/studio-contracts"
import type { z } from "zod"
import { daysAgo } from "./invitations.factory"

type ToolCallOutputDto = z.output<typeof toolCallOutputSchema>

/** A playground conversation of the person, checked against the contract. */
export function buildConversationSession(
  overrides: Partial<ConversationSessionOutputDto> = {},
): ConversationSessionOutputDto {
  return conversationSessionOutputSchema.parse({
    id: crypto.randomUUID(),
    title: "Pricing of the yearly plan",
    createdAt: daysAgo(0),
    updatedAt: overrides.createdAt ?? daysAgo(0),
    forms: [],
    ...overrides,
  })
}

/** A message of a conversation, checked against the contract. */
export function buildConversationMessage(
  overrides: Partial<ConversationMessageOutputDto> = {},
): ConversationMessageOutputDto {
  return conversationMessageOutputSchema.parse({
    id: crypto.randomUUID(),
    role: "assistant",
    content: "Hello! How can I help you today?",
    status: "completed",
    createdAt: daysAgo(0),
    ...overrides,
  })
}

/** A playground extraction of the person, checked against the contract. */
export function buildExtractionRun(
  overrides: Partial<ExtractionRunOutputDto> = {},
): ExtractionRunOutputDto {
  return extractionRunOutputSchema.parse({
    id: crypto.randomUUID(),
    documentId: crypto.randomUUID(),
    documentFileName: "invoice.pdf",
    status: "success",
    createdAt: daysAgo(0),
    updatedAt: overrides.createdAt ?? daysAgo(0),
    ...overrides,
  })
}

/** A tool an agent called while it answered, checked against the contract. */
export function buildToolCall(overrides: Partial<ToolCallOutputDto> = {}): ToolCallOutputDto {
  return toolCallOutputSchema.parse({
    id: crypto.randomUUID(),
    name: "lookup_knowledge_base",
    arguments: {},
    ...overrides,
  })
}

/** A playground extraction of a CSV file, checked against the contract. */
export function buildCsvExtractionRun(
  overrides: Partial<CsvExtractionRunDetailOutputDto> = {},
): CsvExtractionRunDetailOutputDto {
  const createdAt = overrides.createdAt ?? Date.now()
  return csvExtractionRunDetailOutputSchema.parse({
    id: crypto.randomUUID(),
    csvDocumentId: crypto.randomUUID(),
    columnSchema: {},
    status: "completed",
    summary: null,
    csvExportDocumentId: null,
    agentRevision: 1,
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  })
}
