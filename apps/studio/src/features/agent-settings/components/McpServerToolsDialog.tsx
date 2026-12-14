import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import type {
  McpServerConnectionErrorCodeDto,
  McpServerOutputDto,
  ProjectParamsDto,
} from "@bayes-platform/studio-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { RefreshCwIcon } from "lucide-react"
import { mcpServerInspectionQueryOptions } from "../api/queries"
import { connectionOf } from "../mcp-connection"
import { McpServerConnectionBadge } from "./McpServerConnectionBadge"
import { McpServerToolItem } from "./McpServerToolItem"

export type McpServerToolsDialogProps = {
  project: ProjectParamsDto
  server: McpServerOutputDto
  onClose: () => void
}

/** Why a connection failed, in a sentence for the person. `{status}` is the server's HTTP status. */
const ERROR_MESSAGES = {
  unauthorized: msg`The server refused the credentials (401). Check the API key or the headers.`,
  forbidden: msg`The server refused access (403). The credentials are valid but may not use this endpoint.`,
  notFound: msg`No MCP server answers at this URL ({status}). Check the path.`,
  httpError: msg`The server answered with an error ({status}).`,
  unreachable: msg`The server cannot be reached. Check the address, and that the server is running.`,
  timeout: msg`The server did not answer in time.`,
  notMcp: msg`This URL answers, but not with the MCP protocol.`,
  urlNotAllowed: msg`This URL is not allowed. Use a public https address.`,
  unknown: msg`The connection failed.`,
} satisfies Record<McpServerConnectionErrorCodeDto, MessageDescriptor>

/**
 * What an MCP server provides: its tools when it answers, the reason when it does not. It
 * connects to the server when it opens, and again when the person asks. Nothing is changed here.
 */
export function McpServerToolsDialog({ project, server, onClose }: McpServerToolsDialogProps) {
  const { i18n } = useLingui()
  // useQuery: the dialog shows while the server is asked, with the state of its connection.
  const inspection = useQuery(mcpServerInspectionQueryOptions(project, server.id))
  const connection = connectionOf(inspection)
  const name = server.name
  const checked = connection.state === "checked" ? connection.inspection : null
  const tools = checked?.status === "connected" ? checked.tools : null
  const error = checked?.error ?? null
  const count = tools?.length ?? 0
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            <Trans>Tools of {name}</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>What this server provides to the agents it is enabled on.</Trans>
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <McpServerConnectionBadge connection={connection} authStatus={server.authStatus} />
            {tools ? (
              <span className="text-sm text-muted-foreground">
                <Plural value={count} one="# tool" other="# tools" />
              </span>
            ) : null}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={inspection.isFetching}
            onClick={() => void inspection.refetch()}
          >
            <RefreshCwIcon aria-hidden />
            <Trans comment="Connects to an MCP server again to read its tools">Refresh</Trans>
          </Button>
        </div>
        {error ? (
          <div role="alert">
            <p className="text-sm text-destructive">
              {i18n._({ ...ERROR_MESSAGES[error.code], values: { status: error.httpStatus } })}
            </p>
            <p className="mt-1 line-clamp-2 font-mono text-xs break-all text-muted-foreground">
              {error.detail}
            </p>
          </div>
        ) : null}
        {tools && tools.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            <Trans>This server answers, but exposes no tools.</Trans>
          </p>
        ) : null}
        {tools && tools.length > 0 ? (
          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
            {tools.map((tool) => (
              <McpServerToolItem key={tool.name} tool={tool} />
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
