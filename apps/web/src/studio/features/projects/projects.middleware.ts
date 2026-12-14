import { createListenerMiddleware, isAnyOf } from "@reduxjs/toolkit"
import { listAgents } from "@/common/features/agents/agents.thunks"
import { fetchMe } from "@/common/features/me/me.thunks"
import { notificationsActions } from "@/common/features/notifications/notifications.slice"
import { fetchOrganizations } from "@/common/features/organizations/organizations.thunks"
import { listProjects } from "@/common/features/projects/projects.thunks"
import type { AppDispatch, RootState } from "@/common/store/types"
import {
  addProjectAgentSessionCategory,
  CATEGORY_NAME_TAKEN,
  deleteProject,
  deleteProjectAgentSessionCategory,
  listProjectAgentSessionCategoryRevisions,
  updateProject,
  updateProjectAgentSessionCategory,
} from "./projects.thunks"

// Create typed listener middleware
const listenerMiddleware = createListenerMiddleware<RootState, AppDispatch>()

function registerListeners() {
  listenerMiddleware.startListening({
    matcher: isAnyOf(deleteProject.fulfilled, updateProject.fulfilled),
    effect: async (_, listenerApi) => {
      await Promise.all([
        listenerApi.dispatch(fetchMe()),
        listenerApi.dispatch(fetchOrganizations()),
      ])
      await listenerApi.dispatch(listProjects())
    },
  })

  listenerMiddleware.startListening({
    matcher: isAnyOf(
      addProjectAgentSessionCategory.fulfilled,
      updateProjectAgentSessionCategory.fulfilled,
      deleteProjectAgentSessionCategory.fulfilled,
    ),
    effect: async (_, listenerApi) => {
      await listenerApi.dispatch(listProjects())
    },
  })
  listenerMiddleware.startListening({
    // The agents hold a copy of the name of their categories.
    actionCreator: updateProjectAgentSessionCategory.fulfilled,
    effect: async (_, listenerApi) => {
      await listenerApi.dispatch(listAgents({ includeDrafts: true }))
    },
  })
  listenerMiddleware.startListening({
    actionCreator: addProjectAgentSessionCategory.fulfilled,
    effect: async (action, listenerApi) => {
      if (action.meta.arg.assignToAllConversationalAgents) {
        await listenerApi.dispatch(listAgents({ includeDrafts: true }))
      }
    },
  })
  // One success notification per change of a category.
  const categorySuccessNotifications = [
    [addProjectAgentSessionCategory.fulfilled, "project:notifications.conversationCategoryAdded"],
    [
      updateProjectAgentSessionCategory.fulfilled,
      "project:notifications.conversationCategoryUpdated",
    ],
    [
      deleteProjectAgentSessionCategory.fulfilled,
      "project:notifications.conversationCategoryRemoved",
    ],
  ] as const
  for (const [actionCreator, titleKey] of categorySuccessNotifications) {
    listenerMiddleware.startListening({
      actionCreator,
      effect: async (_, listenerApi) => {
        listenerApi.dispatch(notificationsActions.show({ titleKey, type: "success" }))
      },
    })
  }
  listenerMiddleware.startListening({
    matcher: isAnyOf(
      addProjectAgentSessionCategory.rejected,
      updateProjectAgentSessionCategory.rejected,
      deleteProjectAgentSessionCategory.rejected,
    ),
    effect: async (action, listenerApi) => {
      if (action.payload === CATEGORY_NAME_TAKEN) return
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "project:notifications.conversationCategoriesUpdateError",
          type: "error",
        }),
      )
    },
  })

  listenerMiddleware.startListening({
    actionCreator: listProjectAgentSessionCategoryRevisions.rejected,
    effect: async (_, listenerApi) => {
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "projectAdmin:agentSessionCategories.history.loadError",
          type: "error",
        }),
      )
    },
  })

  listenerMiddleware.startListening({
    actionCreator: updateProject.fulfilled,
    effect: async (_, listenerApi) => {
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "project:notifications.updated",
          type: "success",
        }),
      )
    },
  })
  listenerMiddleware.startListening({
    actionCreator: updateProject.rejected,
    effect: async (_, listenerApi) => {
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "project:notifications.updateError",
          type: "error",
        }),
      )
    },
  })

  listenerMiddleware.startListening({
    actionCreator: deleteProject.fulfilled,
    effect: async (action, listenerApi) => {
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "project:notifications.deleted",
          type: "success",
        }),
      )

      const onSuccess = action.meta.arg.onSuccess
      onSuccess?.()
    },
  })
  listenerMiddleware.startListening({
    actionCreator: deleteProject.rejected,
    effect: async (_, listenerApi) => {
      listenerApi.dispatch(
        notificationsActions.show({
          titleKey: "project:notifications.deleteError",
          type: "error",
        }),
      )
    },
  })
}

export const studioProjectsMiddleware = { listenerMiddleware, registerListeners }
