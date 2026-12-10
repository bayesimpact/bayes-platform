import { afterAll, beforeAll, beforeEach } from "@jest/globals"
import { UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import {
  type AllRepositories,
  clearTestDatabase,
  setupE2eTestDatabase,
  teardownE2eTestDatabase,
} from "@/common/test/test-database"
import { createOrganizationWithAgent } from "@/domains/organizations/organization.factory"
import { ProjectRepository } from "@/domains/projects/project.repository"
import { createRunWithCsvDataset } from "./e2e-tests/csv-dataset.helpers"
import type { EvaluationExtractionRunSummary } from "./evaluation-extraction-run.entity"
import { EVALUATION_EXTRACTION_RUN_BATCH_SERVICE } from "./evaluation-extraction-run-batch.interface"
import { EvaluationExtractionRunsService } from "./evaluation-extraction-runs.service"
import { evaluationExtractionRunRecordFactory } from "./records/evaluation-extraction-run-record.factory"

describe("EvaluationExtractionRunsService", () => {
  let service: EvaluationExtractionRunsService
  let setup: Awaited<ReturnType<typeof setupE2eTestDatabase>>
  let repositories: AllRepositories

  beforeAll(async () => {
    setup = await setupE2eTestDatabase({
      providers: [
        EvaluationExtractionRunsService,
        ProjectRepository,
        { provide: EVALUATION_EXTRACTION_RUN_BATCH_SERVICE, useValue: {} },
      ],
    })
    repositories = setup.getAllRepositories()
    service = setup.module.get(EvaluationExtractionRunsService)
  })

  afterAll(async () => {
    await teardownE2eTestDatabase(setup)
  })

  beforeEach(async () => {
    await clearTestDatabase(setup.dataSource)
  })

  /** A running run of a project, with one running record, and its scope. */
  const seedRunningRun = async () => {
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
    const runningSummary: EvaluationExtractionRunSummary = {
      total: 1,
      perfectMatches: 0,
      mismatches: 0,
      errors: 0,
      running: 1,
    }
    await repositories.evaluationExtractionRunRepository.update(run.id, {
      status: "running",
      summary: runningSummary,
    })
    const runRecord = await repositories.evaluationExtractionRunRecordRepository.save(
      evaluationExtractionRunRecordFactory
        .transient({
          organization,
          project,
          evaluationExtractionRun: run,
          evaluationExtractionDatasetRecord: datasetRecords[0]!,
        })
        .build({ status: "running" }),
    )
    const runningRun = await repositories.evaluationExtractionRunRepository.findOneOrFail({
      where: { id: run.id },
      relations: { agentSettings: true },
    })
    const connectScope: RequiredConnectScope = {
      organizationId: organization.id,
      projectId: project.id,
    }
    return { run: runningRun, runRecord, connectScope }
  }

  const storedRunOf = (runId: string) =>
    repositories.evaluationExtractionRunRepository.findOneByOrFail({ id: runId })

  describe("markRunCancelled", () => {
    it("cancels a running run and its running records", async () => {
      const { run, runRecord, connectScope } = await seedRunningRun()

      const cancelledRun = await service.markRunCancelled({
        connectScope,
        evaluationExtractionRun: run,
      })

      expect(cancelledRun.status).toBe("cancelled")
      expect((await storedRunOf(run.id)).status).toBe("cancelled")
      const storedRecord =
        await repositories.evaluationExtractionRunRecordRepository.findOneByOrFail({
          id: runRecord.id,
        })
      expect(storedRecord.status).toBe("cancelled")
    })

    it("refuses a run that is no longer cancellable", async () => {
      const { run, connectScope } = await seedRunningRun()
      await repositories.evaluationExtractionRunRepository.update(run.id, { status: "completed" })
      const completedRun = await storedRunOf(run.id)

      await expect(
        service.markRunCancelled({ connectScope, evaluationExtractionRun: completedRun }),
      ).rejects.toThrow(UnprocessableEntityException)
      expect((await storedRunOf(run.id)).status).toBe("completed")
    })

    it("keeps a run that completed since it was loaded, with its final summary", async () => {
      // A series cancel passes the runs it loaded at the start of the request, and cancels them
      // one after another: a run may complete in between.
      const { run: staleRun, connectScope } = await seedRunningRun()
      const finalSummary: EvaluationExtractionRunSummary = {
        total: 1,
        perfectMatches: 1,
        mismatches: 0,
        errors: 0,
        running: 0,
      }
      await repositories.evaluationExtractionRunRepository.update(staleRun.id, {
        status: "completed",
        summary: finalSummary,
      })
      expect(staleRun.status).toBe("running")

      const answeredRun = await service.markRunCancelled({
        connectScope,
        evaluationExtractionRun: staleRun,
      })

      // As for a conversation run: the run as it is now, which the cancel did not touch.
      expect(answeredRun.status).toBe("completed")
      expect(answeredRun.summary).toEqual(finalSummary)
      const storedRun = await storedRunOf(staleRun.id)
      expect(storedRun.status).toBe("completed")
      expect(storedRun.summary).toEqual(finalSummary)
    })
  })
})
