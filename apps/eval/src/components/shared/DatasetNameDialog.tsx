import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { Field, FieldError, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { DATASET_NAME_MIN_LENGTH, datasetNameInputSchema } from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { type ReactNode, useId } from "react"
import { Controller, useForm } from "react-hook-form"

export type DatasetNameDialogProps = {
  title: ReactNode
  description: ReactNode
  submitLabel: ReactNode
  /** The name the field starts with: the dataset's, the copy's, or none for a new one. */
  defaultName: string
  /**
   * Whether the name the field starts with may be sent as it is, as a copy's may. A rename sends a
   * name only once the person changed it.
   */
  isDefaultNameSendable?: boolean
  /** What the name is of: a dataset, or a subset of one. A dataset by default. */
  kind?: "dataset" | "subset"
  isPending: boolean
  onSubmit: (name: string) => void
  onClose: () => void
}

/**
 * Asks the name of a dataset, to create it, to rename it or to name its copy, or the name of a
 * subset of a dataset. Its owner mounts it while it shows.
 */
export function DatasetNameDialog({
  title,
  description,
  submitLabel,
  defaultName,
  isDefaultNameSendable = false,
  kind = "dataset",
  isPending,
  onSubmit,
  onClose,
}: DatasetNameDialogProps) {
  const { t } = useLingui()
  const nameId = useId()
  const form = useForm({
    resolver: zodResolver(datasetNameInputSchema),
    defaultValues: { name: defaultName },
  })
  const handleSubmit = form.handleSubmit((values) => onSubmit(values.name))
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-4"
          noValidate
        >
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={nameId}>
                  <Trans comment="The name of a dataset">Name</Trans>
                </FieldLabel>
                <Input
                  {...field}
                  id={nameId}
                  autoFocus
                  placeholder={
                    kind === "subset"
                      ? t({
                          message: "e.g. Billing",
                          comment: "An example of the name of a subset of a dataset",
                        })
                      : t`e.g. Pricing questions`
                  }
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid ? (
                  <FieldError>
                    {kind === "subset" ? (
                      <Plural
                        value={DATASET_NAME_MIN_LENGTH}
                        one="Give the subset a name of # character or more."
                        other="Give the subset a name of # characters or more."
                      />
                    ) : (
                      <Plural
                        value={DATASET_NAME_MIN_LENGTH}
                        one="Give the dataset a name of # character or more."
                        other="Give the dataset a name of # characters or more."
                      />
                    )}
                  </FieldError>
                ) : null}
              </Field>
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              <Trans>Cancel</Trans>
            </Button>
            {/* A name left as it was has nothing to save, unless it names a copy. */}
            <Button
              type="submit"
              disabled={isPending || (!isDefaultNameSendable && !form.formState.isDirty)}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
