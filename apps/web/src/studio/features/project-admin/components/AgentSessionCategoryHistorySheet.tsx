import { Badge } from "@bayes-platform/ui/shad/badge"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/ui/shad/sheet"
import { cn } from "@bayes-platform/ui/utils"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import type {
  ProjectAgentSessionCategory,
  ProjectAgentSessionCategoryRevision,
} from "@/common/features/projects/projects.models"
import { buildDate, buildSince } from "@/common/utils/build-date"
import { TextDiff } from "@/studio/features/agents/agent-settings/components/TextDiff"

/** The fields a revision holds, with the file name that picks how their diff is shown. */
const REVISION_FIELDS = [
  { key: "name", labelKey: "projectAdmin:agentSessionCategories.nameLabel", file: "name.txt" },
  {
    key: "description",
    labelKey: "projectAdmin:agentSessionCategories.descriptionLabel",
    file: "description.txt",
  },
] as const

/**
 * The revisions of a category: the list on the left, the newest first, and on the right what the
 * selected revision changed from the one before it. The first revision shows what it started with.
 */
export function AgentSessionCategoryHistorySheet({
  category,
  revisions,
  onClose,
}: {
  category: ProjectAgentSessionCategory
  /** The newest first. */
  revisions: ProjectAgentSessionCategoryRevision[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [selectedRevision, setSelectedRevision] = useState<number | null>(null)

  const selectedIndex = Math.max(
    0,
    revisions.findIndex((revision) => revision.revision === selectedRevision),
  )
  const selected = revisions[selectedIndex]
  const previous = revisions[selectedIndex + 1]
  const changedFields = selected
    ? REVISION_FIELDS.filter(
        (field) => (selected[field.key] ?? "") !== (previous?.[field.key] ?? ""),
      )
    : []

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-4xl">
        <SheetHeader className="border-b">
          <SheetTitle>
            {t("projectAdmin:agentSessionCategories.history.title", { name: category.name })}
          </SheetTitle>
          <SheetDescription>
            {t("projectAdmin:agentSessionCategories.history.description")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1">
          <aside className="w-fit min-w-52 max-w-72 shrink-0 overflow-y-auto border-r">
            <ol>
              {revisions.map((revision) => (
                <li key={revision.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedRevision(revision.revision)}
                    aria-current={revision.revision === selected?.revision}
                    className={cn(
                      "w-full border-b px-4 py-3 text-left transition-colors hover:bg-muted/50",
                      revision.revision === selected?.revision && "bg-muted hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2 text-sm font-medium">
                      {t("projectAdmin:agentSessionCategories.history.revisionLabel", {
                        revision: revision.revision,
                      })}
                      {revision.revision === category.revision && (
                        <Badge variant="success">
                          {t("projectAdmin:agentSessionCategories.history.current")}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-1 block text-sm line-clamp-2" title={revision.name}>
                      {revision.name}
                    </span>
                    <RevisionByline
                      revision={revision}
                      className="mt-1 block text-xs text-muted-foreground"
                    />
                  </button>
                </li>
              ))}
            </ol>
          </aside>

          {selected && (
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-col gap-1 border-b px-6 py-4">
                <h3 className="text-base font-semibold">
                  {t("projectAdmin:agentSessionCategories.history.revisionLabel", {
                    revision: selected.revision,
                  })}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {previous
                    ? t("projectAdmin:agentSessionCategories.history.comparing", {
                        before: previous.revision,
                        after: selected.revision,
                      })
                    : t("projectAdmin:agentSessionCategories.history.firstRevision")}
                </p>
              </div>
              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
                {changedFields.map((field) => (
                  <section key={field.key} className="space-y-2">
                    <h4 className="text-base font-semibold">{t(field.labelKey)}</h4>
                    {/* The key gives each pair of texts its own diff. */}
                    <TextDiff
                      key={selected.id}
                      name={field.file}
                      before={previous?.[field.key] ?? ""}
                      after={selected[field.key] ?? ""}
                    />
                  </section>
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** When the revision was made, and by whom when the author is known. */
function RevisionByline({
  revision,
  className,
}: {
  revision: ProjectAgentSessionCategoryRevision
  className?: string
}) {
  const { t } = useTranslation()
  const since = buildSince(revision.createdAt)
  return (
    <span className={className} title={buildDate(revision.createdAt)}>
      {revision.createdByName
        ? t("projectAdmin:agentSessionCategories.history.byline", {
            since,
            name: revision.createdByName,
          })
        : since}
    </span>
  )
}
