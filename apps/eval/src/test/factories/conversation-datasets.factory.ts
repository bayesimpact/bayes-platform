import {
  type ConversationDatasetOutputDto,
  type ConversationDatasetRecordOutputDto,
  type ConversationDatasetSubsetOutputDto,
  conversationDatasetOutputSchema,
  conversationDatasetRecordOutputSchema,
} from "@bayes-platform/eval-contracts"
import { daysAgo } from "./review-campaigns.factory"

/** A subset of a dataset: the handlers count its records. */
export type ConversationDatasetSubsetEntry = Omit<ConversationDatasetSubsetOutputDto, "recordCount">

/**
 * A conversation dataset of a project with its subsets and its records, whole: the handlers page
 * the records and count them.
 */
export type ConversationDatasetRecord = {
  projectId: string
  dataset: Omit<ConversationDatasetOutputDto, "recordCount" | "validatedRecordCount" | "subsets">
  subsets: ConversationDatasetSubsetEntry[]
  records: ConversationDatasetRecordOutputDto[]
}

/** As the API's hash: a short text that changes with the texts of a record. */
function contentHashOf(input: string, expectedOutput: string): string {
  let hash = 0
  for (const character of JSON.stringify([input.trim(), expectedOutput.trim()])) {
    hash = (hash * 31 + character.charCodeAt(0)) % 1_000_000_007
  }
  return String(hash)
}

/** A record of a dataset, checked against the contract. */
export function buildConversationDatasetRecord(
  overrides: Partial<ConversationDatasetRecordOutputDto> = {},
): ConversationDatasetRecordOutputDto {
  const {
    input = "Which plan should a team of five pick?",
    expectedOutput = "The Pro plan: it includes five seats and shared workspaces.",
  } = overrides
  return conversationDatasetRecordOutputSchema.parse({
    id: crypto.randomUUID(),
    comment: null,
    subsetId: null,
    status: "draft",
    origin: "manual",
    ...overrides,
    input,
    expectedOutput,
    contentHash: contentHashOf(input, expectedOutput),
  })
}

/** A dataset of a project with its records and its subsets, checked against the contract. */
export function buildConversationDataset(
  projectId: string,
  overrides: Partial<ConversationDatasetRecord["dataset"]> = {},
  records: ConversationDatasetRecordOutputDto[] = [],
  subsets: ConversationDatasetSubsetEntry[] = [],
): ConversationDatasetRecord {
  const dataset = conversationDatasetOutputSchema
    .omit({ recordCount: true, validatedRecordCount: true, subsets: true })
    .parse({
      id: crypto.randomUUID(),
      name: "Pricing questions",
      updatedAt: daysAgo(1),
      ...overrides,
    })
  return { projectId, dataset, subsets, records }
}

/** A dataset as the API lists it: its numbers of records, all and validated, and its subsets with theirs. */
export function conversationDatasetOutputOf(entry: ConversationDatasetRecord) {
  return conversationDatasetOutputSchema.parse({
    ...entry.dataset,
    recordCount: entry.records.length,
    validatedRecordCount: entry.records.filter((record) => record.status === "validated").length,
    subsets: entry.subsets.map((subset) => ({
      ...subset,
      recordCount: entry.records.filter((record) => record.subsetId === subset.id).length,
    })),
  })
}

/** The questions of the main dataset: enough of them for a second page. */
const PRICING_QUESTIONS: [string, string, string | null][] = [
  [
    "Which plan should a team of five pick?",
    "The Pro plan: it includes five seats and shared workspaces.",
    null,
  ],
  ["Can we switch plan later?", "Yes, at any time, from the billing page.", null],
  [
    "Do you offer a discount for a yearly payment?",
    "Yes: two months free on every plan paid yearly.",
    "The agent used to answer with last year's discount.",
  ],
  ["Is there a free trial?", "Yes, 14 days on the Pro plan, with no card asked.", null],
  ["How do I add a seat?", "From Settings, then Team: each extra seat is billed pro rata.", null],
  ["Can I pay by bank transfer?", "Yes, on yearly plans, from the billing page.", null],
  ["What happens when a trial ends?", "The workspace moves to the Starter plan.", null],
  ["Do you bill in euros?", "Yes: in euros, dollars or pounds, set once per workspace.", null],
  ["How do I get an invoice?", "Each payment's invoice is in the billing page.", null],
  ["Can I cancel at any time?", "Yes: the plan then runs until the end of its period.", null],
  ["Is support included?", "Email support on every plan, chat support from Pro.", null],
  ["Do unused seats get refunded?", "No: a seat removed frees at the next renewal.", null],
]

/** Where the review of the first questions stands, and where they come from: the rest are drafts. */
const PRICING_REVIEWS: Pick<ConversationDatasetRecordOutputDto, "status" | "origin">[] = [
  { status: "validated", origin: "desk" },
  { status: "validated", origin: null },
  { status: "needs_changes", origin: "playground" },
]

/** The datasets of the main project: one with two pages of records, and an empty one. */
export function buildPricingDatasets(projectId: string): ConversationDatasetRecord[] {
  return [
    buildConversationDataset(
      projectId,
      {},
      PRICING_QUESTIONS.map(([input, expectedOutput, comment], index) =>
        buildConversationDatasetRecord({
          input,
          expectedOutput,
          comment,
          ...PRICING_REVIEWS[index],
        }),
      ),
    ),
    buildConversationDataset(projectId, {
      name: "Onboarding questions",
      updatedAt: daysAgo(2),
    }),
  ]
}
