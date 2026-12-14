import type { VertexLocation } from "@bayes-platform/api-contracts"
import { ConfirmDialog } from "@/common/components/ConfirmDialog"
import type { AgentRevisionLosingZone } from "../../backoffice.models"

const LOCATION_LABELS: Record<VertexLocation, string> = { eu: "EU", us: "US", global: "Global" }

/**
 * Asks before a change of zones that leaves agent versions with no zone to run in: their calls
 * fail until someone picks another zone for them or deletes them. Every version counts, drafts
 * and archived ones included, since any of them can go back to production.
 */
export function ZoneConflictDialog({
  modelName,
  revisions,
  isConfirming,
  onConfirm,
  onCancel,
}: {
  modelName: string
  /** Empty: the dialog is closed. */
  revisions: AgentRevisionLosingZone[]
  isConfirming?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <ConfirmDialog
      open={revisions.length > 0}
      title="Agent versions would stop working"
      description={
        <span className="grid gap-3">
          <span>
            These versions run {modelName} in a zone this change takes away, and no zone at least as
            protective stays allowed. Their calls will fail until someone picks another zone for
            them in the agent's settings, or deletes them.
          </span>
          <span className="grid gap-1">
            {revisions.map((revision) => (
              <span
                key={`${revision.agentId}-${revision.revision}`}
                className="flex items-center justify-between gap-3 text-foreground"
              >
                <span className="truncate">
                  {revision.agentName} · {revisionLabel(revision)}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {statusOf(revision)} · {LOCATION_LABELS[revision.location]}
                </span>
              </span>
            ))}
          </span>
        </span>
      }
      confirmLabel="Save anyway"
      isConfirming={isConfirming}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}

function revisionLabel(revision: AgentRevisionLosingZone): string {
  if (revision.isDraft) return "draft"
  return revision.revisionName
    ? `v${revision.revision} ${revision.revisionName}`
    : `v${revision.revision}`
}

function statusOf(revision: AgentRevisionLosingZone): string {
  if (revision.isProduction) return "In production"
  if (revision.isDraft) return "Draft"
  if (revision.isArchived) return "Archived"
  return "Saved"
}
