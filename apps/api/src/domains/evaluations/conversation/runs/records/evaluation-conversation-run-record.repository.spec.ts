import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { createRunWithConversationDataset } from "../e2e-tests/conversation-dataset.helpers"
import { evaluationConversationRunRecordFactory } from "./evaluation-conversation-run-record.factory"
import { EvaluationConversationRunRecordRepository } from "./evaluation-conversation-run-record.repository"

describe("EvaluationConversationRunRecordRepository", () => {
  let runRecordRepository: EvaluationConversationRunRecordRepository
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({ providers: [EvaluationConversationRunRecordRepository] })
    runRecordRepository = setup.module.get(EvaluationConversationRunRecordRepository)
    repositories = setup.getAllRepositories()
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  describe("listOfRuns", () => {
    it("reads only what the comparison of the runs needs", async () => {
      const { organization, project, agent, agentSettings } = await createOrganizationWithAgent(
        repositories,
        { agent: { name: "Helpful Assistant", type: "conversation" } },
      )
      const { run, datasetRecords } = await createRunWithConversationDataset({
        getRepository: setup.getRepository,
        organization,
        project,
        agent,
        agentSettings,
      })
      const runRecord = evaluationConversationRunRecordFactory
        .transient({
          organization,
          project,
          evaluationConversationRun: run,
          evaluationConversationDatasetRecord: datasetRecords[0]!,
        })
        .build({ status: "graded", score: 4, output: "An answer the agent gave" })
      await repositories.evaluationConversationRunRecordRepository.save(runRecord)

      const records = await runRecordRepository.listOfRuns(
        { organizationId: organization.id, projectId: project.id },
        [run.id],
      )

      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({
        id: runRecord.id,
        evaluationConversationRunId: run.id,
        evaluationConversationDatasetRecordId: datasetRecords[0]?.id,
        status: "graded",
        score: 4,
        input: runRecord.input,
        expectedOutput: runRecord.expectedOutput,
      })
      // The agent's answer and its form state can be long: the comparison does not read them.
      const loaded = records[0] as unknown as Record<string, unknown> | undefined
      expect(loaded?.output).toBeUndefined()
      expect(loaded?.formState).toBeUndefined()
    })
  })
})
