import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { useState } from "react"
import { isLongDescription } from "../mcp-connection"

export type McpServerToolItemProps = {
  tool: { name: string; description: string | null }
}

/**
 * One tool of an MCP server. A long description is cut at two lines so the list stays easy to
 * scan, and opens in full: it is what the model reads to decide when to call the tool.
 */
export function McpServerToolItem({ tool }: McpServerToolItemProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  return (
    <li className="flex flex-col gap-1 rounded-md border px-3 py-2">
      <p className="font-mono text-sm font-medium">{tool.name}</p>
      {tool.description ? (
        <p
          className={cn(
            "text-sm text-muted-foreground",
            isExpanded ? "text-pretty whitespace-pre-line" : "line-clamp-2",
          )}
        >
          {tool.description}
        </p>
      ) : null}
      {tool.description && isLongDescription(tool.description) ? (
        <Button
          type="button"
          variant="link"
          size="xs"
          className="self-start px-0"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? <Trans>Show less</Trans> : <Trans>Show more</Trans>}
        </Button>
      ) : null}
    </li>
  )
}
