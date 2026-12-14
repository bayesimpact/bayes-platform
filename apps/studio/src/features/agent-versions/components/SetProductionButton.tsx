import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { RocketIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { useSetProductionVersion } from "../api/mutations"

export type SetProductionButtonProps = {
  agent: AgentParamsDto
  revision: number
  /** The revision in production now, when there is one. */
  productionRevision: number | undefined
  /** Called once the version is in production. */
  onDone: () => void
}

/**
 * Puts the saved version shown in production, after a confirmation that says which version
 * leaves it: every live channel of the agent switches at once.
 */
export function SetProductionButton({
  agent,
  revision,
  productionRevision,
  onDone,
}: SetProductionButtonProps) {
  const { t } = useLingui()
  const [isConfirming, setIsConfirming] = useState(false)
  const setProduction = useSetProductionVersion(agent)
  return (
    <>
      <Button size="sm" onClick={() => setIsConfirming(true)}>
        <RocketIcon data-icon="inline-start" aria-hidden />
        <Trans>Put in production</Trans>
      </Button>
      <ConfirmDialog
        isOpen={isConfirming}
        onOpenChange={setIsConfirming}
        title={<Trans>Put version {revision} in production?</Trans>}
        description={
          productionRevision === undefined ? (
            <Trans>
              The app, the embed, the public API and the agents that call this one will start new
              conversations with version {revision}. Conversations already started keep their
              version.
            </Trans>
          ) : (
            <Trans>
              The app, the embed, the public API and the agents that call this one will start new
              conversations with version {revision}. Conversations already started keep their
              version. Version {productionRevision} leaves production. It stays in the history, and
              you can put it back at any time.
            </Trans>
          )
        }
        confirmLabel={<Trans>Put in production</Trans>}
        isPending={setProduction.isPending}
        onConfirm={() =>
          setProduction.mutate(revision, {
            onSuccess: () => {
              setIsConfirming(false)
              toast.success(t`Version ${revision} is now in production`)
              onDone()
            },
            onError: () => toast.error(t`Could not change the version in production`),
          })
        }
      />
    </>
  )
}
