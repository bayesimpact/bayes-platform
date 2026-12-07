import { useTranslation } from "react-i18next"
import { useNavigate, useOutlet } from "react-router-dom"
import { Grid, GridContent, GridHeader } from "@/common/components/grid/Grid"
import { selectCurrentAgentData } from "@/common/features/agents/agents.selectors"
import { getAgentIcon } from "@/common/features/agents/components/AgentIcon"
import { selectCanReviewConversationsOfAgent } from "@/common/features/me/me.selectors"
import { selectCurrentOrganizationId } from "@/common/features/organizations/organizations.selectors"
import { selectCurrentProjectData } from "@/common/features/projects/projects.selectors"
import { useAbility } from "@/common/hooks/use-ability"
import { useFeatureFlags } from "@/common/hooks/use-feature-flags"
import { useGetProjectRoute } from "@/common/hooks/use-get-path"
import { useCurrentId, useValue } from "@/common/hooks/use-value"
import { useAppSelector } from "@/common/store/hooks"
import { AgentProductionBar } from "../agent-settings/components/AgentProductionBar"
import { AgentActions } from "./AgentActions"
import { AgentAnalyticsCard } from "./AgentAnalyticsCard"
import { AgentEvaluationCard, AgentProductionAppCard } from "./AgentExternalAppCard"
import { AgentMembersCard } from "./AgentMembersCard"
import { FeedbackButton } from "./FeedbackButton"
import { OpenPlaygroundBar } from "./OpenPlaygroundBar"

/**
 * The page of an agent: its name, the link to the playground, where people chat with it or run
 * extractions, and its cards. A nested route replaces this view entirely.
 */
export function AgentOverview() {
  const outlet = useOutlet()
  if (outlet) return outlet
  return <WithData />
}

function WithData() {
  const { t } = useTranslation()
  const agent = useValue(selectCurrentAgentData)
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const project = useValue(selectCurrentProjectData)
  const projectId = project.id
  const { hasFeature } = useFeatureFlags(project)
  const navigate = useNavigate()
  const projectRoute = useGetProjectRoute()

  const handleBack = () => navigate(projectRoute)

  const Icon = getAgentIcon(agent.type)

  const { abilities } = useAbility()
  const canManageAgent = abilities.canManageAgent({ agentId: agent.id })

  const isConversationAgent = agent.type === "conversation"
  const showAgentAnalytics =
    canManageAgent && isConversationAgent && hasFeature("project-analytics")
  // Feedback is given on the messages of a conversation: an extraction agent has none.
  const showFeedback = canManageAgent && isConversationAgent

  // Safety review is granted agent by agent, so its menu entry shows even without an agent role.
  const canReviewConversations = useAppSelector(selectCanReviewConversationsOfAgent(agent.id))
  const showAgentActions = canManageAgent || canReviewConversations

  const canOpenEvaluation = abilities.canAccessEvaluation({ projectId })
  // The app only lists published agents: a fresh copy appears there once published.
  const isPublished = agent.currentRevision !== undefined

  const cardCount =
    (showAgentAnalytics ? 1 : 0) +
    (showFeedback ? 1 : 0) +
    (canManageAgent ? 1 : 0) + // Members
    (canOpenEvaluation ? 1 : 0) +
    (isPublished ? 1 : 0) // App (production)
  // Three cards a row at most: beyond that they wrap to a second row, and the grid stretches
  // the last one to fill it. Five in one row left no room for their text.
  const columnCount = Math.max(1, Math.min(cardCount, 3)) as 1 | 2 | 3
  return (
    <Grid cols={columnCount}>
      <GridHeader
        onBack={handleBack}
        title={agent.name}
        description={
          <>
            <div className="capitalize-first">{t(`agent:create.typeDialog.${agent.type}`)}</div>
            <Icon />
          </>
        }
        action={
          showAgentActions ? <AgentActions agent={agent} organizationId={organizationId} /> : null
        }
      />

      <OpenPlaygroundBar organizationId={organizationId} projectId={projectId} agentId={agent.id} />

      <AgentProductionBar agent={agent} />

      <GridContent>
        {showAgentAnalytics && (
          <AgentAnalyticsCard
            agentId={agent.id}
            organizationId={organizationId}
            projectId={projectId}
          />
        )}

        {showFeedback && (
          <FeedbackButton
            agentId={agent.id}
            organizationId={organizationId}
            projectId={projectId}
          />
        )}

        {agent.currentRevision && (
          <AgentProductionAppCard
            agentId={agent.id}
            productionRevision={agent.currentRevision.number}
            organizationId={organizationId}
            projectId={projectId}
          />
        )}

        {canOpenEvaluation && (
          <AgentEvaluationCard
            agentType={agent.type}
            organizationId={organizationId}
            projectId={projectId}
          />
        )}

        {canManageAgent && (
          <AgentMembersCard
            agentId={agent.id}
            organizationId={organizationId}
            projectId={projectId}
          />
        )}
      </GridContent>
    </Grid>
  )
}
