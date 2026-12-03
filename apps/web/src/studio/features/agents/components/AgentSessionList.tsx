import { Button } from "@bayes-platform/ui/shad/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@bayes-platform/ui/shad/dialog"
import { cn } from "@bayes-platform/ui/utils"
import { PlusCircleIcon } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate, useOutlet } from "react-router-dom"
import { Grid, GridCard, GridContent, GridHeader } from "@/common/components/grid/Grid"
import { selectCurrentConversationAgentSessionsData } from "@/common/features/agents/agent-sessions/conversation/conversation-agent-sessions.selectors"
import type {
  ExtractionAgentSessionSummary,
  ExtractionAgentSessions,
} from "@/common/features/agents/agent-sessions/extraction/extraction-agent-sessions.models"
import { selectCurrentExtractionAgentSessionsData } from "@/common/features/agents/agent-sessions/extraction/extraction-agent-sessions.selectors"
import {
  selectCurrentAgentData,
  selectCurrentAgentId,
} from "@/common/features/agents/agents.selectors"
import { AgentSessionItem } from "@/common/features/agents/components/AgentSessionItem"
import {
  CsvExtractionSessionItem,
  ExtractionSessionItem,
} from "@/common/features/agents/components/ExtractionAgentSessionItem"
import type { AgentCsvExtractionRun } from "@/common/features/agents/csv-extraction-runs/agent-csv-extraction-runs.models"
import { selectCurrentOrganizationId } from "@/common/features/organizations/organizations.selectors"
import { selectCurrentProjectId } from "@/common/features/projects/projects.selectors"
import { useAbility } from "@/common/hooks/use-ability"
import { useGetProjectRoute } from "@/common/hooks/use-get-path"
import { useCurrentId, useValue } from "@/common/hooks/use-value"
import { CurrentAgentRevisionBadge } from "@/studio/features/agents/agent-settings/components/CurrentAgentRevisionBadge"
import { StudioRoutes } from "@/studio/routes/helpers"
import { AgentProductionBar } from "../agent-settings/components/AgentProductionBar"
import { AgentActions } from "./AgentActions"
import { AgentEvaluationCard, AgentProductionAppCard } from "./AgentExternalAppCard"
import { AgentMembersCard } from "./AgentMembersCard"
import { AgentSessionListHeader } from "./AgentSessionListHeader"
import { OpenPlaygroundBar } from "./OpenPlaygroundBar"

/** Agent view for a conversation agent. A nested route replaces this list entirely. */
export function ConversationAgentSessionList() {
  const agent = useValue(selectCurrentAgentData)
  const agentSessions = useValue(selectCurrentConversationAgentSessionsData)
  const outlet = useOutlet()
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const projectId = useCurrentId(selectCurrentProjectId)

  if (outlet) return outlet
  return (
    <>
      <AgentSessionListHeader
        agent={agent}
        withBorderBottom={agentSessions.length > 0}
        backTo={outlet ? "agent" : "project"}
        organizationId={organizationId}
        projectId={projectId}
      />

      <Grid cols={3}>
        <GridContent>
          {agentSessions.map((session) => (
            <AgentSessionItem
              key={session.id}
              organizationId={organizationId}
              projectId={projectId}
              agentSession={session}
              agentId={agent.id}
              agentType={agent.type}
            />
          ))}
        </GridContent>
      </Grid>
    </>
  )
}

/** Agent view for an extraction agent. A nested extraction run route replaces it entirely. */
export function ExtractionAgentSessionList() {
  const agent = useValue(selectCurrentAgentData)
  const agentSessions = useValue(selectCurrentExtractionAgentSessionsData)
  const outlet = useOutlet()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const projectRoute = useGetProjectRoute()
  const organizationId = useCurrentId(selectCurrentOrganizationId)

  const { abilities } = useAbility()
  const canManageAgent = abilities.canManageAgent({ agentId: agent.id })
  const canOpenEvaluation = abilities.canAccessEvaluation({ projectId: agent.projectId })

  // The app only lists published agents: a fresh copy appears there once published.
  const isPublished = agent.currentRevision !== undefined
  // Three cards a row at most: beyond that they wrap to a second row.
  const cardCount =
    1 + (isPublished ? 1 : 0) + (canOpenEvaluation ? 1 : 0) + (canManageAgent ? 1 : 0)

  const handleBack = () => navigate(projectRoute)

  if (outlet) return outlet
  return (
    <Grid cols={Math.min(cardCount, 3) as 1 | 2 | 3}>
      <GridHeader
        onBack={handleBack}
        title={t("extractionAgentSession:playground.title")}
        description={t("extractionAgentSession:playground.description")}
        action={<AgentActions agent={agent} organizationId={organizationId} />}
      />

      <OpenPlaygroundBar
        organizationId={organizationId}
        projectId={agent.projectId}
        agentId={agent.id}
      />

      <AgentProductionBar agent={agent} />

      <GridContent>
        <GridCard className="bg-muted/35">
          <GridCard.Body>
            <GridCard.Title>{t("extractionAgentSession:create.title")}</GridCard.Title>
            <GridCard.Description>
              {t("extractionAgentSession:create.description")}
            </GridCard.Description>
            <div className="flex items-center gap-2">
              <History agentSessions={agentSessions} />
              <ExtractionButton />
            </div>
          </GridCard.Body>
        </GridCard>

        {agent.currentRevision && (
          <AgentProductionAppCard
            agentId={agent.id}
            productionRevision={agent.currentRevision.number}
            organizationId={organizationId}
            projectId={agent.projectId}
          />
        )}

        {canOpenEvaluation && (
          <AgentEvaluationCard
            agentType={agent.type}
            organizationId={organizationId}
            projectId={agent.projectId}
          />
        )}

        {canManageAgent && (
          <AgentMembersCard
            agentId={agent.id}
            organizationId={organizationId}
            projectId={agent.projectId}
          />
        )}
      </GridContent>
    </Grid>
  )
}

function ExtractionButton() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const projectId = useCurrentId(selectCurrentProjectId)
  const agentId = useCurrentId(selectCurrentAgentId)

  const handleClick = () => {
    navigate(StudioRoutes.agentExtraction.build({ organizationId, projectId, agentId }))
  }
  return (
    <Button size="lg" className="text-base" onClick={handleClick}>
      {t("actions:run")}
      <PlusCircleIcon className="ml-2 size-5" />
    </Button>
  )
}

type MergedExtractionSession =
  | { kind: "session"; session: ExtractionAgentSessionSummary }
  | { kind: "csv"; session: AgentCsvExtractionRun }

export function mergeExtractionSessions({
  csvSessions,
  others,
}: ExtractionAgentSessions): MergedExtractionSession[] {
  const merged: MergedExtractionSession[] = [
    ...others.map((session) => ({ kind: "session" as const, session })),
    ...csvSessions.map((session) => ({ kind: "csv" as const, session })),
  ]
  return merged.sort((first, second) => second.session.updatedAt - first.session.updatedAt)
}

function History({ agentSessions }: { agentSessions: ExtractionAgentSessions }) {
  const [open, setOpen] = useState(false)
  const { t } = useTranslation()
  const items = mergeExtractionSessions(agentSessions)
  if (items.length === 0) return null
  return (
    <Dialog modal open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" variant="outline">
          {t("extractionAgentSession:history.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="min-w-fit max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>{t("extractionAgentSession:history.title")}</DialogTitle>
          <DialogDescription>{t("extractionAgentSession:history.description")}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 max-h-[60vh] overflow-y-auto">
          <Grid cols={0}>
            {items.map((item, index) => {
              const itemClassName = cn("px-0", index !== items.length - 1 && "border-b")
              return item.kind === "csv" ? (
                <CsvExtractionSessionItem
                  className={itemClassName}
                  key={item.session.id}
                  agentSession={item.session}
                  renderRevisionBadge={(revision) => (
                    <CurrentAgentRevisionBadge
                      revision={revision}
                      tooltipKey="runRevisionTooltip"
                    />
                  )}
                />
              ) : (
                <ExtractionSessionItem
                  className={itemClassName}
                  key={item.session.id}
                  agentSession={item.session}
                  renderRevisionBadge={(revision) => (
                    <CurrentAgentRevisionBadge
                      revision={revision}
                      tooltipKey="runRevisionTooltip"
                    />
                  )}
                />
              )
            })}
          </Grid>
        </div>
      </DialogContent>
    </Dialog>
  )
}
