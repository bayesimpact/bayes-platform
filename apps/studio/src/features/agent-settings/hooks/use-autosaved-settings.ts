import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useUpdateDraftSettings } from "../api/mutations"
import { agentModelsQueryOptions } from "../api/queries"
import {
  type AgentSettingsFormValues,
  agentSettingsFormSchemaFor,
  draftChangesOf,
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

const isSame = (first: unknown, second: unknown): boolean =>
  JSON.stringify(first) === JSON.stringify(second)

/**
 * The form of the agent's settings, which saves itself to the draft as the person edits: after a
 * short pause, one save at a time, with only the settings that changed since the last save.
 * Before the form goes away, `flush` saves at once what waits for that pause.
 */
export function useAutosavedSettings(
  agent: AgentParamsDto,
  initialValues: AgentSettingsFormValues,
  canEdit: boolean,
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
  // The values a save just failed on, with why when the failure says: they wait for a change,
  // or for the person to try again.
  const [failure, setFailure] = useState<{ values: string; reason?: string } | null>(null)
  // Who asked for a save at once, and waits for its answer. Read and written when a save is
  // asked for or ends, never while rendering.
  const waiters = useRef<SaveWaiter[]>([])
  const current = JSON.stringify(useWatch({ control: form.control }))
  const isChanged = current !== JSON.stringify(saved)
  const hasFailed = current === failure?.values
  // The values a save waits for, or `null` while none does: each new change starts the pause again.
  const waitingValues = canEdit && isChanged && !hasFailed && !update.isPending ? current : null

  const answerWaiters = (isSaved: boolean) => {
    for (const waiter of waiters.current.splice(0)) waiter(isSaved)
  }

  /** Saves what the form holds beyond what the draft holds. */
  const save = () => {
    void form.handleSubmit(
      (values) => {
        const keep = () => {
          setSaved(values)
          const typed = form.getValues()
          // The person changed more while the save ran: who waits hears once the rest is saved,
          // which the pause below sends at once, or now when the rest is what a save failed on.
          if (isSame(typed, values)) answerWaiters(true)
          else if (JSON.stringify(typed) === failure?.values) answerWaiters(false)
        }
        const changes = draftChangesOf(values, saved)
        if (Object.keys(changes).length === 0) return keep()
        update.mutate(changes, {
          onSuccess: keep,
          onError: (error) => {
            setFailure({
              values: JSON.stringify(values),
              reason: error instanceof Error && error.message.trim() ? error.message : undefined,
            })
            answerWaiters(false)
          },
        })
      },
      () => answerWaiters(false),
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
    /** Why the API refused the last save, when it said: shown above the fields it concerns. */
    refusal: hasFailed ? failure?.reason : undefined,
    /** Tries the failed save again, after the usual pause: `undefined` when no save failed. */
    retry: hasFailed ? () => setFailure(null) : undefined,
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
      setFailure(null)
    },
  }
}
