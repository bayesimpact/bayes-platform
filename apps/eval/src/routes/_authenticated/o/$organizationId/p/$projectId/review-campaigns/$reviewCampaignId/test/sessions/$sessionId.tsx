import { ConversationSkeleton } from "@bayes-platform/chat"
import { createFileRoute, notFound, redirect } from "@tanstack/react-router"
import { RouteErrorState } from "@/components/shared/RouteErrorState"
import { loadCampaignContext } from "@/features/campaign-context"
import { loadTesterSession, TesterSessionPage } from "@/features/campaign-test"
import { chat } from "@/features/conversation"
import { uuidParams } from "@/lib/not-found"

/**
 * A tester's session with the campaign's agent. A closed campaign opens none: its messages are no
 * longer read, and its sessions say it is closed.
 */
export const Route = createFileRoute(
  "/_authenticated/o/$organizationId/p/$projectId/review-campaigns/$reviewCampaignId/test/sessions/$sessionId",
)({
  params: { parse: uuidParams("sessionId") },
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
  loader: async ({ context, params }) => {
    // The campaign names the agent the session talks to, which the messages' routes need.
    const campaign = await loadCampaignContext(context.queryClient, params)
    await loadTesterSession(context.queryClient, params, campaign.agent.id)
  },
  // Leaving the session stops reading its reply; the server finishes writing it.
  onLeave: ({ params }) => chat.stopReplyStream(params.sessionId),
  pendingComponent: ConversationSkeleton,
  errorComponent: RouteErrorState,
  component: TesterSessionRoute,
})

function TesterSessionRoute() {
  const params = Route.useParams()
  // Each session gets its own conversation: its draft and its panels start afresh.
  return <TesterSessionPage key={params.sessionId} sessionParams={params} />
}
