import {
  type ConversationMessageOutputDto,
  type ConversationSessionOutputDto,
  conversationMessageOutputSchema,
  conversationSessionOutputSchema,
  type ExtractionRunOutputDto,
  extractionRunOutputSchema,
} from "@bayes-platform/studio-contracts"
import { daysAgo } from "./invitations.factory"

/** A playground conversation of the person, checked against the contract. */
export function buildConversationSession(
  overrides: Partial<ConversationSessionOutputDto> = {},
): ConversationSessionOutputDto {
  return conversationSessionOutputSchema.parse({
    id: crypto.randomUUID(),
    title: "Pricing of the yearly plan",
    createdAt: daysAgo(0),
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
    documentFileName: "invoice.pdf",
    status: "success",
    createdAt: daysAgo(0),
    ...overrides,
  })
}
