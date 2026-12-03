import {
  type CsvExtractionRecordOutputDto,
  type CsvExtractionRunDetailOutputDto,
  type ExtractionDocumentOutputDto,
  StudioAgentSessionsRoutes,
  StudioCsvExtractionsRoutes,
  StudioExtractionsRoutes,
} from "@bayes-platform/studio-contracts"
import { HttpResponse, http } from "msw"
import { buildCsvExtractionRun, buildExtractionRun } from "../factories/agent-sessions.factory"
import {
  answerFor,
  buildCsvFileColumns,
  buildCsvRecords,
  buildExtractionDocument,
  buildExtractionRunDetail,
  SAMPLE_RESULT,
} from "../factories/extractions.factory"
import type { StudioWorld } from "../factories/studio-world.factory"
import { apiError, mockRoute } from "./mock-route"

/** Where the mocked storage takes the uploads, outside the API. */
const STORAGE_ORIGIN = "https://storage.mock.localhost"

/** A run reads its document for a few seconds, as an agent takes them. */
const READING_TIME_IN_MILLISECONDS = 5000

/** The rows a CSV run does between two polls of its page. */
const ROWS_PER_POLL = 3

/** The most rows a mocked CSV run does. */
const MAX_ROWS = 30

/**
 * The extraction routes on a world: uploads, runs that read their document for a few seconds, CSV
 * runs that advance a few rows per poll. A file whose name holds "fail" fails, to show it, and a
 * CSV file whose name starts with "empty" has no column.
 */
export function extractionHandlers(world: StudioWorld) {
  const presigned = new Map<
    string,
    Pick<ExtractionDocumentOutputDto, "fileName" | "mimeType" | "size">
  >()
  const documentsOf = (agentId: string) => {
    world.extractionDocuments[agentId] ??= []
    return world.extractionDocuments[agentId]
  }
  const findCsvRun = (agentId: string, runId: string) =>
    (world.csvExtractionRuns[agentId] ?? []).find((run) => run.id === runId)

  /** The run of a document reads it for a few seconds, then succeeds, or fails on a "fail" name. */
  const settle = (agentId: string, runId: string) => {
    const detail = world.extractionRunDetails[runId]
    if (!detail || detail.status !== "pending") return
    if (Date.now() - detail.createdAt < READING_TIME_IN_MILLISECONDS) return
    const run = (world.extractionRuns[agentId] ?? []).find((candidate) => candidate.id === runId)
    const fails = run?.documentFileName?.includes("fail") ?? false
    detail.status = fails ? "failed" : "success"
    detail.result = fails ? null : SAMPLE_RESULT
    detail.errorCode = fails ? "EXTRACTION_PROVIDER_ERROR" : null
    detail.errorDetails = fails ? { message: "The model answered 503." } : null
    detail.updatedAt = Date.now()
    if (run) {
      run.status = detail.status
      run.updatedAt = detail.updatedAt
    }
  }

  /** A run's counts, from its rows, as the API keeps them. */
  const summaryOf = (records: CsvExtractionRecordOutputDto[]) => {
    const processed = records.filter((record) => record.status !== "running").length
    const errors = records.filter((record) => record.status === "error").length
    return { total: records.length, processed, errors, running: records.length - processed }
  }

  /** A running CSV run does a few more rows, and ends with its results file. */
  const advance = (run: CsvExtractionRunDetailOutputDto) => {
    if (run.status !== "running" && run.status !== "pending") return
    const records = world.csvRecords[run.id] ?? []
    let remaining = ROWS_PER_POLL
    for (const record of records) {
      if (remaining === 0) break
      if (record.status !== "running") continue
      record.status = "success"
      record.agentRawOutput = answerFor(record.rowIndex)
      remaining -= 1
    }
    run.summary = summaryOf(records)
    const isDone = run.summary.running === 0
    run.status = isDone ? "completed" : "running"
    run.csvExportDocumentId = isDone ? crypto.randomUUID() : null
    run.updatedAt = Date.now()
  }

  return [
    mockRoute(StudioAgentSessionsRoutes.getExtractionRuns, ({ params }) => {
      for (const run of world.extractionRuns[params.agentId] ?? []) settle(params.agentId, run.id)
      return world.extractionRuns[params.agentId] ?? []
    }),
    mockRoute(StudioAgentSessionsRoutes.getCsvExtractionRuns, ({ params }) => {
      const runs = world.csvExtractionRuns[params.agentId] ?? []
      for (const run of runs) advance(run)
      return runs
    }),
    mockRoute(StudioExtractionsRoutes.presignDocument, ({ payload }) => {
      const documentId = crypto.randomUUID()
      presigned.set(documentId, payload.file)
      return { documentId, uploadUrl: `${STORAGE_ORIGIN}/uploads/${documentId}` }
    }),
    // The signed URL of the storage, which no contract describes: it takes the file's bytes.
    http.put(
      `${STORAGE_ORIGIN}/uploads/:documentId`,
      () => new HttpResponse(null, { status: 200 }),
    ),
    mockRoute(StudioExtractionsRoutes.confirmDocument, ({ params, payload }) => {
      const file = presigned.get(payload.documentId)
      if (!file) return apiError(404)
      const document = buildExtractionDocument({
        id: payload.documentId,
        ...file,
        // The agent reads the document's text in its first extraction.
        content: null,
      })
      documentsOf(params.agentId).unshift(document)
      if (file.mimeType === "text/csv") {
        world.csvColumns[document.id] = file.fileName?.startsWith("empty")
          ? []
          : buildCsvFileColumns()
      }
      return document
    }),
    mockRoute(StudioExtractionsRoutes.getMyDocuments, ({ params }) => documentsOf(params.agentId)),
    mockRoute(StudioExtractionsRoutes.deleteMyDocument, ({ params }) => {
      world.extractionDocuments[params.agentId] = documentsOf(params.agentId).filter(
        (document) => document.id !== params.documentId,
      )
      delete world.csvColumns[params.documentId]
      return { success: true }
    }),
    mockRoute(StudioExtractionsRoutes.executeOne, ({ params, payload }) => {
      const document = documentsOf(params.agentId).find(
        (candidate) => candidate.id === payload.documentId,
      )
      if (!document) return apiError(404)
      const run = buildExtractionRun({
        documentId: document.id,
        documentFileName: document.fileName ?? null,
        status: "pending",
        createdAt: Date.now(),
      })
      world.extractionRuns[params.agentId] = [run, ...(world.extractionRuns[params.agentId] ?? [])]
      // The run keeps the revision the playground asked for: without one, the API picks.
      world.extractionRevisions.push(payload.agentSettingsRevision)
      world.extractionRunDetails[run.id] = buildExtractionRunDetail(run, {
        agentRevision: payload.agentSettingsRevision ?? 1,
      })
      return { runId: run.id }
    }),
    mockRoute(StudioExtractionsRoutes.getOne, ({ params }) => {
      settle(params.agentId, params.agentSessionId)
      return world.extractionRunDetails[params.agentSessionId] ?? apiError(404)
    }),
    mockRoute(StudioExtractionsRoutes.deleteOne, ({ params }) => {
      world.extractionRuns[params.agentId] = (world.extractionRuns[params.agentId] ?? []).filter(
        (run) => run.id !== params.agentSessionId,
      )
      return { success: true }
    }),
    mockRoute(StudioCsvExtractionsRoutes.getFileColumns, ({ params }) => {
      const columns = world.csvColumns[params.documentId]
      if (!columns) return apiError(404)
      // A file with no header line has no column, which the API refuses.
      if (columns.length === 0) return apiError(422, "CSV file has no columns")
      return columns
    }),
    mockRoute(StudioCsvExtractionsRoutes.createOne, ({ params, payload }) => {
      const run = buildCsvExtractionRun({
        csvDocumentId: payload.csvDocumentId,
        columnSchema: payload.columnSchema,
        agentRevision: payload.agentSettingsRevision ?? 1,
        status: "pending",
        createdAt: Date.now(),
      })
      world.extractionRevisions.push(payload.agentSettingsRevision)
      world.csvExtractionRuns[params.agentId] = [
        run,
        ...(world.csvExtractionRuns[params.agentId] ?? []),
      ]
      return run
    }),
    mockRoute(StudioCsvExtractionsRoutes.executeOne, ({ params, payload }) => {
      const run = findCsvRun(params.agentId, params.agentCsvExtractionRunId)
      if (!run) return apiError(404)
      const columns = world.csvColumns[run.csvDocumentId] ?? buildCsvFileColumns()
      const count = Math.min(payload.recordLimit ?? MAX_ROWS, MAX_ROWS)
      world.csvRecords[run.id] = buildCsvRecords(columns, count, "running")
      run.status = "running"
      run.summary = { total: count, processed: 0, errors: 0, running: count }
      return run
    }),
    mockRoute(StudioCsvExtractionsRoutes.getOne, ({ params }) => {
      const run = findCsvRun(params.agentId, params.agentCsvExtractionRunId)
      if (!run) return apiError(404)
      advance(run)
      return run
    }),
    mockRoute(StudioCsvExtractionsRoutes.getRecords, ({ params, query }) => {
      const run = findCsvRun(params.agentId, params.agentCsvExtractionRunId)
      if (!run) return apiError(404)
      const { page, limit, sortBy, sortOrder, columnFilters = {} } = query
      // As the API does: each filter keeps the rows whose column holds its text, whatever its case.
      const records = (world.csvRecords[run.id] ?? []).filter((record) =>
        Object.entries(columnFilters).every(([key, text]) => {
          const value = key.startsWith("input_")
            ? record.inputData?.[key.slice(6)]
            : key.startsWith("agent_")
              ? record.agentRawOutput?.[key.slice(6)]
              : key === "status"
                ? record.status
                : key === "errorDetails"
                  ? record.errorDetails
                  : ""
          return String(value ?? "")
            .toLowerCase()
            .includes(text.toLowerCase())
        }),
      )
      if (sortBy === "status") {
        records.sort((first, second) => first.status.localeCompare(second.status))
      }
      if (sortOrder === "desc") records.reverse()
      return {
        records: records.slice(page * limit, (page + 1) * limit),
        total: records.length,
        page,
        limit,
      }
    }),
    mockRoute(StudioCsvExtractionsRoutes.cancelOne, ({ params }) => {
      const run = findCsvRun(params.agentId, params.agentCsvExtractionRunId)
      if (!run) return apiError(404)
      for (const record of world.csvRecords[run.id] ?? []) {
        if (record.status === "running") record.status = "cancelled"
      }
      run.status = "cancelled"
      run.summary = { ...(run.summary ?? { total: 0, processed: 0, errors: 0 }), running: 0 }
      run.csvExportDocumentId = crypto.randomUUID()
      run.updatedAt = Date.now()
      return run
    }),
    mockRoute(StudioCsvExtractionsRoutes.retryOne, ({ params }) => {
      const run = findCsvRun(params.agentId, params.agentCsvExtractionRunId)
      if (!run) return apiError(404)
      for (const record of world.csvRecords[run.id] ?? []) {
        if (record.status === "success") continue
        record.status = "running"
        record.errorDetails = null
      }
      // As the API does, the run's counts start again with the rows it runs again.
      run.summary = summaryOf(world.csvRecords[run.id] ?? [])
      run.status = "running"
      run.updatedAt = Date.now()
      return run
    }),
    mockRoute(StudioCsvExtractionsRoutes.getExportTemporaryUrl, () => ({
      url: `${STORAGE_ORIGIN}/exports/results.csv`,
    })),
    mockRoute(StudioCsvExtractionsRoutes.deleteOne, ({ params }) => {
      world.csvExtractionRuns[params.agentId] = (
        world.csvExtractionRuns[params.agentId] ?? []
      ).filter((run) => run.id !== params.agentCsvExtractionRunId)
      return { success: true }
    }),
  ]
}
