import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { MultiFileDiff } from "@pierre/diffs/react"
import { Suspense, use } from "react"
import { contentsOf, DIFF_OPTIONS, highlighterFor } from "./text-diff"

export type TextDiffProps = {
  /** A file name, whose extension picks the highlighting: `.md`, `.json`, `.txt`. */
  name: string
  before: string
  after: string
}

/** The lines one text changes in another, one below the other, with `@pierre/diffs`. */
export function TextDiff(props: TextDiffProps) {
  return (
    <div className="overflow-hidden rounded-md border">
      <Suspense fallback={<Skeleton className="h-16 w-full" />}>
        <HighlightedDiff {...props} />
      </Suspense>
    </div>
  )
}

function HighlightedDiff({ name, before, after }: TextDiffProps) {
  use(highlighterFor(name))
  return (
    <MultiFileDiff
      oldFile={{ name, contents: contentsOf(before) }}
      newFile={{ name, contents: contentsOf(after) }}
      options={DIFF_OPTIONS}
    />
  )
}
