import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { useLocation } from "@tanstack/react-router"
import { AppShell } from "./AppShell"

/** The app's frame while the agents load: a sidebar of placeholders and an empty center. */
export function AppShellSkeleton() {
  const isEditor = useLocation({ select: (location) => location.pathname.endsWith("/edit") })
  if (isEditor) {
    return (
      <main aria-busy="true" className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-8 w-96 max-w-full" />
        <Skeleton className="h-48 w-full" />
      </main>
    )
  }
  return (
    <AppShell
      header={<Skeleton className="h-8 w-full" />}
      footer={<Skeleton className="h-8 w-32" />}
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 pb-16">
        <Skeleton className="h-9 w-80 max-w-full" />
        <Skeleton className="h-32 w-full max-w-2xl rounded-lg" />
      </div>
    </AppShell>
  )
}
