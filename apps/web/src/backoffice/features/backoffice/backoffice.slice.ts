import { createSlice, isAnyOf } from "@reduxjs/toolkit"
import { ADS, type AsyncData, defaultAsyncData } from "@/common/store/async-data-status"
import type {
  AppManifest,
  BackofficeAgentDetail,
  BackofficeAgentListFilters,
  BackofficeOrganizationDetail,
  BackofficeProjectDetail,
  BackofficeRbacCatalog,
  BackofficeUserDetail,
  CustomModels,
  MaintenanceJob,
  PaginatedBackofficeAgents,
  PaginatedBackofficeOrganizations,
  PaginatedBackofficeProjects,
  PaginatedBackofficeUsers,
  ProjectModel,
  TermsDocuments,
} from "./backoffice.models"
import { backofficeThunks } from "./backoffice.thunks"

interface ListQuery {
  page: number
  limit: number
  search: string
}

interface AgentsListQuery extends ListQuery {
  filters: BackofficeAgentListFilters
}

interface State {
  organizations: AsyncData<PaginatedBackofficeOrganizations>
  organizationsQuery: ListQuery
  organizationDetail: AsyncData<BackofficeOrganizationDetail>
  agents: AsyncData<PaginatedBackofficeAgents>
  agentsQuery: AgentsListQuery
  agentDetail: AsyncData<BackofficeAgentDetail>
  projects: AsyncData<PaginatedBackofficeProjects>
  projectsQuery: ListQuery
  projectDetail: AsyncData<BackofficeProjectDetail>
  users: AsyncData<PaginatedBackofficeUsers>
  usersQuery: ListQuery
  userDetail: AsyncData<BackofficeUserDetail>
  rbacCatalog: AsyncData<BackofficeRbacCatalog>
  termsDocuments: AsyncData<TermsDocuments>
  appManifests: AsyncData<AppManifest[]>
  maintenanceJobs: AsyncData<MaintenanceJob[]>
  projectModels: AsyncData<ProjectModel[]>
  customModels: AsyncData<CustomModels>
}

const defaultListQuery: ListQuery = { page: 0, limit: 10, search: "" }

const initialState: State = {
  organizations: defaultAsyncData,
  organizationsQuery: defaultListQuery,
  organizationDetail: defaultAsyncData,
  agents: defaultAsyncData,
  agentsQuery: { ...defaultListQuery, filters: {} },
  agentDetail: defaultAsyncData,
  projects: defaultAsyncData,
  projectsQuery: defaultListQuery,
  projectDetail: defaultAsyncData,
  users: defaultAsyncData,
  usersQuery: defaultListQuery,
  userDetail: defaultAsyncData,
  rbacCatalog: defaultAsyncData,
  termsDocuments: defaultAsyncData,
  appManifests: defaultAsyncData,
  maintenanceJobs: defaultAsyncData,
  projectModels: defaultAsyncData,
  customModels: defaultAsyncData,
}

const slice = createSlice({
  name: "backoffice",
  initialState,
  reducers: {
    mount: () => {},
    unmount: () => {},
    reset: () => initialState,
    organizationsPanelMount: () => {},
    organizationsPanelUnmount: () => {},
    agentsPanelMount: () => {},
    agentsPanelUnmount: () => {},
    projectsPanelMount: () => {},
    projectsPanelUnmount: () => {},
    usersPanelMount: () => {},
    usersPanelUnmount: () => {},
    rbacCatalogMount: () => {},
    rbacCatalogUnmount: () => {},
    appsPanelMount: () => {},
    appsPanelUnmount: () => {},
    maintenanceJobsPanelMount: () => {},
    maintenanceJobsPanelUnmount: () => {},
    workspaceModelsMount: () => {},
    workspaceModelsUnmount: (state) => {
      state.projectModels = defaultAsyncData
      state.customModels = defaultAsyncData
    },
    resetOrganizationDetail: (state) => {
      state.organizationDetail = defaultAsyncData
    },
    resetAgentDetail: (state) => {
      state.agentDetail = defaultAsyncData
    },
    resetProjectDetail: (state) => {
      state.projectDetail = defaultAsyncData
    },
    resetUserDetail: (state) => {
      state.userDetail = defaultAsyncData
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(backofficeThunks.listOrganizations.pending, (state, action) => {
        if (!ADS.isFulfilled(state.organizations)) {
          state.organizations.status = ADS.Loading
        }
        state.organizations.error = null
        state.organizationsQuery = {
          page: action.meta.arg?.page ?? state.organizationsQuery.page,
          limit: action.meta.arg?.limit ?? state.organizationsQuery.limit,
          search: action.meta.arg?.search ?? state.organizationsQuery.search,
        }
      })
      .addCase(backofficeThunks.listOrganizations.fulfilled, (state, action) => {
        state.organizations = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.listOrganizations.rejected, (state, action) => {
        state.organizations = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch organizations",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.getOrganization.pending, (state) => {
        state.organizationDetail.status = ADS.Loading
        state.organizationDetail.error = null
      })
      .addCase(backofficeThunks.getOrganization.fulfilled, (state, action) => {
        state.organizationDetail = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.getOrganization.rejected, (state, action) => {
        state.organizationDetail = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch organization",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.listAgents.pending, (state, action) => {
        if (!ADS.isFulfilled(state.agents)) {
          state.agents.status = ADS.Loading
        }
        state.agents.error = null
        state.agentsQuery = {
          page: action.meta.arg?.page ?? state.agentsQuery.page,
          limit: action.meta.arg?.limit ?? state.agentsQuery.limit,
          search: action.meta.arg?.search ?? state.agentsQuery.search,
          filters: action.meta.arg?.filters ?? state.agentsQuery.filters,
        }
      })
      .addCase(backofficeThunks.listAgents.fulfilled, (state, action) => {
        state.agents = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.listAgents.rejected, (state, action) => {
        state.agents = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch agents",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.getAgent.pending, (state) => {
        // A reload after a reviewer change keeps the page on screen.
        if (!ADS.isFulfilled(state.agentDetail)) state.agentDetail.status = ADS.Loading
        state.agentDetail.error = null
      })
      .addCase(backofficeThunks.getAgent.fulfilled, (state, action) => {
        state.agentDetail = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.getAgent.rejected, (state, action) => {
        state.agentDetail = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch agent",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.listProjects.pending, (state, action) => {
        if (!ADS.isFulfilled(state.projects)) {
          state.projects.status = ADS.Loading
        }
        state.projects.error = null
        state.projectsQuery = {
          page: action.meta.arg?.page ?? state.projectsQuery.page,
          limit: action.meta.arg?.limit ?? state.projectsQuery.limit,
          search: action.meta.arg?.search ?? state.projectsQuery.search,
        }
      })
      .addCase(backofficeThunks.listProjects.fulfilled, (state, action) => {
        state.projects = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.listProjects.rejected, (state, action) => {
        state.projects = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch projects",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.getProject.pending, (state) => {
        state.projectDetail.status = ADS.Loading
        state.projectDetail.error = null
      })
      .addCase(backofficeThunks.getProject.fulfilled, (state, action) => {
        state.projectDetail = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.getProject.rejected, (state, action) => {
        state.projectDetail = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch project",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.listUsers.pending, (state, action) => {
        if (!ADS.isFulfilled(state.users)) {
          state.users.status = ADS.Loading
        }
        state.users.error = null
        state.usersQuery = {
          page: action.meta.arg?.page ?? state.usersQuery.page,
          limit: action.meta.arg?.limit ?? state.usersQuery.limit,
          search: action.meta.arg?.search ?? state.usersQuery.search,
        }
      })
      .addCase(backofficeThunks.listUsers.fulfilled, (state, action) => {
        state.users = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.listUsers.rejected, (state, action) => {
        state.users = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch users",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.getUser.pending, (state) => {
        state.userDetail.status = ADS.Loading
        state.userDetail.error = null
      })
      .addCase(backofficeThunks.getUser.fulfilled, (state, action) => {
        state.userDetail = {
          status: ADS.Fulfilled,
          error: null,
          value: action.payload,
        }
      })
      .addCase(backofficeThunks.getUser.rejected, (state, action) => {
        state.userDetail = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch user",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.getRbacCatalog.pending, (state) => {
        if (!ADS.isFulfilled(state.rbacCatalog)) state.rbacCatalog.status = ADS.Loading
        state.rbacCatalog.error = null
      })
      .addCase(backofficeThunks.getRbacCatalog.fulfilled, (state, action) => {
        state.rbacCatalog = { status: ADS.Fulfilled, error: null, value: action.payload }
      })
      .addCase(backofficeThunks.getRbacCatalog.rejected, (state, action) => {
        state.rbacCatalog = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch RBAC catalog",
          value: null,
        }
      })

    builder.addCase(backofficeThunks.addFeatureFlag.fulfilled, (state, action) => {
      const { projectId, featureFlagKey } = action.payload
      if (ADS.isFulfilled(state.projects)) {
        const project = state.projects.value.projects.find((project) => project.id === projectId)
        if (project && !project.featureFlags.includes(featureFlagKey)) {
          project.featureFlags.push(featureFlagKey)
        }
      }
      if (ADS.isFulfilled(state.projectDetail) && state.projectDetail.value.id === projectId) {
        if (!state.projectDetail.value.featureFlags.includes(featureFlagKey)) {
          state.projectDetail.value.featureFlags.push(featureFlagKey)
        }
      }
      if (ADS.isFulfilled(state.organizationDetail)) {
        const project = state.organizationDetail.value.projects.find(
          (project) => project.id === projectId,
        )
        if (project && !project.featureFlags.includes(featureFlagKey)) {
          project.featureFlags.push(featureFlagKey)
        }
      }
    })

    builder.addCase(backofficeThunks.removeFeatureFlag.fulfilled, (state, action) => {
      const { projectId, featureFlagKey } = action.payload
      if (ADS.isFulfilled(state.projects)) {
        const project = state.projects.value.projects.find((project) => project.id === projectId)
        if (project) {
          project.featureFlags = project.featureFlags.filter((flag) => flag !== featureFlagKey)
        }
      }
      if (ADS.isFulfilled(state.projectDetail) && state.projectDetail.value.id === projectId) {
        state.projectDetail.value.featureFlags = state.projectDetail.value.featureFlags.filter(
          (flag) => flag !== featureFlagKey,
        )
      }
      if (ADS.isFulfilled(state.organizationDetail)) {
        const project = state.organizationDetail.value.projects.find(
          (project) => project.id === projectId,
        )
        if (project) {
          project.featureFlags = project.featureFlags.filter((flag) => flag !== featureFlagKey)
        }
      }
    })

    builder
      .addCase(backofficeThunks.listTermsDocuments.pending, (state) => {
        if (!ADS.isFulfilled(state.termsDocuments)) state.termsDocuments.status = ADS.Loading
        state.termsDocuments.error = null
      })
      .addCase(backofficeThunks.listTermsDocuments.fulfilled, (state, action) => {
        state.termsDocuments = { status: ADS.Fulfilled, error: null, value: action.payload }
      })
      .addCase(backofficeThunks.listTermsDocuments.rejected, (state, action) => {
        state.termsDocuments = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch terms documents",
          value: null,
        }
      })

    builder.addCase(backofficeThunks.updateTermsDocuments.fulfilled, (state, action) => {
      state.termsDocuments = { status: ADS.Fulfilled, error: null, value: action.payload }
    })

    builder
      .addCase(backofficeThunks.listAppManifests.pending, (state) => {
        if (!ADS.isFulfilled(state.appManifests)) state.appManifests.status = ADS.Loading
        state.appManifests.error = null
      })
      .addCase(backofficeThunks.listAppManifests.fulfilled, (state, action) => {
        state.appManifests = { status: ADS.Fulfilled, error: null, value: action.payload }
      })
      .addCase(backofficeThunks.listAppManifests.rejected, (state, action) => {
        state.appManifests = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch apps",
          value: null,
        }
      })

    builder
      .addCase(backofficeThunks.listMaintenanceJobs.pending, (state) => {
        if (!ADS.isFulfilled(state.maintenanceJobs)) state.maintenanceJobs.status = ADS.Loading
        state.maintenanceJobs.error = null
      })
      .addCase(backofficeThunks.listMaintenanceJobs.fulfilled, (state, action) => {
        state.maintenanceJobs = { status: ADS.Fulfilled, error: null, value: action.payload }
      })
      .addCase(backofficeThunks.listMaintenanceJobs.rejected, (state, action) => {
        state.maintenanceJobs = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch maintenance jobs",
          value: null,
        }
      })
      .addCase(backofficeThunks.runMaintenanceJob.fulfilled, (state, action) => {
        if (!ADS.isFulfilled(state.maintenanceJobs)) return
        state.maintenanceJobs.value = state.maintenanceJobs.value.map((job) =>
          job.key === action.payload.key ? action.payload : job,
        )
      })

    builder
      .addCase(backofficeThunks.listProjectModels.pending, (state) => {
        if (!ADS.isFulfilled(state.projectModels)) state.projectModels.status = ADS.Loading
        state.projectModels.error = null
      })
      .addCase(backofficeThunks.listProjectModels.rejected, (state, action) => {
        state.projectModels = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch models",
          value: null,
        }
      })
      .addCase(backofficeThunks.listCustomModels.pending, (state) => {
        if (!ADS.isFulfilled(state.customModels)) state.customModels.status = ADS.Loading
        state.customModels.error = null
      })
      .addCase(backofficeThunks.listCustomModels.rejected, (state, action) => {
        state.customModels = {
          status: ADS.Error,
          error: action.error.message || "Failed to fetch added models",
          value: null,
        }
      })
      .addMatcher(
        isAnyOf(
          backofficeThunks.listProjectModels.fulfilled,
          backofficeThunks.setProjectModel.fulfilled,
          backofficeThunks.resetProjectModel.fulfilled,
        ),
        (state, action) => {
          state.projectModels = { status: ADS.Fulfilled, error: null, value: action.payload }
        },
      )
      .addMatcher(
        isAnyOf(
          backofficeThunks.listCustomModels.fulfilled,
          backofficeThunks.createCustomModel.fulfilled,
          backofficeThunks.updateCustomModel.fulfilled,
          backofficeThunks.deleteCustomModel.fulfilled,
        ),
        (state, action) => {
          state.customModels = { status: ADS.Fulfilled, error: null, value: action.payload }
        },
      )
  },
})

export type { State as BackofficeState }
export const backofficeInitialState = initialState
export const backofficeActions = { ...slice.actions, ...backofficeThunks }
export const backofficeSlice = slice
