import { createAsyncThunk } from "@reduxjs/toolkit"
import type { RootState, ThunkExtraArg } from "@/common/store"
import { isApiConflict } from "@/common/utils/api-error"
import { getCurrentId } from "../../../common/features/helpers"
import type {
  Project,
  ProjectAgentSessionCategory,
  ProjectAgentSessionCategoryRevision,
} from "../../../common/features/projects/projects.models"

type ThunkConfig = { state: RootState; extra: ThunkExtraArg }

export const createProject = createAsyncThunk<
  Project,
  {
    organizationId: string
    payload: Pick<Project, "name">
    onSuccess?: (projectId: string) => void
  },
  ThunkConfig
>("projects/create", async ({ organizationId, payload }, { extra: { services } }) => {
  return await services.projects.createOne({ organizationId }, payload)
})

export const updateProject = createAsyncThunk<
  void,
  {
    payload: Pick<Project, "name"> &
      Partial<Pick<Project, "conversationRetentionDays" | "conversationStorage">> & {
        /** Erases the text of the public conversations kept so far. It cannot be undone. */
        eraseKeptPublicConversations?: boolean
      }
  },
  ThunkConfig
>("projects/update", async ({ payload }, { extra: { services }, getState }) => {
  const state = getState()
  const organizationId = getCurrentId({ state, name: "organizationId" })
  const projectId = getCurrentId({ state, name: "projectId" })
  const params = { organizationId, projectId }
  await services.projects.updateOne(params, payload)
})

export const deleteProject = createAsyncThunk<void, { onSuccess?: () => void }, ThunkConfig>(
  "projects/delete",
  async ({ onSuccess }, { extra: { services }, getState }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    const params = { organizationId, projectId }
    await services.projects.deleteOne(params)
    if (onSuccess) onSuccess()
  },
)

export const addProjectAgentSessionCategory = createAsyncThunk<
  ProjectAgentSessionCategory,
  { name: string; description: string | null; assignToAllConversationalAgents: boolean },
  ThunkConfig
>(
  "projects/addProjectAgentSessionCategory",
  async (
    { name, description, assignToAllConversationalAgents },
    { extra: { services }, getState },
  ) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    return await services.projects.addProjectAgentSessionCategory(
      { organizationId, projectId },
      { name, description, assignToAllConversationalAgents },
    )
  },
)

/** The API refused a new name: another category of the project, or of an agent, has it. */
export const CATEGORY_NAME_TAKEN = "category-name-taken"

export const updateProjectAgentSessionCategory = createAsyncThunk<
  ProjectAgentSessionCategory,
  { categoryId: string; name: string; description: string | null },
  ThunkConfig & { rejectValue: typeof CATEGORY_NAME_TAKEN }
>(
  "projects/updateProjectAgentSessionCategory",
  async ({ categoryId, name, description }, { extra: { services }, getState, rejectWithValue }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    try {
      return await services.projects.updateProjectAgentSessionCategory(
        { organizationId, projectId, categoryId },
        { name, description },
      )
    } catch (error) {
      if (isApiConflict(error)) return rejectWithValue(CATEGORY_NAME_TAKEN)
      throw error
    }
  },
)

/** The revisions of a category, the newest first. The history panel keeps them while it is open. */
export const listProjectAgentSessionCategoryRevisions = createAsyncThunk<
  ProjectAgentSessionCategoryRevision[],
  { categoryId: string },
  ThunkConfig
>(
  "projects/listProjectAgentSessionCategoryRevisions",
  async ({ categoryId }, { extra: { services }, getState }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    return await services.projects.getProjectAgentSessionCategoryRevisions({
      organizationId,
      projectId,
      categoryId,
    })
  },
)

export const deleteProjectAgentSessionCategory = createAsyncThunk<
  void,
  { categoryId: string },
  ThunkConfig
>(
  "projects/deleteProjectAgentSessionCategory",
  async ({ categoryId }, { extra: { services }, getState }) => {
    const state = getState()
    const organizationId = getCurrentId({ state, name: "organizationId" })
    const projectId = getCurrentId({ state, name: "projectId" })
    await services.projects.deleteProjectAgentSessionCategory({
      organizationId,
      projectId,
      categoryId,
    })
  },
)
