import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { CopyButton } from "@bayes-platform/app-ui/compositions/CopyButton"
import type { ReactNode } from "react"

export type EmbedCopyFieldProps = {
  label: ReactNode
  /** What the copy button says it copies. */
  copyLabel: string
  description: ReactNode
  text: string
}

/** A text to copy somewhere else, such as the snippet of an agent's widget, with its copy button. */
export function EmbedCopyField({ label, copyLabel, description, text }: EmbedCopyFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 rounded-md bg-muted p-2 text-xs break-all">{text}</code>
        <CopyButton text={text} label={copyLabel} />
      </div>
      <FieldDescription>{description}</FieldDescription>
    </Field>
  )
}
