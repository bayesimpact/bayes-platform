import type {
  BackofficeGlobalRoleKey,
  FeatureFlagKey,
  VertexLocation,
} from "@bayes-platform/api-contracts"
import { createAsyncThunk } from "@reduxjs/toolkit"
import type { RootState, ThunkExtraArg } from "@/common/store"
import { getApiErrorMessage } from "@/common/utils/api-error"

import type {
  AppManifest,
  AppOAuthClient,
  AppOAuthClientSecret,
  BackofficeAgentDetail,
  BackofficeAgentListFilters,
  BackofficeOrganization,
  BackofficeOrganizationDetail,
  BackofficeProjectDetail,
  BackofficeRbacCatalog,
  BackofficeUserDetail,
  CreateAppManifestInput,
  CreateCustomModelInput,
  CustomModels,
  MaintenanceJob,
  PaginatedBackofficeAgents,
  PaginatedBackofficeOrganizations,
  PaginatedBackofficeProjects,
  PaginatedBackofficeUsers,
  ProjectModel,
  TermsDocuments,
  UpdateAppManifestInput,
  UpdateCustomModelInput,
  UpdateTermsDocumentsInput,
} from "./backoffice.models"
import { type AgentRevisionLosingZone, ZoneConflictError } from "./backoffice.models"

type ThunkConfig = { state: RootState; extra: ThunkExtraArg }

const listOrganizations = createAsyncThunk<
  PaginatedBackofficeOrganizations,
  { page?: number; limit?: number; search?: string } | undefined,
  ThunkConfig
>("backoffice/fetchOrganizations", async (params, { extra: { services } }) => {
  return services.backoffice.listOrganizations(params ?? {})
})

const createOrganization = createAsyncThunk<BackofficeOrganization, { name: string }, ThunkConfig>(
  "backoffice/createOrganization",
  async (params, { extra: { services } }) => {
    try {
      return await services.backoffice.createOrganization(params)
    } catch (error) {
      // Surface the API's message (e.g. a missing permission) instead of axios' raw status line.
      throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
    }
  },
)

const getOrganization = createAsyncThunk<BackofficeOrganizationDetail, string, ThunkConfig>(
  "backoffice/getOrganization",
  async (organizationId, { extra: { services } }) => {
    return services.backoffice.getOrganization(organizationId)
  },
)

const listAgents = createAsyncThunk<
  PaginatedBackofficeAgents,
  | { page?: number; limit?: number; search?: string; filters?: BackofficeAgentListFilters }
  | undefined,
  ThunkConfig
>("backoffice/fetchAgents", async (params, { extra: { services } }) => {
  return services.backoffice.listAgents(params ?? {})
})

const getAgent = createAsyncThunk<BackofficeAgentDetail, string, ThunkConfig>(
  "backoffice/getAgent",
  async (agentId, { extra: { services } }) => {
    return services.backoffice.getAgent(agentId)
  },
)

const grantAgentConversationReviewer = createAsyncThunk<
  { agentId: string; email: string },
  { agentId: string; email: string },
  ThunkConfig
>("backoffice/grantAgentConversationReviewer", async (params, { extra: { services } }) => {
  try {
    await services.backoffice.grantAgentConversationReviewer(params)
  } catch (error) {
    throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
  }
  return params
})

const revokeAgentConversationReviewer = createAsyncThunk<
  { agentId: string; userId: string },
  { agentId: string; userId: string },
  ThunkConfig
>("backoffice/revokeAgentConversationReviewer", async (params, { extra: { services } }) => {
  try {
    await services.backoffice.revokeAgentConversationReviewer(params)
  } catch (error) {
    throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
  }
  return params
})

const listProjects = createAsyncThunk<
  PaginatedBackofficeProjects,
  { page?: number; limit?: number; search?: string } | undefined,
  ThunkConfig
>("backoffice/fetchProjects", async (params, { extra: { services } }) => {
  return services.backoffice.listProjects(params ?? {})
})

const getProject = createAsyncThunk<BackofficeProjectDetail, string, ThunkConfig>(
  "backoffice/getProject",
  async (projectId, { extra: { services } }) => {
    return services.backoffice.getProject(projectId)
  },
)

const listUsers = createAsyncThunk<
  PaginatedBackofficeUsers,
  { page?: number; limit?: number; search?: string } | undefined,
  ThunkConfig
>("backoffice/fetchUsers", async (params, { extra: { services } }) => {
  return services.backoffice.listUsers(params ?? {})
})

const getUser = createAsyncThunk<BackofficeUserDetail, string, ThunkConfig>(
  "backoffice/getUser",
  async (userId, { extra: { services } }) => {
    return services.backoffice.getUser(userId)
  },
)

const grantUserGlobalRole = createAsyncThunk<
  { userId: string; roleKey: BackofficeGlobalRoleKey },
  { userId: string; roleKey: BackofficeGlobalRoleKey },
  ThunkConfig
>("backoffice/grantUserGlobalRole", async (params, { extra: { services } }) => {
  try {
    await services.backoffice.grantUserGlobalRole(params)
  } catch (error) {
    throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
  }
  return params
})

const revokeUserGlobalRole = createAsyncThunk<
  { userId: string; roleKey: BackofficeGlobalRoleKey },
  { userId: string; roleKey: BackofficeGlobalRoleKey },
  ThunkConfig
>("backoffice/revokeUserGlobalRole", async (params, { extra: { services } }) => {
  try {
    await services.backoffice.revokeUserGlobalRole(params)
  } catch (error) {
    throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
  }
  return params
})

const getRbacCatalog = createAsyncThunk<BackofficeRbacCatalog, void, ThunkConfig>(
  "backoffice/getRbacCatalog",
  async (_, { extra: { services } }) => services.backoffice.getRbacCatalog(),
)

const addFeatureFlag = createAsyncThunk<
  { projectId: string; featureFlagKey: FeatureFlagKey },
  { projectId: string; featureFlagKey: FeatureFlagKey },
  ThunkConfig
>("backoffice/addFeatureFlag", async (params, { extra: { services } }) => {
  await services.backoffice.addFeatureFlag(params)
  return params
})

const removeFeatureFlag = createAsyncThunk<
  { projectId: string; featureFlagKey: FeatureFlagKey },
  { projectId: string; featureFlagKey: FeatureFlagKey },
  ThunkConfig
>("backoffice/removeFeatureFlag", async (params, { extra: { services } }) => {
  await services.backoffice.removeFeatureFlag(params)
  return params
})

const listTermsDocuments = createAsyncThunk<TermsDocuments, void, ThunkConfig>(
  "backoffice/listTermsDocuments",
  async (_, { extra: { services } }) => services.backoffice.listTermsDocuments(),
)

const updateTermsDocuments = createAsyncThunk<
  TermsDocuments,
  UpdateTermsDocumentsInput,
  ThunkConfig
>("backoffice/updateTermsDocuments", async (input, { extra: { services } }) =>
  services.backoffice.updateTermsDocuments(input),
)

const listAppManifests = createAsyncThunk<AppManifest[], void, ThunkConfig>(
  "backoffice/listAppManifests",
  async (_, { extra: { services } }) => services.backoffice.listAppManifests(),
)

const createAppManifest = createAsyncThunk<AppManifest, CreateAppManifestInput, ThunkConfig>(
  "backoffice/createAppManifest",
  async (input, { extra: { services } }) => services.backoffice.createAppManifest(input),
)

const updateAppManifest = createAsyncThunk<
  AppManifest,
  { appManifestId: string; input: UpdateAppManifestInput },
  ThunkConfig
>("backoffice/updateAppManifest", async (params, { extra: { services } }) =>
  services.backoffice.updateAppManifest(params),
)

const deleteAppManifest = createAsyncThunk<string, string, ThunkConfig>(
  "backoffice/deleteAppManifest",
  async (appManifestId, { extra: { services } }) => {
    await services.backoffice.deleteAppManifest(appManifestId)
    return appManifestId
  },
)

const getAppOAuthClient = createAsyncThunk<AppOAuthClient, string, ThunkConfig>(
  "backoffice/getAppOAuthClient",
  async (appManifestId, { extra: { services } }) =>
    services.backoffice.getAppOAuthClient(appManifestId),
)

const createAppOAuthClientSecret = createAsyncThunk<AppOAuthClientSecret, string, ThunkConfig>(
  "backoffice/createAppOAuthClientSecret",
  async (appManifestId, { extra: { services } }) =>
    services.backoffice.createAppOAuthClientSecret(appManifestId),
)

const listMaintenanceJobs = createAsyncThunk<MaintenanceJob[], void, ThunkConfig>(
  "backoffice/listMaintenanceJobs",
  async (_, { extra: { services } }) => services.backoffice.listMaintenanceJobs(),
)

const runMaintenanceJob = createAsyncThunk<MaintenanceJob, string, ThunkConfig>(
  "backoffice/runMaintenanceJob",
  async (jobKey, { extra: { services } }) => {
    try {
      return await services.backoffice.runMaintenanceJob(jobKey)
    } catch (error) {
      throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
    }
  },
)

const withApiError = async <Result>(call: () => Promise<Result>): Promise<Result> => {
  try {
    return await call()
  } catch (error) {
    if (error instanceof ZoneConflictError) throw error
    throw new Error(getApiErrorMessage(error, "Something went wrong, please try again."))
  }
}

const listProjectModels = createAsyncThunk<ProjectModel[], string, ThunkConfig>(
  "backoffice/listProjectModels",
  async (projectId, { extra: { services } }) => services.backoffice.listProjectModels(projectId),
)

/**
 * A change of zones that agent versions use is refused until confirmed: the thunk rejects with
 * those versions, which the page shows before it sends the change again with `confirm`.
 */
type ZoneChangeThunkConfig = ThunkConfig & {
  rejectValue: { revisionsLosingZone: AgentRevisionLosingZone[] }
}

const setProjectModel = createAsyncThunk<
  ProjectModel[],
  {
    projectId: string
    model: string
    enabled: boolean
    locations?: VertexLocation[]
    confirm?: boolean
  },
  ZoneChangeThunkConfig
>("backoffice/setProjectModel", async (params, { extra: { services }, rejectWithValue }) => {
  try {
    return await withApiError(() => services.backoffice.setProjectModel(params))
  } catch (error) {
    if (error instanceof ZoneConflictError)
      return rejectWithValue({ revisionsLosingZone: error.revisions })
    throw error
  }
})

const resetProjectModel = createAsyncThunk<
  ProjectModel[],
  { projectId: string; model: string; confirm?: boolean },
  ZoneChangeThunkConfig
>("backoffice/resetProjectModel", async (params, { extra: { services }, rejectWithValue }) => {
  try {
    return await withApiError(() => services.backoffice.resetProjectModel(params))
  } catch (error) {
    if (error instanceof ZoneConflictError)
      return rejectWithValue({ revisionsLosingZone: error.revisions })
    throw error
  }
})

const listCustomModels = createAsyncThunk<CustomModels, string, ThunkConfig>(
  "backoffice/listCustomModels",
  async (projectId, { extra: { services } }) => services.backoffice.listCustomModels(projectId),
)

const createCustomModel = createAsyncThunk<
  CustomModels,
  { projectId: string; input: CreateCustomModelInput },
  ThunkConfig
>("backoffice/createCustomModel", async (params, { extra: { services } }) =>
  withApiError(() => services.backoffice.createCustomModel(params)),
)

const updateCustomModel = createAsyncThunk<
  CustomModels,
  { projectId: string; customModelId: string; input: UpdateCustomModelInput },
  ThunkConfig
>("backoffice/updateCustomModel", async (params, { extra: { services } }) =>
  withApiError(() => services.backoffice.updateCustomModel(params)),
)

const deleteCustomModel = createAsyncThunk<
  CustomModels,
  { projectId: string; customModelId: string },
  ThunkConfig
>("backoffice/deleteCustomModel", async (params, { extra: { services } }) =>
  withApiError(() => services.backoffice.deleteCustomModel(params)),
)

export const backofficeThunks = {
  listOrganizations,
  getOrganization,
  createOrganization,
  listAgents,
  getAgent,
  grantAgentConversationReviewer,
  revokeAgentConversationReviewer,
  listProjects,
  getProject,
  listUsers,
  getUser,
  grantUserGlobalRole,
  revokeUserGlobalRole,
  getRbacCatalog,
  addFeatureFlag,
  removeFeatureFlag,
  listTermsDocuments,
  updateTermsDocuments,
  listAppManifests,
  createAppManifest,
  updateAppManifest,
  deleteAppManifest,
  getAppOAuthClient,
  createAppOAuthClientSecret,
  listMaintenanceJobs,
  runMaintenanceJob,
  listProjectModels,
  setProjectModel,
  resetProjectModel,
  listCustomModels,
  createCustomModel,
  updateCustomModel,
  deleteCustomModel,
}
