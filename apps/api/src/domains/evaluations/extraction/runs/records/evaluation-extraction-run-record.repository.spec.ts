import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { createRunWithCsvDataset } from "../e2e-tests/csv-dataset.helpers"
import { evaluationExtractionRunRecordFactory } from "./evaluation-extraction-run-record.factory"
import { EvaluationExtractionRunRecordRepository } from "./evaluation-extraction-run-record.repository"

describe("EvaluationExtractionRunRecordRepository", () => {
  let runRecordRepository: EvaluationExtractionRunRecordRepository
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({ providers: [EvaluationExtractionRunRecordRepository] })
    runRecordRepository = setup.module.get(EvaluationExtractionRunRecordRepository)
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
        { agent: { name: "Helpful Assistant", type: "extraction" } },
      )
      const { run, datasetRecords } = await createRunWithCsvDataset({
        getRepository: setup.getRepository,
        organization,
        project,
        agent,
        agentSettings,
        keyMapping: [{ agentOutputKey: "title", datasetColumnId: "col-title", mode: "scored" }],
      })
      const comparison = {
        title: { agentValue: "A title", groundTruth: "A title", status: "match" as const },
      }
      const runRecord = evaluationExtractionRunRecordFactory
        .transient({
          organization,
          project,
          evaluationExtractionRun: run,
          evaluationExtractionDatasetRecord: datasetRecords[0]!,
        })
        .build({ status: "match", comparison, agentRawOutput: { title: "A title" } })
      await repositories.evaluationExtractionRunRecordRepository.save(runRecord)

      const records = await runRecordRepository.listOfRuns(
        { organizationId: organization.id, projectId: project.id },
        [run.id],
      )

      expect(records).toHaveLength(1)
      expect(records[0]).toMatchObject({
        id: runRecord.id,
        evaluationExtractionRunId: run.id,
        evaluationExtractionDatasetRecordId: datasetRecords[0]?.id,
        status: "match",
        comparison,
      })
      // The agent's raw output can be long: the comparison does not read it.
      const loaded = records[0] as unknown as Record<string, unknown> | undefined
      expect(loaded?.agentRawOutput).toBeUndefined()
    })
  })
})
