import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import {
  AGENT_NAME_MIN_LENGTH,
  type AgentParamsDto,
  renameAgentInputSchema,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useRenameAgent } from "../api/mutations"

export type AgentNameFieldProps = {
  agent: AgentParamsDto
  agentName: string
  isDisabled: boolean
}

/**
 * The agent's name, which is not part of its settings: the API keeps it on the agent, so a new
 * name applies at once. It is saved when the person leaves the field or presses Enter.
 */
export function AgentNameField({ agent, agentName, isDisabled }: AgentNameFieldProps) {
  const { t, i18n } = useLingui()
  const minLength = new Intl.NumberFormat(i18n.locale).format(AGENT_NAME_MIN_LENGTH)
  const id = useId()
  const rename = useRenameAgent(agent)
  const [name, setName] = useState(agentName)
  const parsed = renameAgentInputSchema.safeParse({ name })

  const handleCommit = () => {
    if (!parsed.success || parsed.data.name === agentName || rename.isPending) return
    rename.mutate(parsed.data.name, {
      onSuccess: () => toast.success(t`The agent has its new name.`),
      onError: () => toast.error(t`The agent could not be renamed. Try again.`),
    })
  }

  return (
    <Field data-invalid={!parsed.success}>
      <FieldLabel htmlFor={id}>
        <Trans>Name</Trans>
      </FieldLabel>
      <Input
        id={id}
        value={name}
        // The field keeps half the width of a wide panel; its description takes the whole line.
        className="@2xl:w-1/2"
        placeholder={t`Enter agent name`}
        disabled={isDisabled}
        aria-invalid={!parsed.success}
        onChange={(event) => setName(event.target.value)}
        onBlur={handleCommit}
        onKeyDown={(event) => {
          if (event.key === "Enter") handleCommit()
        }}
      />
      {parsed.success ? (
        <FieldDescription>
          <Trans>
            This name identifies the agent in the Studio and in the app. The agent does not know it:
            when asked for its name, it does not answer with this one. To give it a name, write it
            in the instructions.
          </Trans>
        </FieldDescription>
      ) : (
        <FieldError>
          <Trans>Name must be at least {minLength} characters</Trans>
        </FieldError>
      )}
    </Field>
  )
}
