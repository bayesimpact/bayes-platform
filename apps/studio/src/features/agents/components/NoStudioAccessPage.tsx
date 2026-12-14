import { Button, buttonVariants } from "@bayes-platform/app-ui/components/button"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { HouseIcon, LockIcon, LogOutIcon } from "lucide-react"
import { platformHomePath } from "@/app/config"
import { StatusPage } from "@/components/shared/StatusPage"
import { signOut } from "@/lib/auth/session"

/** What a signed-in person sees when no project opens its Studio to them. */
export function NoStudioAccessPage() {
  return (
    <StatusPage
      icon={<LockIcon aria-hidden />}
      title={<Trans>You have no access to the Studio yet</Trans>}
      description={
        <Trans>
          The Studio opens to the owners and the admins of a workspace. Ask a workspace admin to
          give you access.
        </Trans>
      }
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {/* Another app of the platform: a plain link, which leaves the app's router. */}
          <a href={platformHomePath} className={cn(buttonVariants())}>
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
      }
    />
  )
}
