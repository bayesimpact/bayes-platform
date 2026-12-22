import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { ApiError } from "@/lib/api-client"
import { useUpdateDraftSettings } from "../api/mutations"
import { agentModelsQueryOptions } from "../api/queries"
import { hasPriorityTier } from "../model-choices"
import {
  type AgentSettingsFormValues,
  agentSettingsFormSchemaFor,
  draftChangesOf,
  isDocumentTagFilterHidden,
  isSame,
} from "../schemas"

/** How long the person must pause before a change is saved. */
const AUTOSAVE_DELAY_IN_MILLISECONDS = 700

/**
 * Where the panel stands with its changes: the draft holds them all, a save is on its way, or
 * they cannot be saved as they are (a value the rules refuse, a request that failed).
 */
export type SaveState = "saved" | "saving" | "unsaved"

/** Who waits to hear whether the draft holds the form. */
type SaveWaiter = (isSaved: boolean) => void

/**
 * The form of the agent's settings, which saves itself to the draft as the person edits: after a
 * short pause, one save at a time, with only the settings that changed since the last save.
 * Before the form goes away, `flush` saves at once what waits for that pause.
 */
export function useAutosavedSettings(
  agent: AgentParamsDto,
  initialValues: AgentSettingsFormValues,
  canEdit: boolean,
  {
    hasPromptVariables,
    hasPriorityCalls,
  }: { hasPromptVariables: boolean; hasPriorityCalls: boolean },
) {
  // useQuery: the catalog adds one rule, the range of the temperature, once it is known; the
  // form does not wait for it.
  const { data: catalog } = useQuery(agentModelsQueryOptions(agent))
  const form = useForm({
    resolver: zodResolver(agentSettingsFormSchemaFor(catalog)),
    defaultValues: initialValues,
    mode: "onChange",
  })
  const update = useUpdateDraftSettings(agent)
  // What the draft holds: the form is compared with it, never with its own dirty state, which a
  // save does not reset.
  const [saved, setSaved] = useState(initialValues)
  const { t } = useLingui()
  // The values a save just failed on: they wait for a change, or for the person to try again.
  const [failedValues, setFailedValues] = useState<string | null>(null)
  // Who asked for a save at once, and waits for its answer. Read and written when a save is
  // asked for or ends, never while rendering.
  const waiters = useRef<SaveWaiter[]>([])
  const current = JSON.stringify(useWatch({ control: form.control }))
  const isChanged = current !== JSON.stringify(saved)
  const hasFailed = current === failedValues
  // The values a save waits for, or `null` while none does: each new change starts the pause again.
  const waitingValues = canEdit && isChanged && !hasFailed && !update.isPending ? current : null

  const answerWaiters = (isSaved: boolean) => {
    for (const waiter of waiters.current.splice(0)) waiter(isSaved)
  }

  /**
   * Sends to the draft what these values hold beyond it. `typed` is the form as it stands when
   * the values leave out a JSON Schema the person has not finished: that text stays unsaved.
   */
  const send = (submitted: AgentSettingsFormValues, typed?: AgentSettingsFormValues) => {
    // The former Model tab also switched off a hidden priority tier when a
    // model setting was edited after the workspace lost access to it.
    const changes = draftChangesOf(submitted, saved, { hasPromptVariables })
    const changedModelSettings =
      changes.model !== undefined ||
      changes.providerOptions !== undefined ||
      changes.embeddingModel !== undefined ||
      changes.dictationModel !== undefined ||
      changes.readAloudModel !== undefined
    const clearPriority =
      submitted.priorityCallsEnabled &&
      changedModelSettings &&
      (!hasPriorityCalls || (catalog && !hasPriorityTier(catalog, submitted)))
    if (clearPriority) {
      changes.priorityCallsEnabled = false
      form.setValue("priorityCallsEnabled", false)
    }
    // A filter the draft holds for an agent with one tag has no switch: the save that takes it
    // away turns it off in the form, so its removal is sent once.
    const clearTagFilter =
      changes.documentTagFilter === null && isDocumentTagFilterHidden(submitted)
    if (clearTagFilter) form.setValue("documentTagFilterEnabled", false)
    const values = {
      ...submitted,
      priorityCallsEnabled: clearPriority ? false : submitted.priorityCallsEnabled,
      documentTagFilterEnabled: clearTagFilter ? false : submitted.documentTagFilterEnabled,
    }
    // What the form holds once these values are saved.
    const held = typed
      ? {
          ...typed,
          priorityCallsEnabled: values.priorityCallsEnabled,
          documentTagFilterEnabled: values.documentTagFilterEnabled,
        }
      : values
    const keep = () => {
      setSaved(values)
      const now = form.getValues()
      // The person changed more while the save ran: who waits hears once the rest is saved,
      // which the pause below sends at once, or now when the rest is what a save failed on.
      // With a schema still unfinished, the draft does not hold the form.
      if (isSame(now, held)) answerWaiters(typed === undefined)
      else if (JSON.stringify(now) === failedValues) answerWaiters(false)
    }
    if (Object.keys(changes).length === 0) return keep()
    update.mutate(changes, {
      onSuccess: keep,
      onError: (error) => {
        // The foot of the panel keeps the changes unsaved, with its retry.
        toast.error(t`These changes could not be saved. Try again.`, {
          description:
            error instanceof ApiError && error.body && error.status < 500
              ? error.message
              : undefined,
        })
        setFailedValues(JSON.stringify(held))
        answerWaiters(false)
      },
    })
  }

  /** Saves what the form holds beyond what the draft holds. */
  const save = () => {
    void form.handleSubmit(
      (submitted) => send(submitted),
      () => {
        // A JSON Schema still being typed keeps its own field unsaved, never the other settings:
        // they are saved with the schema the draft holds, when the rules accept them.
        const typed = form.getValues()
        const rest =
          typeof typed.outputJsonSchema === "string"
            ? agentSettingsFormSchemaFor(catalog).safeParse({
                ...typed,
                outputJsonSchema: saved.outputJsonSchema,
              })
            : undefined
        if (rest?.success) send(rest.data, typed)
        else answerWaiters(false)
      },
    )()
  }

  const saveAfterPause = useEffectEvent(save)
  // The pause before a save is a timer, which an effect arms and each new change starts again.
  // With someone waiting for the draft to hold the form, there is no pause.
  useEffect(() => {
    if (waitingValues === null) return
    const pause = waiters.current.length > 0 ? 0 : AUTOSAVE_DELAY_IN_MILLISECONDS
    const timer = setTimeout(saveAfterPause, pause)
    return () => clearTimeout(timer)
  }, [waitingValues])

  const releaseWaiters = useEffectEvent(() => answerWaiters(true))
  // The form going away is seen by the cleanup of an effect alone: who waits for a save, such as
  // a page about to change, must not wait for ever on a form that is gone.
  useEffect(() => () => releaseWaiters(), [])

  const state: SaveState = !isChanged
    ? "saved"
    : hasFailed || !form.formState.isValid
      ? "unsaved"
      : "saving"
  return {
    form,
    state,
    /** Tries the failed save again, after the usual pause: `undefined` when no save failed. */
    retry: hasFailed ? () => setFailedValues(null) : undefined,
    /**
     * Saves at once what waits for its pause, then answers whether the draft holds the form. A
     * save on its way answers when it ends; values a save failed on are not sent again.
     */
    flush: (onSettled: SaveWaiter) => {
      if (!canEdit || !isChanged) return onSettled(true)
      if (hasFailed) return onSettled(false)
      waiters.current.push(onSettled)
      if (!update.isPending) save()
    },
    /** Puts the form back on what the draft holds. */
    discard: () => {
      form.reset(saved)
      setFailedValues(null)
    },
  }
}
