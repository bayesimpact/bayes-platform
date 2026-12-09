import { Button } from "@bayes-platform/app-ui/components/button"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { ConversationView } from "@bayes-platform/chat"
import type { CampaignSessionParamsDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CheckIcon, EyeIcon } from "lucide-react"
import { useContext, useState } from "react"
import { BackLink } from "@/components/shared/BackLink"
import { HeaderBack } from "@/components/shared/HeaderBack"
import { useCampaignContext } from "@/features/campaign-context"
import { testerSessionsQueryOptions } from "../api/queries"
import { SessionFeedbackPanel } from "./SessionFeedbackPanel"

export type TesterSessionPageProps = {
  sessionParams: CampaignSessionParamsDto
}

/** The tab of the feedback in the side panel. */
const SESSION_FEEDBACK_TAB_ID = "session-feedback"

/**
 * A tester's session: the conversation with the campaign's agent, and the way to end it with their
 * feedback, in a tab of the side panel beside the chat's own (the forms, the resources), which
 * stay open with it. A session whose feedback is given stays readable.
 */
export function TesterSessionPage({ sessionParams }: TesterSessionPageProps) {
  const navigate = useNavigate()
  const context = useCampaignContext(sessionParams)
  const { data: sessions } = useSuspenseQuery(testerSessionsQueryOptions(sessionParams))
  const host = useContext(SidePanelHostContext)
  const [isGivingFeedback, setIsGivingFeedback] = useState(false)
  const session = sessions.find((candidate) => candidate.id === sessionParams.sessionId)
  const canGiveFeedback = session?.feedbackStatus === "pending"
  // Under the host, the feedback can be open behind the chat's tabs (the forms, a resource).
  const isFeedbackInFront =
    isGivingFeedback && (host === null || host.activeTabId === SESSION_FEEDBACK_TAB_ID)
  // The session's button opens the feedback, brings it in front when another tab hides it, and
  // closes it only from the front, so what the tester wrote is never lost from behind a tab.
  const handleFeedbackButton = () => {
    if (isGivingFeedback && !isFeedbackInFront) host?.activate(SESSION_FEEDBACK_TAB_ID)
    else setIsGivingFeedback((current) => !current)
  }
  const conversation = {
    organizationId: sessionParams.organizationId,
    projectId: sessionParams.projectId,
    agentId: context.agent.id,
    agentSessionId: sessionParams.sessionId,
  }

  return (
    <>
      {/* The way back to the campaign's sessions, at the start of the bar above the page. */}
      <HeaderBack>
        <BackLink
          to="/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test"
          params={sessionParams}
        >
          <Trans comment="The link back to the campaign from one of its sessions">Back</Trans>
        </BackLink>
      </HeaderBack>
      {/* The tester knows who reads what they write here before they write it. Above the fade of
          the bar, which would otherwise wash it out. */}
      <div className="relative z-20 shrink-0 px-4 pt-2">
        <p className="mx-auto flex max-w-3xl items-center justify-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-center text-sm text-foreground">
          <EyeIcon aria-hidden className="size-4 shrink-0 text-primary" />
          <Trans>
            The reviewers of this campaign can read everything exchanged in this session.
          </Trans>
        </p>
      </div>
      <ConversationView
        conversation={conversation}
        agentName={context.agent.name}
        // The agent cites sources only when its project has the `sources-tool` feature, which a
        // tester cannot read: a reply that carries sources shows them.
        hasSourcesTool
        forms={session?.forms ?? []}
        headerStart={
          canGiveFeedback ? (
            <Button
              size="sm"
              variant={isFeedbackInFront ? "secondary" : "default"}
              aria-pressed={isFeedbackInFront}
              onClick={handleFeedbackButton}
            >
              <CheckIcon data-icon="inline-start" aria-hidden />
              <Trans>End the session and give feedback</Trans>
            </Button>
          ) : null
        }
        sidePanel={
          canGiveFeedback && isGivingFeedback ? (
            <SessionFeedbackPanel
              id={SESSION_FEEDBACK_TAB_ID}
              sessionParams={sessionParams}
              context={context}
              onClose={() => setIsGivingFeedback(false)}
              onSubmitted={() =>
                void navigate({
                  to: "/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test",
                  params: sessionParams,
                })
              }
            />
          ) : null
        }
      />
    </>
  )
}
