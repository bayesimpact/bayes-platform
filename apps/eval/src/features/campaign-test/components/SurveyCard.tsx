import { buttonVariants } from "@bayes-platform/app-ui/components/button"
import type { ReviewCampaignParamsDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckCircle2Icon } from "lucide-react"
import { SectionCard } from "@/components/shared/SectionCard"

export type SurveyCardProps = {
  campaign: ReviewCampaignParamsDto
  hasSurvey: boolean
  /** Whether the campaign is closed: the survey stays as it is, with no way to fill or change it. */
  isClosed: boolean
}

/** The way to the final survey, which a tester fills once and can change while the campaign runs. */
export function SurveyCard({ campaign, hasSurvey, isClosed }: SurveyCardProps) {
  // A closed campaign takes no survey: one the tester never filled has nothing left to show.
  if (isClosed && !hasSurvey) return null
  return (
    <SectionCard
      title={<Trans>Final survey</Trans>}
      description={
        hasSurvey ? (
          <span className="inline-flex items-center gap-1">
            <CheckCircle2Icon aria-hidden className="size-4 text-primary" />
            <Trans>You filled the survey. Thank you for your feedback.</Trans>
          </span>
        ) : (
          <Trans>
            When you are done testing, share an overall rating of the agent. It is optional: your
            feedback on each session already counts. You can still start sessions afterwards.
          </Trans>
        )
      }
    >
      {isClosed ? null : (
        <Link
          to="/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test/survey"
          params={campaign}
          className={cn(buttonVariants({ variant: "outline", className: "w-fit" }))}
        >
          {hasSurvey ? <Trans>Edit my survey</Trans> : <Trans>Fill the final survey</Trans>}
        </Link>
      )}
    </SectionCard>
  )
}
