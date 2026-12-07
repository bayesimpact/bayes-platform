import {
  AppsRoutes,
  BACKOFFICE_ZONE_CONFLICT_CODE,
  BackofficeRoutes,
  type BackofficeZoneConflictDto,
} from "@bayes-platform/api-contracts"
import { isAxiosError } from "axios"
import { getAxiosInstance } from "@/external/axios"
import {
  type CustomModels,
  toAppManifest,
  toBackofficeAgentDetail,
  toBackofficeOrganization,
  toBackofficeOrganizationDetail,
  toBackofficeProjectDetail,
  toBackofficeRbacCatalog,
  toBackofficeUserDetail,
  toCustomModel,
  toCustomModelType,
  toMaintenanceJob,
  toPaginatedBackofficeAgents,
  toPaginatedBackofficeOrganizations,
  toPaginatedBackofficeProjects,
  toPaginatedBackofficeUsers,
  toProjectModel,
  ZoneConflictError,
} from "../backoffice.models"
import type { IBackofficeSpi } from "../backoffice.spi"

export default {
  listOrganizations: async ({ page, limit, search }) => {
    const axios = getAxiosInstance()
    const queryParams: Record<string, string> = {}
    if (page !== undefined) queryParams.page = String(page)
    if (limit !== undefined) queryParams.limit = String(limit)
    if (search) queryParams.search = search

    const response = await axios.get<typeof BackofficeRoutes.listOrganizations.response>(
      BackofficeRoutes.listOrganizations.getPath(),
      { params: queryParams },
    )
    return toPaginatedBackofficeOrganizations(response.data.data)
  },
  getOrganization: async (organizationId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.getOrganization.response>(
      BackofficeRoutes.getOrganization.getPath({ organizationId }),
    )
    return toBackofficeOrganizationDetail(response.data.data)
  },
  createOrganization: async ({ name }) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof BackofficeRoutes.createOrganization.response>(
      BackofficeRoutes.createOrganization.getPath(),
      { payload: { name } } satisfies typeof BackofficeRoutes.createOrganization.request,
    )
    return toBackofficeOrganization(response.data.data)
  },
  listAgents: async ({ page, limit, search, filters }) => {
    const axios = getAxiosInstance()
    const queryParams: Record<string, string> = {}
    if (page !== undefined) queryParams.page = String(page)
    if (limit !== undefined) queryParams.limit = String(limit)
    if (search) queryParams.search = search
    for (const [filterKey, filterValue] of Object.entries(filters ?? {})) {
      if (filterValue) queryParams[filterKey] = filterValue
    }

    const response = await axios.get<typeof BackofficeRoutes.listAgents.response>(
      BackofficeRoutes.listAgents.getPath(),
      { params: queryParams },
    )
    return toPaginatedBackofficeAgents(response.data.data)
  },
  getAgent: async (agentId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.getAgent.response>(
      BackofficeRoutes.getAgent.getPath({ agentId }),
    )
    return toBackofficeAgentDetail(response.data.data)
  },
  listProjects: async ({ page, limit, search }) => {
    const axios = getAxiosInstance()
    const queryParams: Record<string, string> = {}
    if (page !== undefined) queryParams.page = String(page)
    if (limit !== undefined) queryParams.limit = String(limit)
    if (search) queryParams.search = search

    const response = await axios.get<typeof BackofficeRoutes.listProjects.response>(
      BackofficeRoutes.listProjects.getPath(),
      { params: queryParams },
    )
    return toPaginatedBackofficeProjects(response.data.data)
  },
  getProject: async (projectId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.getProject.response>(
      BackofficeRoutes.getProject.getPath({ projectId }),
    )
    return toBackofficeProjectDetail(response.data.data)
  },
  grantAgentConversationReviewer: async ({ agentId, email }) => {
    const axios = getAxiosInstance()
    await axios.post(BackofficeRoutes.grantAgentConversationReviewer.getPath({ agentId }), {
      payload: { email },
    } satisfies typeof BackofficeRoutes.grantAgentConversationReviewer.request)
  },
  revokeAgentConversationReviewer: async ({ agentId, userId }) => {
    const axios = getAxiosInstance()
    await axios.delete(
      BackofficeRoutes.revokeAgentConversationReviewer.getPath({ agentId, userId }),
    )
  },
  listUsers: async ({ page, limit, search }) => {
    const axios = getAxiosInstance()
    const queryParams: Record<string, string> = {}
    if (page !== undefined) queryParams.page = String(page)
    if (limit !== undefined) queryParams.limit = String(limit)
    if (search) queryParams.search = search

    const response = await axios.get<typeof BackofficeRoutes.listUsers.response>(
      BackofficeRoutes.listUsers.getPath(),
      { params: queryParams },
    )
    return toPaginatedBackofficeUsers(response.data.data)
  },
  getUser: async (userId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.getUser.response>(
      BackofficeRoutes.getUser.getPath({ userId }),
    )
    return toBackofficeUserDetail(response.data.data)
  },
  grantUserGlobalRole: async ({ userId, roleKey }) => {
    const axios = getAxiosInstance()
    await axios.post(BackofficeRoutes.grantUserGlobalRole.getPath({ userId }), {
      payload: { roleKey },
    } satisfies typeof BackofficeRoutes.grantUserGlobalRole.request)
  },
  revokeUserGlobalRole: async ({ userId, roleKey }) => {
    const axios = getAxiosInstance()
    await axios.delete(BackofficeRoutes.revokeUserGlobalRole.getPath({ userId, roleKey }))
  },
  getRbacCatalog: async () => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.getRbacCatalog.response>(
      BackofficeRoutes.getRbacCatalog.getPath(),
    )
    return toBackofficeRbacCatalog(response.data.data)
  },
  addFeatureFlag: async ({ projectId, featureFlagKey }) => {
    const axios = getAxiosInstance()
    await axios.post(BackofficeRoutes.addFeatureFlag.getPath({ projectId }), {
      payload: { featureFlagKey },
    } satisfies typeof BackofficeRoutes.addFeatureFlag.request)
  },
  removeFeatureFlag: async ({ projectId, featureFlagKey }) => {
    const axios = getAxiosInstance()
    await axios.delete(BackofficeRoutes.removeFeatureFlag.getPath({ projectId, featureFlagKey }))
  },
  listTermsDocuments: async () => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.listTermsDocuments.response>(
      BackofficeRoutes.listTermsDocuments.getPath(),
    )
    return response.data.data.documents
  },
  updateTermsDocuments: async (input) => {
    const axios = getAxiosInstance()
    const response = await axios.put<typeof BackofficeRoutes.updateTermsDocuments.response>(
      BackofficeRoutes.updateTermsDocuments.getPath(),
      {
        payload: input,
      } satisfies typeof BackofficeRoutes.updateTermsDocuments.request,
    )
    return response.data.data.documents
  },
  listAppManifests: async () => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof AppsRoutes.getAll.response>(AppsRoutes.getAll.getPath())
    return response.data.data.map(toAppManifest)
  },
  createAppManifest: async (input) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof AppsRoutes.createOne.response>(
      AppsRoutes.createOne.getPath(),
      { payload: input } satisfies typeof AppsRoutes.createOne.request,
    )
    return toAppManifest(response.data.data)
  },
  updateAppManifest: async ({ appManifestId, input }) => {
    const axios = getAxiosInstance()
    const response = await axios.patch<typeof AppsRoutes.updateOne.response>(
      AppsRoutes.updateOne.getPath({ appManifestId }),
      { payload: input } satisfies typeof AppsRoutes.updateOne.request,
    )
    return toAppManifest(response.data.data)
  },
  deleteAppManifest: async (appManifestId) => {
    const axios = getAxiosInstance()
    await axios.delete(AppsRoutes.deleteOne.getPath({ appManifestId }))
  },
  listMaintenanceJobs: async () => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.listMaintenanceJobs.response>(
      BackofficeRoutes.listMaintenanceJobs.getPath(),
    )
    return response.data.data.jobs.map(toMaintenanceJob)
  },
  runMaintenanceJob: async (jobKey) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof BackofficeRoutes.runMaintenanceJob.response>(
      BackofficeRoutes.runMaintenanceJob.getPath({ jobKey }),
    )
    return toMaintenanceJob(response.data.data)
  },
  listProjectModels: async (projectId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.listProjectModels.response>(
      BackofficeRoutes.listProjectModels.getPath({ projectId }),
    )
    return response.data.data.models.map(toProjectModel)
  },
  setProjectModel: async ({ projectId, model, enabled, locations, confirm }) =>
    withZoneConflict(async () => {
      const axios = getAxiosInstance()
      const response = await axios.put<typeof BackofficeRoutes.setProjectModel.response>(
        BackofficeRoutes.setProjectModel.getPath({ projectId }),
        {
          payload: {
            model,
            enabled,
            ...(locations ? { locations } : {}),
            ...(confirm ? { confirm } : {}),
          },
        } satisfies typeof BackofficeRoutes.setProjectModel.request,
      )
      return response.data.data.models.map(toProjectModel)
    }),
  resetProjectModel: async ({ projectId, model, confirm }) =>
    withZoneConflict(async () => {
      const axios = getAxiosInstance()
      const response = await axios.post<typeof BackofficeRoutes.resetProjectModel.response>(
        BackofficeRoutes.resetProjectModel.getPath({ projectId }),
        {
          payload: { model, ...(confirm ? { confirm } : {}) },
        } satisfies typeof BackofficeRoutes.resetProjectModel.request,
      )
      return response.data.data.models.map(toProjectModel)
    }),
  listCustomModels: async (projectId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof BackofficeRoutes.listCustomModels.response>(
      BackofficeRoutes.listCustomModels.getPath({ projectId }),
    )
    return toCustomModels(response.data.data)
  },
  createCustomModel: async ({ projectId, input }) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof BackofficeRoutes.createCustomModel.response>(
      BackofficeRoutes.createCustomModel.getPath({ projectId }),
      { payload: input } satisfies typeof BackofficeRoutes.createCustomModel.request,
    )
    return toCustomModels(response.data.data)
  },
  updateCustomModel: async ({ projectId, customModelId, input }) => {
    const axios = getAxiosInstance()
    const response = await axios.patch<typeof BackofficeRoutes.updateCustomModel.response>(
      BackofficeRoutes.updateCustomModel.getPath({ projectId, customModelId }),
      { payload: input } satisfies typeof BackofficeRoutes.updateCustomModel.request,
    )
    return toCustomModels(response.data.data)
  },
  deleteCustomModel: async ({ projectId, customModelId }) => {
    const axios = getAxiosInstance()
    const response = await axios.delete<typeof BackofficeRoutes.deleteCustomModel.response>(
      BackofficeRoutes.deleteCustomModel.getPath({ projectId, customModelId }),
    )
    return toCustomModels(response.data.data)
  },
  getAppOAuthClient: async (appManifestId) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof AppsRoutes.getOAuthClient.response>(
      AppsRoutes.getOAuthClient.getPath({ appManifestId }),
    )
    const client = response.data.data
    return {
      clientId: client.clientId,
      issuer: client.issuer,
      authorizationEndpoint: client.authorizationEndpoint,
      resource: client.resource,
    }
  },
  createAppOAuthClientSecret: async (appManifestId) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof AppsRoutes.createOAuthClientSecret.response>(
      AppsRoutes.createOAuthClientSecret.getPath({ appManifestId }),
    )
    return {
      clientId: response.data.data.clientId,
      clientSecret: response.data.data.clientSecret,
    }
  },
} satisfies IBackofficeSpi

function toCustomModels(
  data: (typeof BackofficeRoutes.listCustomModels.response)["data"],
): CustomModels {
  return {
    customModels: data.customModels.map(toCustomModel),
    types: data.types.map(toCustomModelType),
  }
}

/** Turns the 409 of a change of zones that agent versions use into a `ZoneConflictError`. */
async function withZoneConflict<Result>(call: () => Promise<Result>): Promise<Result> {
  try {
    return await call()
  } catch (error) {
    const data: unknown = isAxiosError(error) ? error.response?.data : undefined
    if (isZoneConflict(data)) throw new ZoneConflictError(data.revisions)
    throw error
  }
}

function isZoneConflict(data: unknown): data is BackofficeZoneConflictDto {
  return (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    data.code === BACKOFFICE_ZONE_CONFLICT_CODE &&
    "revisions" in data &&
    Array.isArray(data.revisions)
  )
}
