import { Button } from "@bayes-platform/app-ui/components/button"
import type {
  ReviewCampaignParamsDto,
  TesterSessionOutputDto,
} from "@bayes-platform/eval-contracts"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useSuspenseQueries } from "@tanstack/react-query"
import { ArrowRightIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { SectionCard } from "@/components/shared/SectionCard"
import { ParticipantCampaignFrame, useCampaignContext } from "@/features/campaign-context"
import { useDeleteSession } from "../api/mutations"
import { testerSessionsQueryOptions, testerSurveyQueryOptions } from "../api/queries"
import { useOpenNewSession } from "../hooks/use-open-new-session"
import { SessionFeedbackDialog } from "./SessionFeedbackDialog"
import { StartSessionDialog } from "./StartSessionDialog"
import { SurveyCard } from "./SurveyCard"
import { TesterSessionsTable } from "./TesterSessionsTable"

export type TesterCampaignPageProps = {
  campaign: ReviewCampaignParamsDto
}

/**
 * A campaign for one of its testers: start a session with the agent, give feedback on the
 * sessions they started, and fill the final survey. Once the campaign is closed, the page says so
 * and only lists what the tester did.
 */
export function TesterCampaignPage({ campaign }: TesterCampaignPageProps) {
  const { t } = useLingui()
  const context = useCampaignContext(campaign)
  const [{ data: sessions }, { data: survey }] = useSuspenseQueries({
    queries: [testerSessionsQueryOptions(campaign), testerSurveyQueryOptions(campaign)],
  })
  const [feedbackSessionId, setFeedbackSessionId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<TesterSessionOutputDto | null>(null)
  const newSession = useOpenNewSession(campaign)
  const [isStartOpen, setIsStartOpen] = useState(false)
  const documentTagFilter = context.agent.documentTagFilter
  const deleteSession = useDeleteSession(campaign)
  const sessionCount = sessions.length
  const hasGivenFeedback = sessions.some((session) => session.feedbackStatus === "submitted")
  const isClosed = context.status === "closed"
  const sessionCountLabel = <Plural value={sessionCount} one="# session" other="# sessions" />

  return (
    <ParticipantCampaignFrame
      campaign={campaign}
      campaignRole="tester"
      currentTab="overview"
      canOpenSurvey={hasGivenFeedback && !isClosed}
    >
      {/* The table has its own frame: the block of the sessions needs none around it. */}
      <SectionCard
        className="rounded-none border-0 bg-transparent p-0 md:p-0 dark:bg-transparent"
        title={<Trans>Your sessions</Trans>}
        description={
          isClosed ? (
            <Trans>
              The campaign is closed: you can no longer start sessions or give feedback.
            </Trans>
          ) : (
            sessionCountLabel
          )
        }
        aside={
          isClosed ? (
            <span>{sessionCountLabel}</span>
          ) : (
            <Button
              // An agent whose conversations pick their documents asks which ones first.
              onClick={() => (documentTagFilter ? setIsStartOpen(true) : newSession.open())}
              disabled={newSession.isPending}
            >
              <Trans>Start a session</Trans>
              <ArrowRightIcon data-icon="inline-end" aria-hidden />
            </Button>
          )
        }
      >
        <TesterSessionsTable
          campaign={campaign}
          sessions={sessions}
          isClosed={isClosed}
          onGiveFeedback={(target) => setFeedbackSessionId(target.id)}
          onDelete={setDeleting}
        />
      </SectionCard>
      {/* The final survey comes once the tester gave feedback on at least one session. */}
      {hasGivenFeedback ? (
        <SurveyCard campaign={campaign} hasSurvey={survey !== null} isClosed={isClosed} />
      ) : null}
      {documentTagFilter ? (
        <StartSessionDialog
          isOpen={isStartOpen}
          onOpenChange={setIsStartOpen}
          documentTagFilter={documentTagFilter}
          isPending={newSession.isPending}
          onStart={newSession.open}
        />
      ) : null}
      <SessionFeedbackDialog
        campaign={campaign}
        context={context}
        sessionId={feedbackSessionId}
        onClose={() => setFeedbackSessionId(null)}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleting(null)
        }}
        title={<Trans>Delete this session?</Trans>}
        description={<Trans>The session and its messages are deleted for good.</Trans>}
        confirmLabel={<Trans>Delete</Trans>}
        isDestructive
        isPending={deleteSession.isPending}
        onConfirm={() => {
          if (!deleting) return
          deleteSession.mutate(deleting.id, {
            onSuccess: () => setDeleting(null),
            onError: () => toast.error(t`The session could not be deleted. Try again.`),
          })
        }}
      />
    </ParticipantCampaignFrame>
  )
}
