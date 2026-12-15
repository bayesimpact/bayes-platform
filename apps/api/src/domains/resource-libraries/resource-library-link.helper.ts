/** What a reader of a library needs from a resource, whether it is a row or its DTO. */
export type SurfaceableResource = {
  id: string
  title: string
  description: string
  matchingHints?: string | null
  linkType: "url" | "file"
  url?: string | null
  /** Set on a stored resource: its place in its library. */
  position?: number
}

/** Sorts the resources of a library in the order their library gives them. */
export function byPosition(first: SurfaceableResource, second: SurfaceableResource): number {
  return (first.position ?? 0) - (second.position ?? 0)
}

/**
 * Computes the link surfaced for a resource. Typed-URL resources use their url directly; uploaded
 * files use a path relative to the private API base URL (`<origin>/api`), which the web front and
 * the embed widget absolutize against the API base URL they already know.
 */
export function buildResourceLink({
  resource,
  organizationId,
  projectId,
  resourceLibraryId,
}: {
  resource: Pick<SurfaceableResource, "id" | "linkType" | "url">
  organizationId: string
  projectId: string
  resourceLibraryId: string
}): string {
  if (resource.linkType === "url") {
    return resource.url ?? ""
  }
  return `/organizations/${organizationId}/projects/${projectId}/resource-libraries/${resourceLibraryId}/resources/${resource.id}/file`
}
