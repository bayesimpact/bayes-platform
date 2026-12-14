import type { ReactNode } from "react"

/**
 * One list of models on the backoffice page of a workspace: a header with its title, a short
 * figure, what the list is and an action, then the list itself, flush with the panel's edges.
 */
export function ModelsPanel({
  title,
  count,
  description,
  action,
  children,
}: {
  title: string
  /** A short figure beside the title: a `Badge`, with a few muted words after it if needed. */
  count?: ReactNode
  description: string
  /** A button on the right of the header, such as the one that adds a model. */
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-4 border-b bg-muted/50 px-4 py-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
            {count}
          </div>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
