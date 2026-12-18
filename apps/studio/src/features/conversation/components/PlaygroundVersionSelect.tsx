import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type { AgentParamsDto, AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQueryClient } from "@tanstack/react-query"
import { cn } from "cn"
import { ChevronDownIcon, HistoryIcon } from "lucide-react"
import { VersionStatusMark } from "@/components/shared/VersionStatusMark"
import { VERSION_BADGE_CLASSES, VERSION_HOVER_CLASSES, versionStatusOf } from "@/lib/version-status"
import { invalidateSpeechAvailability } from "../chat"
import { usePlaygroundVersion } from "../hooks/use-playground-version"
import { chooseRevision } from "../playground-version"

export type PlaygroundVersionSelectProps = {
  agent: AgentParamsDto
  /** Shows the history of the agent's versions; without it, the menu has no such entry. */
  onShowHistory?: () => void
  /** In the playground of an extraction agent, where the version runs extractions. */
  isForExtractions?: boolean
}

/**
 * Which version of the agent's settings the playground runs the next messages with, in the bar
 * of the message box, where it reads as a setting of the next message: the draft by default,
 * named as such and in amber so nobody shows an unpublished agent by accident, the version in
 * production in green, as the Studio of apps/web shows them. Its button, joined to the one
 * that sends, shows the version's number and its dot; its name for screen readers says the rest.
 * Its button names the version
 * in few words, and its menu adds the name each version was saved with. An agent with a single
 * version has no choice to make, and shows none.
 */
export function PlaygroundVersionSelect({
  agent,
  onShowHistory,
  isForExtractions = false,
}: PlaygroundVersionSelectProps) {
  const { t } = useLingui()
  const queryClient = useQueryClient()
  const { versions, version } = usePlaygroundVersion(agent)
  if (versions.length < 2 || !version) return null

  const labelOfRevision = (revision: number) => t`v${revision}`
  const labelOf = (candidate: AgentVersionOutputDto) => {
    const revision = candidate.revision
    if (candidate.isDraft) {
      return t({ message: `v${revision} · Draft`, comment: "A settings version not saved yet" })
    }
    return candidate.isProduction ? t`v${revision} · in production` : t`v${revision}`
  }
  const current = labelOf(version)
  const status = versionStatusOf(version)
  // Named as in the menu's labels, so the two share one message: `v{revision}`.
  const shownLabel = labelOfRevision(version.revision)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              // As tall as the button that sends, which it is joined to.
              "h-8 rounded-full font-normal",
              VERSION_BADGE_CLASSES[status],
              VERSION_HOVER_CLASSES[status],
            )}
            aria-label={
              isForExtractions
                ? t`Settings version new extractions run with: ${current}`
                : t`Settings version new messages run with: ${current}`
            }
          />
        }
      >
        <VersionStatusMark status={status} />
        {/* The number alone: the dot's colour says where the version stands, and the menu says it in words. */}
        {shownLabel}
        <ChevronDownIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-72">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            {isForExtractions ? (
              <Trans>Settings version new extractions run with</Trans>
            ) : (
              <Trans>Settings version new messages run with</Trans>
            )}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={String(version.revision)}
            onValueChange={(value) => {
              chooseRevision(agent.agentId, Number(value))
              // The dictation and the reading aloud follow the version too.
              void invalidateSpeechAvailability(queryClient, agent)
            }}
          >
            {versions.map((candidate) => {
              const name = candidate.name?.trim()
              return (
                <DropdownMenuRadioItem
                  key={candidate.id}
                  value={String(candidate.revision)}
                  // The choice is made: the menu closes, as a select does.
                  closeOnClick
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5">
                      <VersionStatusMark status={versionStatusOf(candidate)} />
                      {labelOf(candidate)}
                    </span>
                    {name ? (
                      <span className="truncate text-xs text-muted-foreground">{name}</span>
                    ) : null}
                  </span>
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        {onShowHistory ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onShowHistory}>
              <HistoryIcon aria-hidden />
              <Trans>Version history</Trans>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
