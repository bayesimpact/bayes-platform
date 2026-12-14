import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@bayes-platform/app-ui/components/empty"
import { RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, useNow } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto, AgentTypeDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { MessageSquareWarningIcon } from "lucide-react"
import { AgentPageHeader } from "@/components/shared/AgentPageHeader"
import { PageContainer } from "@/components/shared/PageContainer"
import { SaveAsTestCase } from "@/features/test-cases"
import { agentFeedbackQueryOptions } from "../api/queries"
import {
  countFeedbackByRating,
  type FeedbackRating,
  groupFeedbackByReply,
  keepFeedbackRating,
} from "../feedback-list"
import { FeedbackRatingFilter } from "./FeedbackRatingFilter"
import { FeedbackReplyCard } from "./FeedbackReplyCard"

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
  /** The feedback the person kept, as the URL holds it: all of it while `undefined`. */
  rating: FeedbackRating | undefined
  onRatingChange: (rating: FeedbackRating | undefined) => void
}

/**
 * The feedback people left on the replies of an agent, with what the Studio of apps/web lists:
 * a card per reply, with what each person said of it. The person keeps all of it, the reported
 * problems or the good answers. A reply can be saved as a test case by a person who may read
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
  rating,
  onRatingChange,
}: FeedbackPageProps) {
  const { data: feedbacks } = useSuspenseQuery(agentFeedbackQueryOptions(agent))
  const now = useNow(RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, true)
  const replies = groupFeedbackByReply(keepFeedbackRating(feedbacks, rating))
  return (
    <PageContainer>
      <AgentPageHeader
        title={<Trans comment="The page of the feedback on an agent's replies">Feedback</Trans>}
        agent={agent}
        agentName={agentName}
        agentType={agentType}
      />
      {feedbacks.length > 0 ? (
        <FeedbackRatingFilter
          rating={rating}
          counts={countFeedbackByRating(feedbacks)}
          onRatingChange={onRatingChange}
        />
      ) : null}
      {replies.length === 0 ? (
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
        <ul className="flex flex-col gap-4">
          {replies.map((reply) => (
            <FeedbackReplyCard
              key={reply.agentMessageId}
              reply={reply}
              now={now}
              canViewTraces={canViewTraces}
              actionsOf={(feedback) =>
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
