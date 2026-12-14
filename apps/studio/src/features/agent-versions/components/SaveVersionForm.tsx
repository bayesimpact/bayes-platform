import { Button } from "@bayes-platform/app-ui/components/button"
import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { DialogFooter } from "@bayes-platform/app-ui/components/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import {
  type AgentParamsDto,
  type AgentVersionOutputDto,
  saveVersionInputSchema,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { useSaveVersion } from "../api/mutations"

export type SaveVersionFormProps = {
  agent: AgentParamsDto
  draft: AgentVersionOutputDto
  /** The revision in production now; none makes this version the first, which goes there. */
  productionRevision: number | undefined
  onSaved: () => void
}

/**
 * What the person says of the draft when saving it as a version: a name and a description, both
 * optional, and whether it goes in production at once.
 */
export function SaveVersionForm({
  agent,
  draft,
  productionRevision,
  onSaved,
}: SaveVersionFormProps) {
  const { t } = useLingui()
  const id = useId()
  const save = useSaveVersion(agent)
  const isFirstVersion = productionRevision === undefined
  const revision = draft.revision
  const form = useForm({
    resolver: zodResolver(saveVersionInputSchema),
    defaultValues: {
      revisionName: draft.name ?? "",
      revisionDesc: draft.description ?? "",
      setAsProduction: isFirstVersion,
    },
  })
  const handleSave = form.handleSubmit((values) =>
    save.mutate(
      {
        revision,
        input: {
          // A blank name or description is none at all.
          revisionName: values.revisionName?.trim() || undefined,
          revisionDesc: values.revisionDesc?.trim() || undefined,
          setAsProduction: isFirstVersion || values.setAsProduction === true,
        },
      },
      {
        onSuccess: () => {
          toast.success(t`Agent version saved`)
          onSaved()
        },
        onError: () => toast.error(t`Agent version publication failed`),
      },
    ),
  )
  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4">
      <FieldGroup>
        <Controller
          control={form.control}
          name="revisionName"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>
                <Trans>Version name</Trans>
              </FieldLabel>
              <Input id={`${id}-name`} {...field} />
              <FieldDescription>
                <Trans comment="A field the person may leave blank">Optional</Trans>
              </FieldDescription>
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="revisionDesc"
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor={`${id}-description`}>
                <Trans>Version description</Trans>
              </FieldLabel>
              <Textarea id={`${id}-description`} rows={3} {...field} />
              <FieldDescription>
                <Trans comment="A field the person may leave blank">Optional</Trans>
              </FieldDescription>
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="setAsProduction"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Checkbox
                id={`${id}-production`}
                checked={isFirstVersion || field.value === true}
                disabled={isFirstVersion}
                onCheckedChange={(isChecked) => field.onChange(isChecked === true)}
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor={`${id}-production`} className="font-normal">
                  <Trans>Put this version in production</Trans>
                </FieldLabel>
                <FieldDescription>
                  {isFirstVersion ? (
                    <Trans>
                      This is the first saved version of the agent, so it goes in production.
                    </Trans>
                  ) : (
                    <Trans>
                      The app, the embed and the public API will start new conversations with it.
                      Otherwise version {productionRevision} stays in production.
                    </Trans>
                  )}
                </FieldDescription>
              </div>
            </Field>
          )}
        />
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={save.isPending}>
          <Trans>Save version</Trans>
        </Button>
      </DialogFooter>
    </form>
  )
}
