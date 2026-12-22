import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Trans, useLingui } from "@lingui/react/macro"
import { ChevronDownIcon, LibraryIcon } from "lucide-react"
import { useId } from "react"

export type DocumentTagFilterPickerProps = {
  /** The tags the conversation may pick. Two may share a name: the id tells them apart. */
  options: { id: string; name: string }[]
  /** The id of the tag the person picked: "" for nothing yet. */
  value: string
  /** The id of the tag a conversation that picks none takes, or `null` when the agent has none. */
  defaultTagId: string | null
  /** Whether to say that a pick is needed: the agent has no default and the person tried to send. */
  isMissing: boolean
  isDisabled?: boolean
  onChange: (value: string) => void
}

/**
 * The part of the knowledge base a new conversation searches, for an agent whose settings let each conversation
 * narrow its search to one tag: the tags it may pick, its default first when it has one.
 */
export function DocumentTagFilterPicker({
  options,
  value,
  defaultTagId,
  isMissing,
  isDisabled = false,
  onChange,
}: DocumentTagFilterPickerProps) {
  const { t } = useLingui()
  const id = useId()
  const label = t({
    message: "Knowledge base",
    comment: "The part of the agent's knowledge base, by tag, that a new conversation searches",
  })
  const fallback = options.find((option) => option.id === defaultTagId)
  const selected = options.find((option) => option.id === value) ?? fallback
  const choices = fallback
    ? [fallback, ...options.filter((option) => option.id !== fallback.id)]
    : options
  const defaultBadge = (
    <Badge variant="secondary" className="shrink-0 text-xs">
      <Trans
        context="document tag filter"
        comment="The tag a conversation takes when it picks none"
      >
        Default
      </Trans>
    </Badge>
  )
  return (
    <Field data-invalid={isMissing}>
      <FieldLabel id={`${id}-label`} htmlFor={id}>
        {label}
      </FieldLabel>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              id={id}
              className="w-full min-w-0 justify-start font-normal"
              aria-labelledby={`${id}-label ${id}-value`}
              aria-invalid={isMissing}
              aria-describedby={`${id}-help`}
              disabled={isDisabled || !choices.length}
            />
          }
        >
          <LibraryIcon aria-hidden className="text-muted-foreground" />
          <span id={`${id}-value`} className="flex min-w-0 items-center gap-2">
            {selected ? (
              <span className="truncate">{selected.name}</span>
            ) : (
              <span className="text-muted-foreground">
                {t({
                  message: "Pick a tag",
                  comment:
                    "Empty choice of the select of the document tags a new conversation searches",
                })}
              </span>
            )}
            {fallback && selected === fallback ? defaultBadge : null}
          </span>
          <ChevronDownIcon aria-hidden className="ml-auto text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            aria-label={label}
            value={selected?.id ?? ""}
            onValueChange={(next) => onChange(next === fallback?.id ? "" : next)}
          >
            {choices.map((option) => (
              <DropdownMenuRadioItem
                key={option.id}
                value={option.id}
                closeOnClick
                className="gap-2 px-2 py-2 pr-8"
              >
                <span className="truncate">{option.name}</span>
                {option === fallback ? defaultBadge : null}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {isMissing ? (
        <FieldError id={`${id}-help`}>
          <Trans>Pick the part of the knowledge base to search: this agent has no default.</Trans>
        </FieldError>
      ) : (
        <FieldDescription id={`${id}-help`}>
          <Trans>The agent searches only the part of the knowledge base with this tag.</Trans>
        </FieldDescription>
      )}
    </Field>
  )
}
