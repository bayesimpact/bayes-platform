import { InjectQueue } from "@nestjs/bullmq"
import { Injectable, Logger } from "@nestjs/common"
import type { Queue } from "bullmq"
import {
  EVALUATION_EXTRACTION_RUN_EXECUTE_QUEUE_NAME,
  EVALUATION_EXTRACTION_RUN_JOB_NAME,
  EVALUATION_EXTRACTION_RUN_QUEUE_NAME,
  EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME,
} from "./evaluation-extraction-run.constants"
import type {
  ExecuteEvaluationExtractionRunJobPayload,
  ProcessEvaluationExtractionRunRecordJobPayload,
} from "./evaluation-extraction-run.types"

@Injectable()
export class BullMqEvaluationExtractionRunBatchService {
  private readonly logger = new Logger(BullMqEvaluationExtractionRunBatchService.name)

  constructor(
    @InjectQueue(EVALUATION_EXTRACTION_RUN_EXECUTE_QUEUE_NAME)
    private readonly executeQueue: Queue<ExecuteEvaluationExtractionRunJobPayload>,
    @InjectQueue(EVALUATION_EXTRACTION_RUN_QUEUE_NAME)
    private readonly recordQueue: Queue<ProcessEvaluationExtractionRunRecordJobPayload>,
  ) {}

  async enqueueExecuteRun(payload: ExecuteEvaluationExtractionRunJobPayload): Promise<void> {
    this.logger.log(
      `Enqueuing execute run job (evaluationExtractionRunId=${payload.evaluationExtractionRunId})`,
    )
    await this.executeQueue.add(EVALUATION_EXTRACTION_RUN_JOB_NAME, payload, {
      jobId: `execute-run-${payload.evaluationExtractionRunId}`,
    })
  }

  async removePendingExecuteRun(evaluationExtractionRunId: string): Promise<void> {
    const job = await this.executeQueue.getJob(`execute-run-${evaluationExtractionRunId}`)
    if (!job) return

    const state = await job.getState()
    if (state === "active") {
      // The starter re-checks the run status before fanning out, so an active
      // job sees the cancellation and skips on its own.
      this.logger.log(
        `Execute job for run "${evaluationExtractionRunId}" is active — relying on the starter's status guard`,
      )
      return
    }

    try {
      await job.remove()
    } catch (error) {
      this.logger.warn(
        `Failed to remove execute job for run "${evaluationExtractionRunId}" (state=${state}): ${error instanceof Error ? error.message : error}`,
      )
    }
  }

  async enqueueRunRecords(
    payloads: ProcessEvaluationExtractionRunRecordJobPayload[],
  ): Promise<void> {
    if (payloads.length === 0) return
    this.logger.log(
      `Enqueuing ${payloads.length} evaluation run record jobs (evaluationExtractionRunId=${payloads[0]?.evaluationExtractionRun.id})`,
    )
    await this.recordQueue.addBulk(
      payloads.map((payload) => ({
        name: EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME,
        data: payload,
        opts: { jobId: payload.runRecordId },
      })),
    )
  }

  async retryRunRecords(payloads: ProcessEvaluationExtractionRunRecordJobPayload[]): Promise<void> {
    await Promise.all(
      payloads.map(async (payload) => {
        const job = await this.recordQueue.getJob(payload.runRecordId)
        if (!job) {
          await this.recordQueue.add(EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME, payload, {
            jobId: payload.runRecordId,
          })
          return
        }
        const state = await job.getState()
        if (state === "failed") {
          await job.retry()
        }
      }),
    )
  }

  async removePendingRunRecords(runRecordIds: string[]): Promise<void> {
    await Promise.all(
      runRecordIds.map(async (runRecordId) => {
        const job = await this.recordQueue.getJob(runRecordId)
        if (!job) return

        const state = await job.getState()
        if (state === "active") {
          this.logger.log(
            `Job Evaluation Run Record with id "${runRecordId}" is active — relying on cooperative cancel in processor`,
          )
          return
        }

        try {
          await job.remove()
        } catch (error) {
          this.logger.warn(
            `Failed to remove job Evaluation Run Record with id "${runRecordId}" (state=${state}): ${error instanceof Error ? error.message : error}`,
          )
        }
      }),
    )
  }
}
