import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { PageContainer } from "./PageContainer"

/** The shape of a page with a title and a list, while its data loads. */
export function PageSkeleton() {
  return (
    <PageContainer>
      <div aria-busy="true" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-5 w-72" />
        </div>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </PageContainer>
  )
}
