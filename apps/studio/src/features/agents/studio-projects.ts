import {
  AGENT_CREATE_PERMISSION,
  type MyOrganizationOutputDto,
  type MyProjectOutputDto,
  PROJECT_CREATE_PERMISSION,
  type ProjectParamsDto,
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

/** Whether the person may create agents in the project, as the API checks it. */
export const canCreateAgent = (project: StudioProject): boolean =>
  project.permissions.includes(AGENT_CREATE_PERMISSION)

/** Whether the person may create projects in the organization, as the API checks it. */
export const canCreateProject = (organization: MyOrganizationOutputDto): boolean =>
  organization.permissions.includes(PROJECT_CREATE_PERMISSION)

/** The project of a URL, when the app opens it for the person and it sits in that organization. */
export function findStudioProject(
  projects: StudioProject[],
  params: ProjectParamsDto,
): StudioProject | null {
  return (
    projects.find(
      (project) =>
        project.id === params.projectId && project.organization.id === params.organizationId,
    ) ?? null
  )
}

/**
 * The project the home opens for a person with several projects and no agent: the first one
 * they may create an agent in, else the first one. `null` when the person has no project.
 */
export function chooseProjectToStartIn(projects: StudioProject[]): StudioProject | null {
  return projects.find(canCreateAgent) ?? projects[0] ?? null
}
