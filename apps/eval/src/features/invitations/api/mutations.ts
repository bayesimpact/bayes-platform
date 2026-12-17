import { EvalMyInvitationsRoutes } from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { toast } from "sonner"
import {
  hasEvaluationAccess,
  loadEvaluationWorkspace,
  refreshEvaluationWorkspace,
} from "@/features/agents"
import { apiRequest } from "@/lib/api-client"
import { myInvitationsQueryOptions } from "./queries"

/** What the person answers to an invitation. */
export type InvitationAnswer = "accept" | "decline"

type Answer = { invitationId: string; targetName: string; answer: InvitationAnswer }

/**
 * Accepts or declines an invitation, and says so. An accepted one gives access to a project, an
 * agent or a review campaign: the app loads what the person holds again, and the page reloads its
 * data, so the home of a person without an agent opens the campaign they just joined.
 */
export function useAnswerInvitation() {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const router = useRouter()
  return useMutation({
    mutationFn: ({ invitationId, answer }: Answer) =>
      apiRequest(
        answer === "accept"
          ? EvalMyInvitationsRoutes.acceptOne
          : EvalMyInvitationsRoutes.declineOne,
        { params: { invitationId } },
      ),
    // The toasts come from the hook: the page an accepted invitation opens unmounts the envelope.
    onSuccess: (_, { answer, targetName }) => {
      if (answer === "accept") toast.success(t`You joined ${targetName}.`)
      else toast(t`You declined the invitation to ${targetName}.`)
    },
    onError: () => toast.error(t`The invitation could not be answered. Try again.`),
    onSettled: async (_, __, { answer }) => {
      const invitations = { queryKey: myInvitationsQueryOptions().queryKey }
      if (answer === "decline") {
        await queryClient.invalidateQueries(invitations)
        return
      }
      const hadAccess = hasEvaluationAccess(await loadEvaluationWorkspace(queryClient))
      await refreshEvaluationWorkspace(queryClient)
      // The page of a person without access may still show for a moment after the workspace
      // opens the app: an emptied list there would tell the person who just joined that they
      // have no access. The list is only marked stale then, and the envelope of the app's frame
      // loads it when it shows.
      const opensTheApp =
        !hadAccess && hasEvaluationAccess(await loadEvaluationWorkspace(queryClient))
      await queryClient.invalidateQueries({
        ...invitations,
        refetchType: opensTheApp ? "none" : "active",
      })
      await router.invalidate()
    },
  })
}
