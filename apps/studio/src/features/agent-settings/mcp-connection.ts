import type { McpServerInspectionOutputDto } from "@bayes-platform/studio-contracts"

/** What the Studio knows of a server's connection, from the last inspection a person asked for. */
export type McpServerConnection =
  /** Not asked yet. */
  | { state: "unknown" }
  /** The first inspection is on its way: nothing to show yet. */
  | { state: "checking" }
  | { state: "checked"; inspection: McpServerInspectionOutputDto; isRefreshing: boolean }
  /** The platform itself could not run the inspection. */
  | { state: "unavailable" }

/** The connection a query of an inspection stands for. */
export function connectionOf(query: {
  data: McpServerInspectionOutputDto | undefined
  isFetching: boolean
  isError: boolean
}): McpServerConnection {
  if (query.data)
    return { state: "checked", inspection: query.data, isRefreshing: query.isFetching }
  if (query.isFetching) return { state: "checking" }
  return query.isError ? { state: "unavailable" } : { state: "unknown" }
}

/** A description this long is cut in the list of tools, and opens in full. */
const LONG_DESCRIPTION_LENGTH = 160

/** Whether the description of a tool is long enough to be cut in the list. */
export const isLongDescription = (description: string): boolean =>
  description.length > LONG_DESCRIPTION_LENGTH || description.split("\n").length > 2
