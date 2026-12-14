import { SidePanel } from "@bayes-platform/app-ui/compositions/SidePanel"
import type {
  CampaignContextOutputDto,
  CampaignSessionParamsDto,
} from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import type { RatedFeedbackDraft } from "@/lib/rated-feedback"
import { SessionFeedbackForm } from "./SessionFeedbackForm"

export type SessionFeedbackPanelProps = {
  /** The id of its tab in the side panel, which the session's button brings in front. */
  id: string
  sessionParams: CampaignSessionParamsDto
  context: CampaignContextOutputDto
  /**
   * What the tester wrote, which the page keeps: closing the tab only hides it, and the feedback
   * opens again as they left it.
   */
  draft: RatedFeedbackDraft
  onClose: () => void
  /** Called once the feedback is saved. */
  onSubmitted: () => void
}

/**
 * Asks a tester how a session went, in a panel beside the conversation, which they can read again
 * while they answer.
 */
export function SessionFeedbackPanel({
  id,
  sessionParams,
  context,
  draft,
  onClose,
  onSubmitted,
}: SessionFeedbackPanelProps) {
  return (
    // A tab of the side panel, which the session's button opens beside the chat's own.
    <SidePanel
      id={id}
      title={<Trans>How was this session?</Trans>}
      description={
        <Trans>
          Your feedback ends the session and helps improve the agent. You cannot change it
          afterwards.
        </Trans>
      }
      onClose={onClose}
    >
      <SessionFeedbackForm
        campaign={sessionParams}
        context={context}
        sessionId={sessionParams.sessionId}
        draft={draft}
        onCancel={onClose}
        onSubmitted={onSubmitted}
      />
    </SidePanel>
  )
}
