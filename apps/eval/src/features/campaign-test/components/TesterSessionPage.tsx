import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { ConversationView } from "@bayes-platform/chat"
import type { CampaignSessionParamsDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon, EyeIcon } from "lucide-react"
import { BackLink } from "@/components/shared/BackLink"
import { HeaderBack } from "@/components/shared/HeaderBack"
import { useCampaignContext } from "@/features/campaign-context"
import { testerSessionsQueryOptions } from "../api/queries"
import { useFeedbackTab } from "../hooks/use-feedback-tab"
import { SessionFeedbackPanel } from "./SessionFeedbackPanel"

export type TesterSessionPageProps = {
  sessionParams: CampaignSessionParamsDto
}

/**
 * A tester's session: the conversation with the campaign's agent, and the way to end it with their
 * feedback, in a tab of the side panel beside the chat's own (the forms, the resources), which
 * stay open with it. A session whose feedback is given stays readable.
 */
export function TesterSessionPage({ sessionParams }: TesterSessionPageProps) {
  const navigate = useNavigate()
  const context = useCampaignContext(sessionParams)
  const { data: sessions } = useSuspenseQuery(testerSessionsQueryOptions(sessionParams))
  const feedback = useFeedbackTab()
  const session = sessions.find((candidate) => candidate.id === sessionParams.sessionId)
  const canGiveFeedback = session?.feedbackStatus === "pending"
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
        newConversationLink={
          <Link
            to="/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test"
            params={sessionParams}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <Trans>Start a session</Trans>
          </Link>
        }
        headerStart={
          canGiveFeedback ? (
            <Button
              size="sm"
              variant={feedback.isInFront ? "secondary" : "default"}
              aria-pressed={feedback.isInFront}
              onClick={feedback.press}
            >
              <CheckIcon data-icon="inline-start" aria-hidden />
              <Trans>End the session and give feedback</Trans>
            </Button>
          ) : null
        }
        sidePanel={
          canGiveFeedback && feedback.isOpen ? (
            <SessionFeedbackPanel
              id={feedback.id}
              sessionParams={sessionParams}
              context={context}
              draft={feedback.draft}
              onClose={feedback.close}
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
