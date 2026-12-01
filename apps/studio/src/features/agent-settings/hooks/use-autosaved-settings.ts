import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useEffectEvent, useState } from "react"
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

/**
 * The form of the agent's settings, which saves itself to the draft as the person edits: after a
 * short pause, one save at a time, with only the settings that changed since the last save.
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
  const current = JSON.stringify(useWatch({ control: form.control }))
  const isChanged = current !== JSON.stringify(saved)
  const hasFailed = current === failure?.values
  // The values a save waits for, or `null` while none does: each new change starts the pause again.
  const waitingValues = canEdit && isChanged && !hasFailed && !update.isPending ? current : null

  const save = useEffectEvent(() => {
    void form.handleSubmit((values) => {
      const changes = draftChangesOf(values, saved)
      if (Object.keys(changes).length === 0) return setSaved(values)
      update.mutate(changes, {
        onSuccess: () => setSaved(values),
        onError: (error) =>
          setFailure({
            values: JSON.stringify(values),
            reason: error instanceof Error && error.message.trim() ? error.message : undefined,
          }),
      })
    })()
  })

  // The pause before a save is a timer, which an effect arms and each new change starts again.
  useEffect(() => {
    if (waitingValues === null) return
    const timer = setTimeout(save, AUTOSAVE_DELAY_IN_MILLISECONDS)
    return () => clearTimeout(timer)
  }, [waitingValues])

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
  }
}
