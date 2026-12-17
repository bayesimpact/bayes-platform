import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, useNow } from "@bayes-platform/frontend-lib"
import { Plural, Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { cn } from "cn"
import { HouseIcon, LockIcon, LogOutIcon, MailIcon } from "lucide-react"
import { platformHomePath } from "@/app/config"
import { StatusPage } from "@/components/shared/StatusPage"
import { signOut } from "@/lib/auth/session"
import { useAnswerInvitation } from "../api/mutations"
import { myInvitationsQueryOptions } from "../api/queries"
import { InvitationItem } from "./InvitationItem"

/**
 * What a signed-in person sees while the app holds nothing for them: their pending invitations, to
 * accept or decline each one, since an accepted one may open the app. Without an invitation, it
 * says whom to ask for access.
 */
export function NoEvaluationAccessPage() {
  const { data: invitations } = useSuspenseQuery(myInvitationsQueryOptions())
  const answer = useAnswerInvitation()
  const count = invitations.length
  const hasInvitations = count > 0
  const now = useNow(RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, hasInvitations)

  const waysOut = (
    <div className="flex flex-wrap justify-center gap-2">
      {/* Another app of the platform: a plain link, which leaves the app's router. */}
      <a
        href={platformHomePath}
        // Next to invitations, the main action of the page is to accept one.
        className={cn(buttonVariants({ variant: hasInvitations ? "outline" : "default" }))}
      >
        <HouseIcon data-icon="inline-start" aria-hidden />
        <Trans comment="Opens the platform's home, which lists the person's apps">
          Back to home
        </Trans>
      </a>
      <Button variant="outline" onClick={() => void signOut()}>
        <LogOutIcon data-icon="inline-start" aria-hidden />
        <Trans>Sign out</Trans>
      </Button>
    </div>
  )

  if (!hasInvitations) {
    return (
      <StatusPage
        icon={<LockIcon aria-hidden />}
        title={<Trans>You have no access to Evaluation yet</Trans>}
        description={
          <Trans>
            Evaluation opens to the evaluators and the admins of a workspace, and to the testers and
            reviewers of a review campaign. Ask a workspace admin to give you access.
          </Trans>
        }
        action={waysOut}
      />
    )
  }
  return (
    <StatusPage
      icon={<MailIcon aria-hidden />}
      title={<Plural value={count} one="# pending invitation" other="# pending invitations" />}
      description={<Trans>Accept an invitation to get access.</Trans>}
      action={
        <>
          <ul className="flex w-full flex-col divide-y rounded-lg border text-left">
            {invitations.map((invitation) => (
              <InvitationItem
                key={invitation.id}
                invitation={invitation}
                now={now}
                isAnswering={answer.isPending && answer.variables?.invitationId === invitation.id}
                onAnswer={(choice) =>
                  answer.mutate({
                    invitationId: invitation.id,
                    targetName: invitation.targetName,
                    answer: choice,
                  })
                }
              />
            ))}
          </ul>
          {waysOut}
        </>
      }
    />
  )
}
