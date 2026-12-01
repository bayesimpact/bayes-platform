import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { MessageSquareWarningIcon } from "lucide-react"
import { AgentPageHeader } from "@/components/shared/AgentPageHeader"
import { PageContainer } from "@/components/shared/PageContainer"
import { SaveAsTestCase } from "@/features/test-cases"
import { agentFeedbackQueryOptions } from "../api/queries"
import { FeedbackItem } from "./FeedbackItem"

export type FeedbackPageProps = {
  agent: AgentParamsDto
  agentName: string
  agentType: AgentTypeDto
  /** The signed-in person: a feedback of theirs is on a conversation they may read. */
  userId: string
  /** Whether the person may read any conversation of the agent, for a safety review. */
  canReviewConversations: boolean
  /** Whether the person may read the traces of the platform's sessions. */
  canViewTraces: boolean
  /** What the person may do on the agent's project. */
  projectPermissions: string[]
}

/**
 * The feedback people left on the replies of an agent, as the Studio of apps/web lists it: each
 * reply with what was said of it. A reply can be saved as a test case by a person who may read
 * the conversation behind it: their own, or any of the agent's for a safety reviewer.
 */
export function FeedbackPage({
  agent,
  agentName,
  agentType,
  userId,
  canReviewConversations,
  canViewTraces,
  projectPermissions,
}: FeedbackPageProps) {
  const { data: feedbacks } = useSuspenseQuery(agentFeedbackQueryOptions(agent))
  return (
    <PageContainer>
      <AgentPageHeader
        title={<Trans comment="The page of the feedback on an agent's replies">Feedback</Trans>}
        agent={agent}
        agentName={agentName}
        agentType={agentType}
      />
      {feedbacks.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageSquareWarningIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>
              <Trans>No feedback yet</Trans>
            </EmptyTitle>
            <EmptyDescription>
              <Trans>No feedback on the agent's messages.</Trans>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y-4 divide-muted">
          {feedbacks.map((feedback) => (
            <FeedbackItem
              key={feedback.id}
              feedback={feedback}
              canViewTraces={canViewTraces}
              actions={
                canReviewConversations || feedback.userId === userId ? (
                  <SaveAsTestCase
                    hasLabel
                    project={agent}
                    projectPermissions={projectPermissions}
                    source={{
                      agentMessageId: feedback.agentMessageId,
                      answer: feedback.agentMessageContent,
                      // A thumb up is no complaint: the first step would start it as a bad answer.
                      feedback: feedback.rating === "negative" ? feedback.content : null,
                    }}
                  />
                ) : null
              }
            />
          ))}
        </ul>
      )}
    </PageContainer>
  )
}
