import { HeaderActions } from "@bayes-platform/app-ui/compositions/HeaderActions"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import type { ReactNode } from "react"
import { HeaderCenter } from "@/components/shared/HeaderCenter"
import { useVersionHistory } from "@/features/agent-versions"
import type { StudioAgent } from "@/features/agents"
import { PlaygroundTag, PlaygroundVersionSelect } from "@/features/conversation"
import { AgentHeaderActions } from "@/routes/-components/AgentHeaderActions"
import { AgentSettings } from "@/routes/-components/AgentSettings"

export type ExtractionPlaygroundProps = {
  agent: StudioAgent
  agentParams: AgentParamsDto
  /**
   * Whether the page starts extractions: it then offers the version of the agent's settings
   * they run with, as the message box of a conversation does.
   */
  isStartingRuns?: boolean
  /** The page of the playground: a new extraction, a run, the setup or the run of a CSV file. */
  children: ReactNode
}

/**
 * The frame of every page of an extraction agent's playground, as a conversation agent's has it:
 * the page, the agent's settings in a panel beside it, and their button with the agent's menu
 * at the end of the top bar. The tag that names the playground sits in the middle of the bar.
 */
export function ExtractionPlayground({
  agent,
  agentParams,
  isStartingRuns = false,
  children,
}: ExtractionPlaygroundProps) {
  const versionHistory = useVersionHistory()
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        {/* No message box to wear the playground's tag: the bar does, in its middle. */}
        <HeaderCenter>
          <PlaygroundTag placement="inline" />
        </HeaderCenter>
        <HeaderActions>
          {isStartingRuns ? (
            <PlaygroundVersionSelect
              agent={agentParams}
              isForExtractions
              onShowHistory={() => versionHistory.show()}
            />
          ) : null}
          <AgentHeaderActions agent={agent} />
        </HeaderActions>
        {children}
      </div>
      <AgentSettings agent={agent} agentParams={agentParams} />
    </div>
  )
}
