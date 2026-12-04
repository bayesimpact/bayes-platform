import { Button } from "@bayes-platform/app-ui/components/button"
import { Trans, useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"

export type CreateWorkspaceButtonProps = {
  onCreate: () => void
}

/**
 * The button that creates a project, at the end of the row of the tabs of the command center,
 * for a person who may create one in the organization the tabs are of. The interface calls a
 * project a workspace. On a phone it keeps its picture alone.
 */
export function CreateWorkspaceButton({ onCreate }: CreateWorkspaceButtonProps) {
  const { t } = useLingui()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="shrink-0 text-muted-foreground"
      aria-label={t`New workspace`}
      // The list around the button would take Enter for its own line, and open an agent.
      onKeyDown={(event) => {
        if (event.key === "Enter") event.stopPropagation()
      }}
      onClick={onCreate}
    >
      <PlusIcon aria-hidden />
      <span className="hidden sm:inline">
        <Trans>New workspace</Trans>
      </span>
    </Button>
  )
}
