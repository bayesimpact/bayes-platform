import { beforeEach, describe, expect, it, vi } from "vitest"
import type { RootState } from "@/common/store"
import type { Services } from "@/di/services"
import { testCaseFactory } from "./test-cases.factory"
import { saveTestCase } from "./test-cases.thunks"

const organizationId = "org-1"
const projectId = "project-1"

const createOne = vi.fn()
const extra = { services: { testCases: { createOne } } as unknown as Services }

/** A fixture shaped like only the slices the thunk reads, not a full `RootState`. */
const state = { currentIds: { organizationId, projectId } } as unknown as RootState

beforeEach(() => {
  vi.clearAllMocks()
})

describe("saveTestCase", () => {
  it("names the answer it saves, which gives the record its origin", async () => {
    createOne.mockResolvedValue({ datasetId: "dataset-1", recordId: "record-1" })
    const testCase = testCaseFactory.build()

    await saveTestCase({ agentMessageId: "message-1", testCase, datasetName: "Support" })(
      vi.fn(),
      () => state,
      extra,
    )

    expect(createOne).toHaveBeenCalledWith({
      organizationId,
      projectId,
      agentMessageId: "message-1",
      target: testCase.target,
      input: testCase.input,
      expectedOutput: testCase.expectedOutput,
      comment: testCase.comment,
    })
  })
})
