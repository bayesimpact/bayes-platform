import { createFileRoute, notFound, redirect } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { loadTesterSurvey, TesterSurveyPage } from "@/features/campaign-test"
import { CampaignsPageSkeleton } from "@/features/campaigns"

/** The final survey of a campaign, for one of its testers. A closed campaign takes no survey: its sessions say so. */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test/survey",
)({
  beforeLoad: ({ context, params }) => {
    if (!context.campaignRoles.includes("tester")) throw notFound()
    if (context.campaignStatus === "closed") {
      throw redirect({
        to: "/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test",
        params,
        replace: true,
      })
    }
  },
  loader: ({ context, params }) => loadTesterSurvey(context.queryClient, params),
  pendingComponent: CampaignsPageSkeleton,
  errorComponent: RouteErrorState,
  component: TesterSurveyRoute,
})

function TesterSurveyRoute() {
  return <TesterSurveyPage campaign={Route.useParams()} />
}
