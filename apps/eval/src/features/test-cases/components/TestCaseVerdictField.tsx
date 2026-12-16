import { Field, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import { msg } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react"
import { useId } from "react"
import type { TestCaseJudgement } from "../test-cases"

export type TestCaseVerdictFieldProps = {
  value: TestCaseJudgement["verdict"]
  onChange: (verdict: TestCaseJudgement["verdict"]) => void
}

const CHOICES = [
  {
    verdict: "good",
    icon: ThumbsUpIcon,
    label: msg`Good answer`,
    description: msg`The answer becomes the reference the agent is graded against.`,
  },
  {
    verdict: "bad",
    icon: ThumbsDownIcon,
    label: msg`Bad answer`,
    description: msg`Say what is wrong, and an LLM drafts the answer to aim for.`,
  },
] as const

/** Whether the agent should keep giving the answer, with what each choice leads to. */
export function TestCaseVerdictField({ value, onChange }: TestCaseVerdictFieldProps) {
  const { t } = useLingui()
  const id = useId()
  return (
    <Field>
      <FieldLabel id={`${id}-label`}>
        <Trans>Is this the answer the agent should give?</Trans>
      </FieldLabel>
      <RadioGroup
        aria-labelledby={`${id}-label`}
        value={value}
        onValueChange={(next) => {
          if (next === "good" || next === "bad") onChange(next)
        }}
        className="grid gap-3 sm:grid-cols-2"
      >
        {CHOICES.map(({ verdict, icon: Icon, label, description }) => (
          <label
            key={verdict}
            htmlFor={`${id}-${verdict}`}
            className="flex cursor-pointer items-start justify-between gap-3 rounded-md border p-3 has-data-checked:border-primary"
          >
            <span className="flex flex-col gap-1">
              <span className="flex items-center gap-2 text-sm font-medium">
                <Icon aria-hidden className="size-4" />
                {t(label)}
              </span>
              <span className="text-sm text-muted-foreground">{t(description)}</span>
            </span>
            <RadioGroupItem value={verdict} id={`${id}-${verdict}`} />
          </label>
        ))}
      </RadioGroup>
    </Field>
  )
}
