import { Skeleton } from "@bayes-platform/ui/shad/skeleton"
import {
  areLanguagesAttached,
  areThemesAttached,
  DEFAULT_THEMES,
  getFiletypeFromFileName,
  getThemes,
  isHighlighterLoaded,
  parseDiffFromFile,
  preloadHighlighter,
  processFile,
  type SupportedLanguages,
} from "@pierre/diffs"
import { FileDiff } from "@pierre/diffs/react"
import { useEffect, useMemo, useState } from "react"

/**
 * Settings values are not files: a missing trailing newline is meaningless here, so add one
 * before diffing to keep @pierre/diffs from rendering its "No newline at end of file" row.
 */
function toDiffContents(value: string): string {
  if (value === "" || value.endsWith("\n")) return value
  return `${value}\n`
}

/**
 * The diff of two texts. Two equal texts have no change, and a diff with no change renders
 * nothing, not even its lines. So equal texts get one hunk where every line is unchanged: the
 * text shows in full, even when nothing changed.
 */
function buildFileDiff(name: string, before: string, after: string) {
  const oldFile = { name, contents: before }
  const newFile = { name, contents: after }
  if (before === after && before !== "") {
    const lines = before.slice(0, -1).split("\n")
    const hunk = `@@ -1,${lines.length} +1,${lines.length} @@\n${lines.map((line) => ` ${line}`).join("\n")}\n`
    const unchanged = processFile(`--- ${name}\n+++ ${name}\n${hunk}`, { oldFile, newFile })
    if (unchanged) return unchanged
  }
  return parseDiffFromFile(oldFile, newFile)
}

/**
 * Gate the diff on the shared Shiki highlighter being fully loaded for `lang`.
 *
 * @pierre/diffs renders nothing on its first pass when the highlighter is not ready yet and
 * leans on an async re-render to fill in. Under React StrictMode the component is mounted twice
 * on the same node: the first (unready) pass leaves an empty `<pre>` in the shadow DOM, and the
 * second mount hydrates from that empty node without ever rendering — so the diff stays blank
 * until an interaction forces a fresh render. Waiting for the highlighter keeps the first render
 * synchronous and non-empty, which sidesteps the whole race. The highlighter is a module-level
 * singleton, so this only shows a placeholder for the very first diff of the session.
 */
function useHighlighterReady(lang: SupportedLanguages): boolean {
  const [ready, setReady] = useState(
    () => isHighlighterLoaded() && areThemesAttached(DEFAULT_THEMES) && areLanguagesAttached(lang),
  )

  useEffect(() => {
    if (ready) return
    let active = true
    const markReady = () => {
      if (active) setReady(true)
    }
    preloadHighlighter({ themes: getThemes(DEFAULT_THEMES), langs: [lang] }).then(
      markReady,
      markReady,
    )
    return () => {
      active = false
    }
  }, [ready, lang])

  return ready
}

const DIFF_OPTIONS = { diffStyle: "unified", disableFileHeader: true, overflow: "wrap" } as const

/**
 * Unified diff of two texts, rendered with @pierre/diffs. `name` is a file name: its extension
 * picks the syntax highlighting. Two equal texts show in full, with no change.
 */
export function TextDiff({ name, before, after }: { name: string; before: string; after: string }) {
  const ready = useHighlighterReady(getFiletypeFromFileName(name))
  const fileDiff = useMemo(
    () => buildFileDiff(name, toDiffContents(before), toDiffContents(after)),
    [name, before, after],
  )

  if (!ready) return <Skeleton className="h-16 w-full rounded-md" />

  return (
    <div className="overflow-hidden rounded-md border">
      <FileDiff fileDiff={fileDiff} options={DIFF_OPTIONS} />
    </div>
  )
}
