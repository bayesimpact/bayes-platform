import { Injectable } from "@nestjs/common"
import type { Repository } from "typeorm"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import { AgentCsvExtractionRunRecord } from "./agent-csv-extraction-run-record.entity"

/** A page of a run's records, narrowed and sorted as the person asked. */
export type RunRecordsPageQuery = {
  runId: string
  /** Counts from 0. */
  page: number
  limit: number
  /**
   * The text each column must hold, whatever its case: `status`, `errorDetails`, a column of the
   * CSV file (`input_<column>`) or a field the agent returned (`agent_<field>`). A key that names
   * none of these is ignored.
   */
  columnFilters?: Record<string, string>
  /** The same keys, and `rowIndex`: the order of the file without it. */
  sortBy?: string
  sortOrder?: "asc" | "desc"
}

/** A key of the CSV file or of the agent's output, which the query names in its SQL. */
const SAFE_KEY_PATTERN = /^[\w-]{1,64}$/

/** The text a column holds anywhere, its `%`, `_` and `\` taken as themselves. */
const containing = (text: string): string => `%${text.replace(/[\\%_]/g, "\\$&")}%`

@Injectable()
export class AgentCsvExtractionRunRecordRepository {
  constructor(private readonly transactionService: TransactionService) {}

  /** A page of a run's records, with how many the filters keep in all. */
  async findPageOfRun(
    connectScope: RequiredConnectScope,
    { runId, page, limit, columnFilters, sortBy, sortOrder }: RunRecordsPageQuery,
  ): Promise<{ records: AgentCsvExtractionRunRecord[]; total: number }> {
    const alias = "agentCsvExtractionRunRecord"
    const query = this.connectRepo()
      .newQueryBuilderWithConnectScope(connectScope)
      .andWhere(`${alias}.agentCsvExtractionRunId = :runId`, { runId })

    for (const [index, [columnId, filterValue]] of Object.entries(columnFilters ?? {}).entries()) {
      if (!filterValue) continue
      const parameter = `columnFilter${index}`
      const value = { [parameter]: containing(filterValue) }
      if (columnId === "status") {
        query.andWhere(`${alias}.status ILIKE :${parameter}`, value)
      } else if (columnId === "errorDetails") {
        query.andWhere(`${alias}.error_details ILIKE :${parameter}`, value)
      } else if (columnId.startsWith("input_") && SAFE_KEY_PATTERN.test(columnId.slice(6))) {
        query.andWhere(`${alias}.input_data ->> '${columnId.slice(6)}' ILIKE :${parameter}`, value)
      } else if (columnId.startsWith("agent_") && SAFE_KEY_PATTERN.test(columnId.slice(6))) {
        query.andWhere(
          `${alias}.agent_raw_output ->> '${columnId.slice(6)}' ILIKE :${parameter}`,
          value,
        )
      }
    }

    // A path inside a JSON column maps to no property of the entity: it is sorted by its alias.
    const sortAlias = "__sort_val"
    const direction = sortOrder === "asc" ? "ASC" : "DESC"
    if (sortBy === "status") {
      query.orderBy(`${alias}.status`, direction)
    } else if (sortBy === "errorDetails") {
      query.orderBy(`${alias}.errorDetails`, direction)
    } else if (sortBy === "rowIndex") {
      query.orderBy(`${alias}.rowIndex`, direction)
    } else if (sortBy?.startsWith("input_") && SAFE_KEY_PATTERN.test(sortBy.slice(6))) {
      query.addSelect(`${alias}.input_data ->> '${sortBy.slice(6)}'`, sortAlias)
      query.orderBy(sortAlias, direction)
    } else if (sortBy?.startsWith("agent_") && SAFE_KEY_PATTERN.test(sortBy.slice(6))) {
      query.addSelect(`${alias}.agent_raw_output ->> '${sortBy.slice(6)}'`, sortAlias)
      query.orderBy(sortAlias, direction)
    } else {
      query.orderBy(`${alias}.rowIndex`, "ASC")
    }

    query.skip(page * limit).take(limit)
    const [records, total] = await query.getManyAndCount()
    return { records, total }
  }

  private connectRepo(): ConnectRepository<AgentCsvExtractionRunRecord> {
    return new ConnectRepository(this.repo(), "agentCsvExtractionRunRecord")
  }

  private repo(): Repository<AgentCsvExtractionRunRecord> {
    return this.transactionService.getManager().getRepository(AgentCsvExtractionRunRecord)
  }
}
