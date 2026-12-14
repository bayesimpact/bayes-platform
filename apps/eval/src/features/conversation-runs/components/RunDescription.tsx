import { Button } from "@bayes-platform/app-ui/components/button"
import type { ConversationRunParamsDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { PencilIcon, PlusIcon } from "lucide-react"
import { useRef, useState } from "react"
import { RunDescriptionForm } from "./RunDescriptionForm"

export type RunDescriptionProps = {
  runParams: ConversationRunParamsDto
  /** What a person or an MCP client wrote about the run. */
  description: string | null
  /** Whether the person may change it. */
  canUpdate: boolean
}

/**
 * The description of a run, on its page, which who may change the run writes, changes or clears.
 * A run with none shows nothing to the others.
 */
export function RunDescription({ runParams, description, canUpdate }: RunDescriptionProps) {
  const { t } = useLingui()
  const [isEditing, setIsEditing] = useState(false)
  // Once the form closes, the button that opens it again takes the focus, which would else fall to
  // the page: "add" when the run is left with no description, "edit" when it has one. The other
  // button may show for a moment first, until the page has the saved description.
  const focusTarget = useRef<"add" | "edit" | null>(null)
  const focusWhenShown = (target: "add" | "edit") => (button: HTMLButtonElement | null) => {
    if (button === null || focusTarget.current !== target) return
    focusTarget.current = null
    button.focus()
  }
  if (isEditing) {
    return (
      <RunDescriptionForm
        runParams={runParams}
        description={description}
        onDone={(descriptionLeft) => {
          focusTarget.current = descriptionLeft === null ? "add" : "edit"
          setIsEditing(false)
        }}
      />
    )
  }
  if (description === null) {
    return canUpdate ? (
      <div>
        <Button
          ref={focusWhenShown("add")}
          variant="outline"
          size="sm"
          onClick={() => setIsEditing(true)}
        >
          <PlusIcon data-icon="inline-start" aria-hidden />
          <Trans>Add a description</Trans>
        </Button>
      </div>
    ) : null
  }
  return (
    <div className="flex items-start gap-2">
      <p className="min-w-0 flex-1 text-sm whitespace-pre-wrap wrap-anywhere text-muted-foreground">
        {description}
      </p>
      {canUpdate ? (
        <Button
          ref={focusWhenShown("edit")}
          variant="ghost"
          size="icon-sm"
          onClick={() => setIsEditing(true)}
          aria-label={t`Edit the description`}
          title={t`Edit the description`}
        >
          <PencilIcon aria-hidden />
        </Button>
      ) : null}
    </div>
  )
}
