import { Outlet } from "react-router-dom"
import { RestrictedFeature } from "@/common/components/RestrictedFeature"
import { AgentRoute } from "@/common/routes/AgentRoute"
import { RoutesBuilderProvider } from "@/common/routes/build-routes/RoutesBuilderProvider"
import { OrganizationRoute } from "@/common/routes/OrganizationRoute"
import { ProjectRoute } from "@/common/routes/ProjectRoute"
import { AgentOverview } from "@/studio/features/agents/components/AgentOverview"
import { ProjectAdminRoute } from "@/studio/routes/ProjectAdminRoute"
import { StudioLayout } from "../components/StudioLayout"
import { AgentList } from "../features/analytics/agent/components/AgentList"
import { AgentAnalyticsRoute } from "./AgentAnalyticsRoute"
import { AgentConversationReviewRoute } from "./AgentConversationReviewRoute"
import { AgentEditorRoute } from "./AgentEditorRoute"
import { AgentMembershipsRoute } from "./AgentMembershipsRoute"
import { AppCatalogRoute } from "./AppCatalogRoute"
import { AppInstallationsRoute } from "./AppInstallationsRoute"
import { ProjectDocumentsRoute } from "./DocumentsRoute"
import { ExternalSourcesRoute } from "./ExternalSourcesRoute"
import { FeedbackRoute } from "./FeedbackRoute"
import { StudioRoutes } from "./helpers"
import { LegacySessionRoute } from "./LegacySessionRoute"
import { McpServersRoute } from "./McpServersRoute"
import { ProjectAnalyticsRoute } from "./ProjectAnalyticsRoute"
import { ProjectMembershipRoute } from "./ProjectMembershipRoute"
import { ProjectMembershipsRoute } from "./ProjectMembershipsRoute"
import { ResourceCreatorRoute } from "./ResourceCreatorRoute"
import { ResourceEditorRoute } from "./ResourceEditorRoute"
import { ResourceLibrariesRoute } from "./ResourceLibrariesRoute"
import { ResourceLibraryCreatorRoute } from "./ResourceLibraryCreatorRoute"
import { ResourceLibraryEditorRoute } from "./ResourceLibraryEditorRoute"
import { RestrictedAccess } from "./RestrictedAccess"
import { StudioAgentRoute } from "./StudioAgentRoute"
import { StudioRoute } from "./StudioRoute"

export const studioRoutes = {
  path: StudioRoutes.home.path,
  element: <StudioRoute />,
  children: [
    {
      path: StudioRoutes.project.path,
      element: (
        <OrganizationRoute>
          <ProjectRoute>
            <RoutesBuilderProvider
              build={{
                agentRoute: StudioRoutes.agent.build,
                projectRoute: StudioRoutes.project.build,
              }}
            >
              <Outlet />
            </RoutesBuilderProvider>
          </ProjectRoute>
        </OrganizationRoute>
      ),
      children: [
        {
          // The agent editor is a page of its own, outside the Studio layout: its menu takes
          // the place of the Studio sidebar.
          path: StudioRoutes.agentEdit.path,
          element: (
            <AgentRoute>
              <RestrictedAccess ability="canManageAgent">
                <AgentEditorRoute />
              </RestrictedAccess>
            </AgentRoute>
          ),
        },
        // The sessions and runs of an agent moved to the playground, which keeps their paths.
        { path: `${StudioRoutes.agent.path}/as/:agentSessionId`, element: <LegacySessionRoute /> },
        { path: `${StudioRoutes.agent.path}/extraction/*`, element: <LegacySessionRoute /> },
        {
          // A layout route without a path only renders when one of its children matches: the
          // project's own page is its index child, or the project URL would show nothing.
          element: (
            <StudioLayout>
              <Outlet />
            </StudioLayout>
          ),
          children: [
            { index: true, element: <AgentList /> },
            {
              path: StudioRoutes.documents.path,
              element: <ProjectDocumentsRoute />,
            },
            {
              path: StudioRoutes.externalSources.path,
              element: <ExternalSourcesRoute />,
            },
            {
              path: StudioRoutes.mcpServers.path,
              element: (
                <RestrictedFeature feature="agent-mcp">
                  <McpServersRoute />
                </RestrictedFeature>
              ),
            },
            {
              path: StudioRoutes.appInstallations.path,
              element: <AppInstallationsRoute />,
            },
            {
              path: StudioRoutes.appCatalog.path,
              element: (
                <RestrictedFeature feature="apps-catalog" returnNull={false}>
                  <AppCatalogRoute />
                </RestrictedFeature>
              ),
            },
            {
              path: StudioRoutes.resourceLibraries.path,
              element: <ResourceLibrariesRoute />,
              children: [
                {
                  path: StudioRoutes.resourceLibraryNew.path,
                  element: <ResourceLibraryCreatorRoute />,
                },
                {
                  path: StudioRoutes.resourceLibrary.path,
                  element: <ResourceLibraryEditorRoute />,
                  children: [
                    {
                      path: StudioRoutes.resourceNew.path,
                      element: <ResourceCreatorRoute />,
                    },
                    {
                      path: StudioRoutes.resource.path,
                      element: <ResourceEditorRoute />,
                    },
                  ],
                },
              ],
            },
            {
              path: StudioRoutes.projectAnalytics.path,
              element: (
                <RestrictedFeature feature="project-analytics" returnNull={false}>
                  <ProjectAnalyticsRoute />
                </RestrictedFeature>
              ),
            },
            {
              path: StudioRoutes.projectMemberships.path,
              element: <ProjectMembershipsRoute />,
              children: [
                {
                  path: StudioRoutes.projectMembership.path,
                  element: <ProjectMembershipRoute />,
                },
              ],
            },
            {
              path: StudioRoutes.projectAdmin.path,
              element: <ProjectAdminRoute />,
            },
            {
              path: StudioRoutes.agent.path,
              element: (
                <AgentRoute>
                  <StudioAgentRoute>
                    <Outlet />
                  </StudioAgentRoute>
                </AgentRoute>
              ),
              children: [
                { index: true, element: <AgentOverview /> },
                {
                  // Gated by a safety review grant on the agent, not by agent roles.
                  path: StudioRoutes.agentConversationReview.path,
                  element: <AgentConversationReviewRoute />,
                },
                {
                  element: <RestrictedAccess ability="canManageAgent" />,
                  children: [
                    {
                      path: StudioRoutes.agentAnalytics.path,
                      element: (
                        <RestrictedFeature feature="project-analytics">
                          <AgentAnalyticsRoute />
                        </RestrictedFeature>
                      ),
                    },
                    {
                      path: StudioRoutes.feedback.path,
                      element: <FeedbackRoute />,
                    },
                    {
                      path: StudioRoutes.agentMemberships.path,
                      element: <AgentMembershipsRoute />,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
}
