import { CommandGroup, CommandSeparator } from "@bayes-platform/app-ui/components/command"
import { useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { COMMAND_GROUP_CLASSES } from "../command-center"
import { CommandCenterItem } from "./CommandCenterItem"

export type CommandCenterNewAgentProps = {
  onCreate: () => void
}

/**
 * The last line of a project's agents in the command center, which creates one more agent
 * there, for a person who may. A line sets it apart from the agents: it opens none. The
 * interface calls a project a workspace.
 */
export function CommandCenterNewAgent({ onCreate }: CommandCenterNewAgentProps) {
  const { t } = useLingui()
  return (
    <>
      <CommandSeparator className="my-2" />
      <CommandGroup className={COMMAND_GROUP_CLASSES}>
        <CommandCenterItem
          value="create-agent"
          icon={<PlusIcon aria-hidden />}
          name={t`Create an agent in this workspace`}
          keywords={[]}
          isCurrent={false}
          onSelect={onCreate}
        />
      </CommandGroup>
    </>
  )
}
