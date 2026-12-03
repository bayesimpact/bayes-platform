import { RESOURCE_FIELD_LIMITS } from "@bayes-platform/api-contracts"
import type { McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"
import type { McpCaller } from "./mcp-agent-tools.service"
import type { McpResourceLibraryToolsService } from "./mcp-resource-library-tools.service"
import { toolResult } from "./mcp-tool-result"

export const RESOURCE_LIBRARY_MCP_INSTRUCTIONS = [
  "Resource libraries hold links that conversation agents share with users. Call list_resource_libraries with a project's id to see its libraries and their resources, and whether you can change them.",
  "create_resource_library, update_resource_library and delete_resource_library manage the libraries; add_resource, update_resource and delete_resource manage the resources of a library. A resource added here is always a link (url): files are uploaded in the studio, and their title, description and hints can then be changed here.",
  "Changes apply at once to every agent that uses the library: there is no draft to publish.",
].join(" ")

// Same convention as the agent tools: loose outputs, so a client that listed the tools before a
// release that adds a field still accepts the answers.
const resourceSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  matchingHints: z.string().nullable(),
  linkType: z.enum(["url", "file"]),
  url: z.string().nullable(),
  fileName: z.string().nullable(),
})

const resourceLibrarySchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  resources: z.array(resourceSchema),
  canUpdate: z.boolean(),
  canDelete: z.boolean(),
  studioUrl: z.string().nullable(),
})

const projectIdInput = z.uuid().describe("Id of the project, from list_projects.")
const resourceLibraryIdInput = z
  .uuid()
  .describe("Id of the resource library, from list_resource_libraries.")
const resourceIdInput = z.uuid().describe("Id of the resource, from list_resource_libraries.")
const libraryTitleInput = z.string().trim().min(1).max(200).describe("Name of the library.")

const resourceTitleInput = z
  .string()
  .trim()
  .min(RESOURCE_FIELD_LIMITS.title.min)
  .max(RESOURCE_FIELD_LIMITS.title.max)
  .describe("Title of the resource, as users see it.")
const resourceDescriptionInput = z
  .string()
  .trim()
  .max(RESOURCE_FIELD_LIMITS.description.max)
  .describe("What the resource is, as users see it.")
const resourceMatchingHintsInput = z
  .string()
  .trim()
  .max(RESOURCE_FIELD_LIMITS.matchingHints.max)
  .describe(
    "Only read by the agent, never shown to users: keywords, synonyms or 'use when...' guidance that help it pick this resource.",
  )
const resourceUrlInput = z.url().describe("Address of the resource.")

const libraryOutput = z.looseObject({ resourceLibrary: resourceLibrarySchema })

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const

export function registerResourceLibraryTools(
  server: McpServer,
  { caller, toolsService }: { caller: McpCaller; toolsService: McpResourceLibraryToolsService },
): void {
  server.registerTool(
    "list_resource_libraries",
    {
      title: "List resource libraries",
      description:
        "Lists the resource libraries of a project with their resources, whether you can change and delete them, and whether you can create new ones (canCreate).",
      inputSchema: z.object({ projectId: projectIdInput }),
      outputSchema: z.looseObject({
        resourceLibraries: z.array(resourceLibrarySchema),
        canCreate: z.boolean(),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ projectId }) =>
      toolResult(await toolsService.listResourceLibraries(caller, projectId), (value) => value),
  )

  server.registerTool(
    "create_resource_library",
    {
      title: "Create resource library",
      description:
        "Creates an empty resource library in a project. Add resources with add_resource, and pick the library in an agent's settings in the studio.",
      inputSchema: z.object({ projectId: projectIdInput, title: libraryTitleInput }),
      outputSchema: libraryOutput,
      annotations: writeAnnotations,
    },
    async (input) =>
      toolResult(await toolsService.createResourceLibrary(caller, input), (resourceLibrary) => ({
        resourceLibrary,
      })),
  )

  server.registerTool(
    "update_resource_library",
    {
      title: "Rename resource library",
      description: "Renames a resource library.",
      inputSchema: z.object({
        projectId: projectIdInput,
        resourceLibraryId: resourceLibraryIdInput,
        title: libraryTitleInput.describe("New name of the library."),
      }),
      outputSchema: libraryOutput,
      annotations: { ...writeAnnotations, idempotentHint: true },
    },
    async (input) =>
      toolResult(await toolsService.updateResourceLibrary(caller, input), (resourceLibrary) => ({
        resourceLibrary,
      })),
  )

  server.registerTool(
    "delete_resource_library",
    {
      title: "Delete resource library",
      description:
        "Deletes a resource library and all its resources, and removes it from the agents that use it. This cannot be undone.",
      inputSchema: z.object({
        projectId: projectIdInput,
        resourceLibraryId: resourceLibraryIdInput,
      }),
      outputSchema: z.looseObject({ deletedResourceLibraryId: z.string() }),
      annotations: { ...writeAnnotations, destructiveHint: true, idempotentHint: true },
    },
    async (input) =>
      toolResult(await toolsService.deleteResourceLibrary(caller, input), ({ id }) => ({
        deletedResourceLibraryId: id,
      })),
  )

  server.registerTool(
    "add_resource",
    {
      title: "Add resource",
      description:
        "Adds a link to a resource library. Returns the library with its resources, the new one last.",
      inputSchema: z.object({
        projectId: projectIdInput,
        resourceLibraryId: resourceLibraryIdInput,
        title: resourceTitleInput,
        description: resourceDescriptionInput.optional(),
        matchingHints: resourceMatchingHintsInput.optional(),
        url: resourceUrlInput,
      }),
      outputSchema: libraryOutput,
      annotations: writeAnnotations,
    },
    async (input) =>
      toolResult(await toolsService.addResource(caller, input), (resourceLibrary) => ({
        resourceLibrary,
      })),
  )

  server.registerTool(
    "update_resource",
    {
      title: "Update resource",
      description:
        "Changes a resource of a library. Only the given fields change. Giving a url turns a file resource into a link.",
      inputSchema: z.object({
        projectId: projectIdInput,
        resourceLibraryId: resourceLibraryIdInput,
        resourceId: resourceIdInput,
        title: resourceTitleInput.optional(),
        description: resourceDescriptionInput.optional(),
        matchingHints: resourceMatchingHintsInput
          .nullable()
          .optional()
          .describe("New matching hints, or null to remove them."),
        url: resourceUrlInput.optional(),
      }),
      outputSchema: libraryOutput,
      annotations: { ...writeAnnotations, idempotentHint: true },
    },
    async (input) =>
      toolResult(await toolsService.updateResource(caller, input), (resourceLibrary) => ({
        resourceLibrary,
      })),
  )

  server.registerTool(
    "delete_resource",
    {
      title: "Delete resource",
      description: "Removes a resource from a library. This cannot be undone.",
      inputSchema: z.object({
        projectId: projectIdInput,
        resourceLibraryId: resourceLibraryIdInput,
        resourceId: resourceIdInput,
      }),
      outputSchema: libraryOutput,
      annotations: { ...writeAnnotations, destructiveHint: true, idempotentHint: true },
    },
    async (input) =>
      toolResult(await toolsService.deleteResource(caller, input), (resourceLibrary) => ({
        resourceLibrary,
      })),
  )
}
