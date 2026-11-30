import {
  type MyOrganizationOutputDto,
  type MyProjectOutputDto,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"

/** A project the app opens for the person, with its organization and what they hold on it. */
export type StudioProject = Pick<
  MyProjectOutputDto,
  "id" | "name" | "permissions" | "featureFlags"
> & {
  organization: MyOrganizationOutputDto
}

/**
 * The projects whose Studio the person can open (`studio.ui.read`), with their organization,
 * sorted by organization then project name. A project whose organization the person cannot read
 * is left out, as the onboarding page of apps/web leaves it out.
 */
export function listStudioProjects(
  projects: MyProjectOutputDto[],
  organizations: MyOrganizationOutputDto[],
): StudioProject[] {
  const organizationsById = new Map(
    organizations.map((organization) => [organization.id, organization]),
  )
  return projects
    .flatMap((project) => {
      const organization = organizationsById.get(project.organizationId)
      if (!organization || !project.permissions.includes(STUDIO_UI_READ_PERMISSION)) return []
      return [
        {
          id: project.id,
          name: project.name,
          permissions: project.permissions,
          featureFlags: project.featureFlags,
          organization,
        },
      ]
    })
    .sort(
      (first, second) =>
        first.organization.name.localeCompare(second.organization.name) ||
        first.name.localeCompare(second.name),
    )
}
