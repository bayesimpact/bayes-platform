import { createAsyncThunk } from "@reduxjs/toolkit"
import { getCurrentId } from "@/common/features/helpers"
import type { RootState, ThunkExtraArg } from "@/common/store"
import { getApiErrorMessage } from "@/common/utils/api-error"
import type { AgentSettings } from "./agent-settings.models"

type ThunkConfig = { state: RootState; extra: ThunkExtraArg }

export const listAgentSettingsWithDraft = createAsyncThunk<
  AgentSettings[],
  { agentId: string },
  ThunkConfig
>("agentSettings/getAllWithDraft", async ({ agentId }, { extra: { services }, getState }) => {
  const state = getState()
  const organizationId = getCurrentId({ state, name: "organizationId" })
  const projectId = getCurrentId({ state, name: "projectId" })
  const params = { organizationId, projectId, agentId }
  return await services.agentSettings.getAllWithDraft(params)
})

export const restoreAgentSettings = createAsyncThunk<void, { revision: number }, ThunkConfig>(
  "agentSettings/restoreOne",
  async ({ revision }, { dispatch, extra: { services }, getState }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    const agentId = getCurrentId({ state, name: "agentId" })
    await services.agentSettings.restoreOne({ organizationId, projectId, agentId, revision })
    // The editor reloads its forms when the restore is fulfilled: the restored settings must be
    // in the store by then.
    await dispatch(listAgentSettingsWithDraft({ agentId }))
  },
)

// It rejects with the API's own message: an archived version, for example, cannot go to production.
export const setProductionAgentSettings = createAsyncThunk<
  void,
  { revision: number },
  ThunkConfig & { rejectValue: string }
>(
  "agentSettings/setProduction",
  async ({ revision }, { extra: { services }, getState, rejectWithValue }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    const agentId = getCurrentId({ state, name: "agentId" })
    try {
      await services.agentSettings.setProduction({ organizationId, projectId, agentId, revision })
    } catch (error) {
      return rejectWithValue(getApiErrorMessage(error, ""))
    }
  },
)

/**
 * Removes a revision from the history, or discards the draft. The API archives it: runs that
 * used it keep their label. `isDraft` only picks the notification.
 */
export const deleteAgentSettings = createAsyncThunk<
  void,
  { revision: number; isDraft: boolean },
  ThunkConfig
>("agentSettings/archiveOne", async ({ revision }, { extra: { services }, getState }) => {
  const state = getState()
  const organizationId = getCurrentId({ state, name: "organizationId" })
  const projectId = getCurrentId({ state, name: "projectId" })
  const agentId = getCurrentId({ state, name: "agentId" })
  await services.agentSettings.archiveOne({ organizationId, projectId, agentId, revision })
})

export const createAgentSettings = createAsyncThunk<
  void,
  {
    revision: number
    revisionName?: string
    revisionDesc?: string
    setAsProduction?: boolean
    onSuccess: () => void
  },
  ThunkConfig
>("agentSettings/createOne", async (payload, { extra: { services }, getState }) => {
  const { revision, ...publishPayload } = payload
  const state = getState()
  const organizationId = getCurrentId({ state, name: "organizationId" })
  const projectId = getCurrentId({ state, name: "projectId" })
  const agentId = getCurrentId({ state, name: "agentId" })
  await services.agentSettings.createOne(
    { organizationId, projectId, agentId, revision },
    publishPayload,
  )
})
