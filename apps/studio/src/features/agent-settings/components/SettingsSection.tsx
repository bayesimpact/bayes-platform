import type { ReactNode } from "react"

export type SettingsSectionProps = {
  title: ReactNode
  description: ReactNode
  /** A link or a button at the end of the title's line. */
  action?: ReactNode
  children?: ReactNode
}

/** A bordered section of a settings tab: its title, what it is for, and its settings. */
export function SettingsSection({ title, description, action, children }: SettingsSectionProps) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
