import { createSlice } from "@reduxjs/toolkit"
import { ADS, type AsyncData } from "@/common/store/async-data-status"
import type { Agent } from "../agents.models"
import type { AgentSettings } from "./agent-settings.models"
import { listAgentSettingsWithDraft } from "./agent-settings.thunks"

type DataType = Record<Agent["id"], AsyncData<AgentSettings[]>> // keyed by agentId

interface State {
  history: DataType
  latestHistoryRequestId: Record<Agent["id"], string>
}

const initialState: State = {
  history: {},
  latestHistoryRequestId: {},
}

const slice = createSlice({
  name: "agentSettings",
  initialState,
  reducers: {
    mount: () => {},
    unmount: () => {},
    reset: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(listAgentSettingsWithDraft.pending, (state, action) => {
        const agentId = action.meta.arg.agentId
        state.latestHistoryRequestId[agentId] = action.meta.requestId
        if (!state.history[agentId])
          state.history[agentId] = {
            status: ADS.Loading,
            value: null,
            error: null,
          }
      })
      .addCase(listAgentSettingsWithDraft.fulfilled, (state, action) => {
        const agentId = action.meta.arg.agentId
        if (state.latestHistoryRequestId[agentId] !== action.meta.requestId) return
        state.history[agentId] = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(listAgentSettingsWithDraft.rejected, (state, action) => {
        const agentId = action.meta.arg.agentId
        if (state.latestHistoryRequestId[agentId] !== action.meta.requestId) return
        state.history[agentId] = {
          status: ADS.Error,
          value: null,
          error: action.error.message || "Failed to load agent version history",
        }
      })
  },
})

export type { State as AgentSettingsState }
export const agentSettingsInitialState = initialState
export const agentSettingsActions = { ...slice.actions }
export const agentSettingsSlice = slice
