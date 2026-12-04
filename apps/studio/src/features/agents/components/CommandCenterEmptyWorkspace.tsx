import { CommandGroup } from "@bayes-platform/app-ui/components/command"
import { Trans, useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { COMMAND_GROUP_CLASSES } from "../command-center"
import { CommandCenterItem } from "./CommandCenterItem"

export type CommandCenterEmptyWorkspaceProps = {
  /** The project with no agent, as the command center names it. */
  projectName: string
  /** Starts the creation of its first agent: none for a person who may not create one there. */
  onCreate?: () => void
}

/**
 * What the tab of a project with no agent holds: that it has none yet, and the way to create
 * its first one, for a person who may. The interface calls a project a workspace.
 */
export function CommandCenterEmptyWorkspace({
  projectName,
  onCreate,
}: CommandCenterEmptyWorkspaceProps) {
  const { t } = useLingui()
  return (
    <CommandGroup heading={t`${projectName} has no agent yet`} className={COMMAND_GROUP_CLASSES}>
      {onCreate ? (
        <CommandCenterItem
          value="create-agent"
          icon={<PlusIcon aria-hidden />}
          name={t`Create an agent in this workspace`}
          keywords={[]}
          isCurrent={false}
          onSelect={onCreate}
        />
      ) : (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          <Trans>When an agent is created in this workspace, it appears here.</Trans>
        </p>
      )}
    </CommandGroup>
  )
}
