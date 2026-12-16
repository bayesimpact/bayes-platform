import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type { TestCase, TestCaseInputDraft, TestCaseSource } from "./test-cases.models"

class TestCaseSourceFactory extends Factory<TestCaseSource> {}

export const testCaseSourceFactory = TestCaseSourceFactory.define(({ params }) => ({
  agentMessageId: params.agentMessageId ?? faker.string.uuid(),
  answer: params.answer ?? faker.lorem.paragraph(),
  feedback: params.feedback ?? null,
}))

class TestCaseInputDraftFactory extends Factory<TestCaseInputDraft> {}

export const testCaseInputDraftFactory = TestCaseInputDraftFactory.define(({ params }) => ({
  inputMode: params.inputMode ?? "conversation",
  input: params.input ?? faker.lorem.sentence(),
  lastUserMessage: params.lastUserMessage ?? faker.lorem.sentence(),
  earlierTurnCount: params.earlierTurnCount ?? faker.number.int({ min: 1, max: 4 }),
}))

class TestCaseFactory extends Factory<TestCase> {}

export const testCaseFactory = TestCaseFactory.define(({ params }) => ({
  verdict: params.verdict ?? "good",
  comment: params.comment ?? "",
  target: (params.target as TestCase["target"] | undefined) ?? {
    kind: "existing",
    datasetId: faker.string.uuid(),
  },
  inputMode: params.inputMode ?? "conversation",
  input: params.input ?? faker.lorem.sentence(),
  expectedOutput: params.expectedOutput ?? faker.lorem.paragraph(),
  anonymized: params.anonymized ?? false,
}))
