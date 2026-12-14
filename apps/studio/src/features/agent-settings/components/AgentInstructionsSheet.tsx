import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@bayes-platform/app-ui/components/sheet"
import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { ScrollTextIcon } from "lucide-react"
import { useState } from "react"
import { agentVersionsQueryOptions } from "@/features/conversation"

export type AgentInstructionsSheetProps = {
  agent: AgentParamsDto
  agentName: string
}

/**
 * A button that shows the instructions of an agent in a sheet, read-only: a person checks what
 * an agent does before they make it a sub-agent. It shows what the orchestrator would call: the
 * version in production, else the newest of the agent's versions.
 */
export function AgentInstructionsSheet({ agent, agentName }: AgentInstructionsSheetProps) {
  const [isOpen, setIsOpen] = useState(false)
  // useQuery: read once the sheet opens, with its own skeleton.
  const versions = useQuery({ ...agentVersionsQueryOptions(agent), enabled: isOpen })
  const shown = versions.data?.find((version) => version.isProduction) ?? versions.data?.[0]
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <ScrollTextIcon aria-hidden />
        <Trans>Instructions</Trans>
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-3xl">
        <SheetHeader className="border-b">
          <SheetTitle>{agentName}</SheetTitle>
          <SheetDescription>
            <Trans>Instructions</Trans>
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto">
          {shown ? (
            // As in the editor: the text as it was written, in a monospace font.
            <pre className="p-6 font-mono text-sm whitespace-pre-wrap">{shown.instructions}</pre>
          ) : versions.isPending ? (
            <div aria-busy="true" className="flex flex-col gap-3 p-6">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : (
            <p role="alert" className="p-6 text-sm text-muted-foreground">
              <Trans>The settings of this agent could not load.</Trans>
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
