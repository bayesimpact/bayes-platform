import { Button } from "@bayes-platform/app-ui/components/button"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Trans, useLingui } from "@lingui/react/macro"
import { PlusIcon, XIcon } from "lucide-react"
import { useState } from "react"

export type SchemaChoicesEditorProps = {
  /** The values the field may take. */
  values: string[]
  isDisabled: boolean
  onChange: (values: string[]) => void
}

/**
 * The values a "Choice" field may take: a list of values to take away, and a field that adds
 * one, trimmed, once. A value being written is added when the person leaves the field.
 */
export function SchemaChoicesEditor({ values, isDisabled, onChange }: SchemaChoicesEditorProps) {
  const { t } = useLingui()
  const [draft, setDraft] = useState("")

  const addDraft = () => {
    const value = draft.trim()
    setDraft("")
    if (!value || values.includes(value)) return
    onChange([...values, value])
  }

  return (
    <div className="flex flex-col gap-2">
      {values.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {values.map((value) => (
            <li
              key={value}
              className="flex items-center gap-2 rounded border bg-muted/40 py-1 pr-1 pl-2"
            >
              <span className="flex-1 truncate text-sm">{value}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={isDisabled}
                aria-label={t`Remove choice ${value}`}
                className="text-muted-foreground hover:text-destructive"
                onClick={() => onChange(values.filter((candidate) => candidate !== value))}
              >
                <XIcon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-1">
        <Input
          value={draft}
          disabled={isDisabled}
          aria-label={t`Add choice`}
          placeholder={t`Add a choice`}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={addDraft}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            addDraft()
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={isDisabled || !draft.trim()}
          aria-label={t`Add choice`}
          onClick={addDraft}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        <Trans>The assistant may only pick one of these values.</Trans>
      </p>
    </div>
  )
}
