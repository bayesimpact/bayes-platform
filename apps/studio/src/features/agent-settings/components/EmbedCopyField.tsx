import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { CopyButton } from "@bayes-platform/app-ui/compositions/CopyButton"

export type EmbedCopyFieldProps = {
  /** What the text is, for screen readers. */
  label: string
  /** What the copy button says it copies. */
  copyLabel: string
  text: string
  /** A text of several lines, such as a snippet, shows whole; an address stays on one line. */
  isMultiline?: boolean
}

/**
 * A text to copy somewhere else, such as the snippet of an agent's widget, with its copy button.
 * The text is read, selected and copied, never edited.
 */
export function EmbedCopyField({
  label,
  copyLabel,
  text,
  isMultiline = false,
}: EmbedCopyFieldProps) {
  return (
    <div className="flex items-start gap-2">
      {isMultiline ? (
        <Textarea
          readOnly
          aria-label={label}
          value={text}
          rows={2}
          className="resize-none font-mono text-xs md:text-xs"
        />
      ) : (
        <Input readOnly aria-label={label} value={text} className="font-mono text-xs md:text-xs" />
      )}
      <CopyButton text={text} label={copyLabel} />
    </div>
  )
}
