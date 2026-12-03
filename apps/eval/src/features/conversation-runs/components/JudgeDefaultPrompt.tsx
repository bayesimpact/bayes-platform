import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { Trans } from "@lingui/react/macro"
import { useId } from "react"

export type JudgeDefaultPromptProps = {
  /** The prompt the judge always gets, as the API words it. */
  prompt: string
}

/**
 * The prompt the judge of every run gets, read-only: the instructions of a run add to it, in its
 * `%judgeInstructions` part. A long prompt scrolls within its box.
 */
export function JudgeDefaultPrompt({ prompt }: JudgeDefaultPromptProps) {
  const promptId = useId()
  return (
    <Field>
      <FieldLabel htmlFor={promptId}>
        <Trans>Default prompt of the judge</Trans>
      </FieldLabel>
      <Textarea
        id={promptId}
        value={prompt}
        readOnly
        className="max-h-48 bg-muted/40 font-mono text-xs text-muted-foreground"
      />
      <FieldDescription>
        <Trans>
          What the judge gets for each record, read-only. Your instructions below go in its
          judgeInstructions part.
        </Trans>
      </FieldDescription>
    </Field>
  )
}
