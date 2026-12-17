import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import type { CampaignSessionParamsDto } from "@bayes-platform/eval-contracts"
import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { ClipboardCheckIcon } from "lucide-react"
import { BackLink } from "@/components/shared/BackLink"
import { PageContainer } from "@/components/shared/PageContainer"
import { PageHeader } from "@/components/shared/PageHeader"
import { SplitPage } from "@/components/shared/SplitPage"
import type { EvaluationProject } from "@/features/agents"
import { useCampaignContext } from "@/features/campaign-context"
import { useDefaultPanel } from "@/hooks/use-default-panel"
import { shortIdOf } from "@/lib/short-id"
import { reviewerSessionQueryOptions } from "../api/queries"
import { FormResultPanel } from "./FormResultPanel"
import { OtherReviews } from "./OtherReviews"
import { ReviewPanel } from "./ReviewPanel"
import { SessionTranscript } from "./SessionTranscript"
import { TesterFeedbackPanel } from "./TesterFeedbackPanel"

export type ReviewerSessionPageProps = {
  sessionParams: CampaignSessionParamsDto
  /** The campaign's project, for a reviewer who also evaluates it. */
  project: EvaluationProject | undefined
}

/** The tab of the review in the side panel. */
const SESSION_REVIEW_TAB_ID = "session-review"

/**
 * A tester's session, for a reviewer, in two parts: what was said on the left, and on the right a
 * tab of the side panel with the reviewer's own review and what the tester reported. The tester's
 * opinion and the other reviews show after they submit.
 */
export function ReviewerSessionPage({ sessionParams, project }: ReviewerSessionPageProps) {
  const { t, i18n } = useLingui()
  const context = useCampaignContext(sessionParams)
  const { data: session } = useSuspenseQuery(reviewerSessionQueryOptions(sessionParams))
  // The review, the page's task: the page's tab of the side panel, which its menus open.
  const panel = useDefaultPanel({
    id: SESSION_REVIEW_TAB_ID,
    storageKey: "eval.reviewPanelOpen",
    title: t`Session review`,
    icon: <ClipboardCheckIcon aria-hidden />,
  })
  const sessionId = shortIdOf(session.sessionId)
  const testerId = shortIdOf(session.testerUserId)
  const started = fullDateTimeOf(session.startedAt, i18n.locale)
  return (
    <SplitPage
      panel={
        panel.isOpen ? (
          <SidePanel
            id={panel.id}
            title={<Trans>Session review</Trans>}
            onClose={panel.close}
            takesFocus={panel.takesFocus}
          >
            <div className="flex flex-col gap-4">
              {/* What the tester reported comes first: the reviewer reads it before judging. */}
              <TesterFeedbackPanel session={session} />
              <ReviewPanel
                sessionParams={sessionParams}
                session={session}
                isOpen={context.status === "active"}
              />
              {session.formResult ? <FormResultPanel formResult={session.formResult} /> : null}
              {session.blind ? null : (
                <OtherReviews
                  reviews={session.otherReviews}
                  questions={session.reviewerQuestions}
                />
              )}
            </div>
          </SidePanel>
        ) : null
      }
    >
      <PageContainer isNarrow>
        <PageHeader
          back={
            <BackLink
              to="/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/review"
              params={sessionParams}
            >
              {context.name}
            </BackLink>
          }
          title={
            <Trans comment="The title of a session's page, with the start of its id">
              Session <span className="font-mono">{sessionId}</span>
            </Trans>
          }
          description={
            <Trans comment="Who started a session, by the start of their id, and when">
              Tester {testerId}, started {started}
            </Trans>
          }
        />
        <SessionTranscript
          messages={session.transcript}
          session={sessionParams}
          project={project}
          conversation={{
            organizationId: sessionParams.organizationId,
            projectId: sessionParams.projectId,
            agentId: session.agent.id,
            agentSessionId: sessionParams.sessionId,
          }}
        />
      </PageContainer>
    </SplitPage>
  )
}
