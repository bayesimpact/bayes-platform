import { createListenerMiddleware } from "@reduxjs/toolkit"
import { selectCurrentAgentData } from "@/common/features/agents/agents.selectors"
import { ADS } from "@/common/store/async-data-status"
import type { AppDispatch, RootState } from "@/common/store/types"
import { agentMessageFeedbackActions } from "./agent-message-feedback.slice"
import { listAgentMessageFeedbacks } from "./agent-message-feedback.thunks"

const listenerMiddleware = createListenerMiddleware<RootState, AppDispatch>()

function registerListeners() {
  // Refresh feedbacks when agents are loaded
  listenerMiddleware.startListening({
    actionCreator: agentMessageFeedbackActions.mount,
    effect: async (_, listenerApi) => {
      const state = listenerApi.getState()
      const agent = selectCurrentAgentData(state)
      if (!ADS.isFulfilled(agent)) return

      if (agent.value.type === "extraction") return
      await listenerApi.dispatch(listAgentMessageFeedbacks({ agentId: agent.value.id }))
    },
  })
}

export const agentMessageFeedbackMiddleware = { listenerMiddleware, registerListeners }
