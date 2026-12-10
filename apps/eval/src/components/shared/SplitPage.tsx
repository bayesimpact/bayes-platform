import type { ReactNode } from "react"

export type SplitPageProps = {
  /** The page's side panel, or nothing while it is closed. */
  panel: ReactNode
  children: ReactNode
}

/**
 * A page beside a side panel: the page scrolls in its own column, so the panel stays in view
 * while the person reads the page, and each scrolls alone. Under the shell's host, the panel
 * shows as a tab of the side panel, beside the page's column, and stays in the page's tree,
 * which gives it its data.
 */
export function SplitPage({ panel, children }: SplitPageProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">{children}</div>
      {panel}
    </div>
  )
}
