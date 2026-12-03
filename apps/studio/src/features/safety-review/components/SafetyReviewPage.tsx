import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import type {
  AgentParamsDto,
  AgentTypeDto,
  SessionCategoryOutputDto,
} from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { ShieldAlertIcon } from "lucide-react"
import { AgentPageHeader } from "@/components/shared/AgentPageHeader"
import { PageContainer } from "@/components/shared/PageContainer"
import { useReviewedSession } from "../api/mutations"
import type { SafetyReviewSearch } from "../schemas"
import { ReviewPanel } from "./ReviewPanel"
import { ReviewSessionsByCategory } from "./ReviewSessionsByCategory"
import { SessionLookupForm } from "./SessionLookupForm"

export type SafetyReviewPageProps = {
  agent: AgentParamsDto
  agentName: string
  agentType: AgentTypeDto
  /** The categories of the agent's project. */
  categories: SessionCategoryOutputDto[]
  /** What the page shows, as its URL keeps it. */
  search: SafetyReviewSearch
  /** Changes what the page shows, in its URL. */
  onSearchChange: (changes: Partial<SafetyReviewSearch>) => void
}

/**
 * The safety review of an agent's sessions, as the Studio of apps/web lays it out: a notice that
 * every opening is recorded, then, on one side, a session opened by its id or picked among those
 * a category tagged, and on the other the session itself, read only.
 */
export function SafetyReviewPage({
  agent,
  agentName,
  agentType,
  categories,
  search,
  onSearchChange,
}: SafetyReviewPageProps) {
  // The session open in the panel lives here, in this page, and not in the URL, where the
  // conventions put a page's state. On purpose: the API writes each read of a session to the
  // activity log, so a URL that named one would open it again, and record it again, on a
  // reload, a step back in the browser or a link passed on. As in the Studio of apps/web, the
  // page forgets the session once the person leaves it, and a session is read once per opening
  // the person makes. The route gives this page a key per agent, so it never outlives its agent.
  const reviewed = useReviewedSession(agent)
  const handleSelectSession = (agentSessionId: string) => {
    // The row of the session already open does nothing, as in apps/web: the form opens it again.
    if (reviewed.session && agentSessionId === reviewed.sessionId) return
    reviewed.open(agentSessionId)
  }
  return (
    <PageContainer isWide>
      <AgentPageHeader
        title={<Trans>Safety review</Trans>}
        agent={agent}
        agentName={agentName}
        agentType={agentType}
      />
      <p className="flex items-center gap-3 rounded-lg border px-4 py-3 text-sm">
        <ShieldAlertIcon aria-hidden className="size-4 shrink-0" />
        <Trans>Every session you open here is recorded in the activity log.</Trans>
      </p>
      <div className="flex flex-col items-start gap-6 xl:flex-row">
        <div className="w-full min-w-0 flex-1">
          <Tabs
            value={search.tab}
            onValueChange={(tab) => {
              if (tab === "session-id" || tab === "by-category") onSearchChange({ tab })
            }}
          >
            <TabsList>
              <TabsTrigger value="session-id">
                <Trans>Session id</Trans>
              </TabsTrigger>
              <TabsTrigger value="by-category">
                <Trans>By category</Trans>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="session-id" className="pt-4">
              <SessionLookupForm onSubmit={reviewed.open} />
            </TabsContent>
            <TabsContent value="by-category" className="pt-4">
              <ReviewSessionsByCategory
                agent={agent}
                categories={categories}
                categoryId={search.category}
                page={search.page}
                selectedSessionId={reviewed.sessionId}
                onCategoryChange={(category) => onSearchChange({ category, page: 1 })}
                onPageChange={(page) => onSearchChange({ page })}
                onSelectSession={handleSelectSession}
              />
            </TabsContent>
          </Tabs>
        </div>
        <ReviewPanel
          session={reviewed.session}
          isOpening={reviewed.isOpening}
          hasFailed={reviewed.hasFailed}
        />
      </div>
    </PageContainer>
  )
}
