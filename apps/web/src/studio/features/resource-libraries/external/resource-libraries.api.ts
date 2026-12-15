import { ResourceLibrariesRoutes, type ResourceLibraryDto } from "@bayes-platform/api-contracts"
import { getAxiosInstance } from "@/external/axios"
import { putFileToSignedUrl } from "@/studio/features/documents/external/documents.mappers"
import type { ResourceLibrary } from "../resource-libraries.models"
import type { IResourceLibrariesSpi } from "../resource-libraries.spi"

export default {
  getAll: async ({ organizationId, projectId }) => {
    const axios = getAxiosInstance()
    const response = await axios.get<typeof ResourceLibrariesRoutes.getAll.response>(
      ResourceLibrariesRoutes.getAll.getPath({ organizationId, projectId }),
    )
    return response.data.data.map(toResourceLibrary)
  },
  createOne: async ({ organizationId, projectId }, payload) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof ResourceLibrariesRoutes.createOne.response>(
      ResourceLibrariesRoutes.createOne.getPath({ organizationId, projectId }),
      { payload } satisfies typeof ResourceLibrariesRoutes.createOne.request,
    )
    return toResourceLibrary(response.data.data)
  },
  updateOne: async ({ organizationId, projectId, resourceLibraryId }, payload) => {
    const axios = getAxiosInstance()
    await axios.patch(
      ResourceLibrariesRoutes.updateOne.getPath({ organizationId, projectId, resourceLibraryId }),
      { payload } satisfies typeof ResourceLibrariesRoutes.updateOne.request,
    )
  },
  deleteOne: async ({ organizationId, projectId, resourceLibraryId }) => {
    const axios = getAxiosInstance()
    await axios.delete(
      ResourceLibrariesRoutes.deleteOne.getPath({ organizationId, projectId, resourceLibraryId }),
    )
  },
  addResource: async ({ organizationId, projectId, resourceLibraryId }, payload) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof ResourceLibrariesRoutes.addResource.response>(
      ResourceLibrariesRoutes.addResource.getPath({ organizationId, projectId, resourceLibraryId }),
      { payload } satisfies typeof ResourceLibrariesRoutes.addResource.request,
    )
    return toResourceLibrary(response.data.data)
  },
  updateResource: async ({ organizationId, projectId, resourceLibraryId, resourceId }, payload) => {
    const axios = getAxiosInstance()
    const response = await axios.patch<typeof ResourceLibrariesRoutes.updateResource.response>(
      ResourceLibrariesRoutes.updateResource.getPath({
        organizationId,
        projectId,
        resourceLibraryId,
        resourceId,
      }),
      { payload } satisfies typeof ResourceLibrariesRoutes.updateResource.request,
    )
    return toResourceLibrary(response.data.data)
  },
  deleteResource: async ({ organizationId, projectId, resourceLibraryId, resourceId }) => {
    const axios = getAxiosInstance()
    await axios.delete(
      ResourceLibrariesRoutes.deleteResource.getPath({
        organizationId,
        projectId,
        resourceLibraryId,
        resourceId,
      }),
    )
  },
  // The server reserves the file and says where to send it; the browser sends the bytes straight
  // to storage. Only the id of the upload goes back to the API, in the resource.
  uploadResourceFile: async ({ organizationId, projectId }, file) => {
    const axios = getAxiosInstance()
    const response = await axios.post<typeof ResourceLibrariesRoutes.presignResourceFile.response>(
      ResourceLibrariesRoutes.presignResourceFile.getPath({ organizationId, projectId }),
      {
        payload: { fileName: file.name, mimeType: file.type, size: file.size },
      } satisfies typeof ResourceLibrariesRoutes.presignResourceFile.request,
    )
    const { fileId, uploadUrl } = response.data.data
    await putFileToSignedUrl({ uploadUrl, file })
    return { fileId, fileName: file.name, mimeType: file.type }
  },
} satisfies IResourceLibrariesSpi

export const toResourceLibrary = (dto: ResourceLibraryDto): ResourceLibrary => ({
  id: dto.id,
  title: dto.title,
  resources: dto.resources,
  organizationId: dto.organizationId,
  projectId: dto.projectId,
  createdAt: dto.createdAt,
  updatedAt: dto.updatedAt,
})
