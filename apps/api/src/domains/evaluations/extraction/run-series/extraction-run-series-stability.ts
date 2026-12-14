export type ExtractionRunRecordLike = {
  evaluationExtractionDatasetRecordId: string
  status: "match" | "mismatch" | "error" | "running" | "cancelled"
  comparison: Record<string, { agentValue: unknown }> | null
}

export type ExtractionStabilityRow = {
  key: string
  evaluationExtractionDatasetRecordId: string
  results: { runId: string; position: number; status: ExtractionRunRecordLike["status"] | null }[]
  perfectMatches: number
  varyingFields: string[]
  errors: number
  isStable: boolean | null
}

export type ExtractionStability = {
  stableRecords: number | null
  totalRecords: number
  rows: ExtractionStabilityRow[]
}

type StabilityRun = { runId: string; position: number; records: ExtractionRunRecordLike[] }

export function extractionStabilityOf(input: {
  datasetRecordIds: string[]
  scoredKeys: string[]
  runs: StabilityRun[]
}): ExtractionStability {
  const { datasetRecordIds, scoredKeys, runs } = input
  const hasSeveralRuns = runs.length >= 2

  const recordsById = new Map<string, Map<string, ExtractionRunRecordLike>>()
  for (const run of runs) {
    for (const record of run.records) {
      const id = record.evaluationExtractionDatasetRecordId
      const byRunId = recordsById.get(id) ?? new Map<string, ExtractionRunRecordLike>()
      byRunId.set(run.runId, record)
      recordsById.set(id, byRunId)
    }
  }

  const rows = [...recordsById.entries()].map(([id, byRunId]): ExtractionStabilityRow => {
    const results = runs.map((run) => ({
      runId: run.runId,
      position: run.position,
      status: byRunId.get(run.runId)?.status ?? null,
    }))
    const errors = results.filter((result) => result.status === "error").length
    const perfectMatches = results.filter((result) => result.status === "match").length
    const varyingFields = scoredKeys.filter((fieldKey) => {
      const values = new Set(
        runs.flatMap((run) => {
          const record = byRunId.get(run.runId)
          if (!record) return []
          const field = record.comparison?.[fieldKey]
          return [field ? JSON.stringify(field.agentValue) : MISSING_VALUE]
        }),
      )
      return values.size > 1
    })
    const everyRunSettled = results.every(
      (result) => result.status === "match" || result.status === "mismatch",
    )
    return {
      key: id,
      evaluationExtractionDatasetRecordId: id,
      results,
      perfectMatches,
      varyingFields,
      errors,
      isStable: hasSeveralRuns ? everyRunSettled && varyingFields.length === 0 : null,
    }
  })

  const datasetIndexOf = new Map(datasetRecordIds.map((id, index) => [id, index]))
  const indexOf = (row: ExtractionStabilityRow): number =>
    datasetIndexOf.get(row.key) ?? datasetRecordIds.length
  const runCount = Math.max(runs.length, 1)
  rows.sort(
    (first, second) =>
      second.errors - first.errors ||
      first.perfectMatches / runCount - second.perfectMatches / runCount ||
      second.varyingFields.length - first.varyingFields.length ||
      indexOf(first) - indexOf(second),
  )

  return {
    stableRecords: hasSeveralRuns ? rows.filter((row) => row.isStable).length : null,
    totalRecords: rows.length,
    rows,
  }
}

const MISSING_VALUE = "\u0000missing"
