import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@bayes-platform/app-ui/components/dialog"
import { SidebarMenuButton, SidebarMenuItem } from "@bayes-platform/app-ui/components/sidebar"
import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { Trans } from "@lingui/react/macro"
import { cn } from "cn"
import { HistoryIcon } from "lucide-react"
import {
  DRAFT_TEXT_CLASSES,
  PRODUCTION_TEXT_CLASSES,
  VERSION_BADGE_CLASSES,
} from "@/lib/version-status"
import { VersionStatusMark } from "./VersionStatusMark"

export type ProductionStatusProps = {
  /** The version every live channel runs, or `null` for an agent never saved. */
  production: { revision: number; name: string | null; description: string | null } | null
  /** The agent in the app its users talk to it in, which runs the version in production. */
  appUrl: string
  /**
   * Opens the history of the versions, on the one in production when there is one. None for a
   * person who may not change the agent: the dialog then only says which version it is.
   */
  onShowVersions?: (revision?: number) => void
}

/** The mark of an agent with no version in production: a ring in the draft's amber. */
const NOT_IN_PRODUCTION_MARK = (
  <span aria-hidden className="size-2 shrink-0 rounded-full border border-amber-500" />
)

/**
 * Which saved version every live channel runs with, in the sidebar of an agent's pages: one line
 * among the sidebar's links, with the version's number, which opens a dialog. The dialog says it
 * as the Studio of apps/web says it under the header of an agent's page: the version's number,
 * its name and its whole description, then what being in production means. An agent never saved
 * says that it is not in production, and how to get there. For a person who may change the agent,
 * the dialog opens the history of the versions, where the version in production is changed. The
 * app the dialog names opens the agent there, in a new tab: it is an app of its own.
 */
export function ProductionStatus({ production, appUrl, onShowVersions }: ProductionStatusProps) {
  return (
    <SidebarMenuItem>
      <Dialog>
        <DialogTrigger render={<SidebarMenuButton />}>
          {/* The mark takes the place of the other links' icons. */}
          <span className="flex size-4 shrink-0 items-center justify-center">
            {production ? <VersionStatusMark status="production" /> : NOT_IN_PRODUCTION_MARK}
          </span>
          {production ? (
            <span>
              <Trans>In production</Trans>{" "}
              <span className={cn("font-semibold", PRODUCTION_TEXT_CLASSES)}>
                v{production.revision}
              </span>
            </span>
          ) : (
            <span className={DRAFT_TEXT_CLASSES}>
              <Trans>Not in production</Trans>
            </span>
          )}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {production ? (
                <>
                  <VersionStatusMark status="production" />
                  <span>
                    <Trans>In production</Trans>{" "}
                    <span className="font-bold">v{production.revision}</span>
                  </span>
                </>
              ) : (
                <>
                  {NOT_IN_PRODUCTION_MARK}
                  <Trans>Not in production</Trans>
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {production ? (
                <Trans>
                  The{" "}
                  <ExternalLink
                    href={appUrl}
                    className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
                  >
                    app
                  </ExternalLink>
                  , the embed and the public API start new conversations with this version.
                </Trans>
              ) : (
                <Trans>
                  Save a version to make this agent available in the app, the embed and the public
                  API.
                </Trans>
              )}
            </DialogDescription>
          </DialogHeader>
          {production?.name || production?.description ? (
            <div
              className={cn(
                "flex min-w-0 flex-col gap-1 rounded-md border px-3 py-2",
                VERSION_BADGE_CLASSES.production,
              )}
            >
              {production.name ? (
                <p className="font-medium break-words">{production.name}</p>
              ) : null}
              {production.description ? (
                <p className="break-words whitespace-pre-line opacity-80">
                  {production.description}
                </p>
              ) : null}
            </div>
          ) : null}
          {onShowVersions ? (
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" />}
                onClick={() => onShowVersions(production?.revision)}
              >
                <HistoryIcon aria-hidden />
                <Trans>Version history</Trans>
              </DialogClose>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </SidebarMenuItem>
  )
}
