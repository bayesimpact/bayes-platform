import { Button } from "@bayes-platform/app-ui/components/button"
import type { ConversationRunParamsDto } from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Trans, useLingui } from "@lingui/react/macro"
import { Controller, useForm } from "react-hook-form"
import { toast } from "sonner"
import { useUpdateConversationRunDescription } from "../api/mutations"
import { runDescriptionFormSchema } from "../schemas"
import { RunDescriptionField } from "./RunDescriptionField"

export type RunDescriptionFormProps = {
  runParams: ConversationRunParamsDto
  /** The description the run has: the field starts from it. */
  description: string | null
  /** The person is done, with the description the run is left with: saved, or as it was. */
  onDone: (description: string | null) => void
}

/** Changes the description of a run, on its page. An empty text clears it. */
export function RunDescriptionForm({ runParams, description, onDone }: RunDescriptionFormProps) {
  const { t } = useLingui()
  const updateDescription = useUpdateConversationRunDescription(runParams)
  const form = useForm({
    resolver: zodResolver(runDescriptionFormSchema),
    defaultValues: { description: description ?? "" },
  })
  const handleSubmit = form.handleSubmit((values) =>
    updateDescription.mutate(
      { description: values.description || null },
      {
        onSuccess: (updated) => {
          toast.success(t`The description is saved.`)
          onDone(updated.description)
        },
        onError: () => toast.error(t`The description could not be saved. Try again.`),
      },
    ),
  )
  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3" noValidate>
      <Controller
        control={form.control}
        name="description"
        render={({ field, fieldState }) => (
          <RunDescriptionField
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            isInvalid={fieldState.invalid}
            takesFocus
          />
        )}
      />
      <div className="flex flex-wrap justify-end gap-2">
        {/* Closing the form while it saves would drop the toast that says how it went. */}
        <Button
          type="button"
          variant="outline"
          onClick={() => onDone(description)}
          disabled={updateDescription.isPending}
        >
          <Trans>Cancel</Trans>
        </Button>
        <Button type="submit" disabled={updateDescription.isPending}>
          <Trans>Save</Trans>
        </Button>
      </div>
    </form>
  )
}
