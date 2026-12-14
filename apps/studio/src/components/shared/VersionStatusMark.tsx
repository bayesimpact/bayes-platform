import { cn } from "cn"
import type { VersionStatus } from "@/lib/version-status"

export type VersionStatusMarkProps = {
  status: VersionStatus
}

/**
 * The mark before a version's name: an amber dot on the draft, a green dot on the version in
 * production, as the Studio of apps/web marks production, and nothing on the others. The text
 * beside it says the same in words.
 */
export function VersionStatusMark({ status }: VersionStatusMarkProps) {
  if (status === "saved") return null
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        status === "draft" ? "bg-amber-500" : "bg-green-600",
      )}
    />
  )
}
