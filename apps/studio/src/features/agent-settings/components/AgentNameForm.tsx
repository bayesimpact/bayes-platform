import { Button } from "@bayes-platform/app-ui/components/button"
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
import { type FormEvent, useId } from "react"
import { toast } from "sonner"
import { useRenameAgent } from "../api/mutations"
import { LiveSettingNotice } from "./LiveSettingNotice"

export type AgentNameFormProps = {
  agent: AgentParamsDto
  agentName: string
  /** The name the person typed and did not save: `undefined` while it is the agent's. */
  draft: string | undefined
  onDraftChange: (draft: string | undefined) => void
}

/**
 * The agent's name, which is not part of its settings: the API keeps it on the agent, so a new
 * name applies at once, in production too. The person saves it by its button, or by Enter.
 */
export function AgentNameForm({ agent, agentName, draft, onDraftChange }: AgentNameFormProps) {
  const { t, i18n } = useLingui()
  const minLength = new Intl.NumberFormat(i18n.locale).format(AGENT_NAME_MIN_LENGTH)
  const id = useId()
  const rename = useRenameAgent(agent)
  const name = draft ?? agentName
  const parsed = renameAgentInputSchema.safeParse({ name })
  const canSave = draft !== undefined && parsed.success && !rename.isPending

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSave || !parsed.success) return
    rename.mutate(parsed.data.name, {
      onSuccess: () => {
        onDraftChange(undefined)
        toast.success(t`The agent has its new name.`)
      },
      onError: () => toast.error(t`The agent could not be renamed. Try again.`),
    })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <LiveSettingNotice />
      <Field data-invalid={!parsed.success}>
        <FieldLabel htmlFor={id}>
          <Trans>Name</Trans>
        </FieldLabel>
        <Input
          id={id}
          value={name}
          placeholder={t`Enter agent name`}
          aria-invalid={!parsed.success}
          onChange={(event) =>
            onDraftChange(event.target.value === agentName ? undefined : event.target.value)
          }
        />
        {parsed.success ? (
          <FieldDescription>
            <Trans>
              This name identifies the agent in the Studio and in the app. The agent does not know
              it: when asked for its name, it does not answer with this one. To give it a name,
              write it in the instructions.
            </Trans>
          </FieldDescription>
        ) : (
          <FieldError>
            <Trans>Name must be at least {minLength} characters</Trans>
          </FieldError>
        )}
      </Field>
      <Button type="submit" className="self-start" disabled={!canSave}>
        <Trans comment="Saves settings that apply at once, outside the draft">Save</Trans>
      </Button>
    </form>
  )
}
