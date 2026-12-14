import { Skeleton } from "@bayes-platform/app-ui/components/skeleton"
import { parseDiffFromFile, processFile } from "@pierre/diffs"
import { Editor } from "@pierre/diffs/edit"
import { type EditorFactory, EditProvider, FileDiff } from "@pierre/diffs/react"
import { Suspense, use, useState } from "react"
import { contentsOf, DIFF_OPTIONS, highlighterFor } from "./text-diff"

export type EditableTextDiffProps = {
  /** A file name, whose extension picks the highlighting: `.md`, `.json`, `.txt`. */
  name: string
  /** The text compared with, which stays as it is. */
  before: string
  /** The text edited, as it was when the diff opened. */
  after: string
  onChange: (after: string) => void
}

const createEditor: EditorFactory<undefined, undefined> = (editorType, options, editStateKey) =>
  new Editor(editorType, options, editStateKey)

/**
 * The diff of two texts. Two equal texts have no change, and a diff with no change draws
 * nothing, not even its lines. So equal texts get one hunk where every line is unchanged: the
 * text shows in full, and an edit in it shows as a change at once.
 */
function fileDiffOf(name: string, before: string, after: string) {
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
 * A text edited in its diff with another, as the Studio of apps/web edits the instructions in
 * its advanced mode: the new text is written in the diff itself, which follows each change. The
 * editor owns the text while it is edited, so the diff starts from the text it was opened with:
 * give the component a `key` to start it again from another text.
 */
export function EditableTextDiff(props: EditableTextDiffProps) {
  return (
    <div className="overflow-hidden rounded-md border">
      <Suspense fallback={<Skeleton className="h-16 w-full" />}>
        <HighlightedEditor {...props} />
      </Suspense>
    </div>
  )
}

function HighlightedEditor({ name, before, after, onChange }: EditableTextDiffProps) {
  use(highlighterFor(name))
  // Giving the editor's changes back to the diff would start the edit again.
  const [openedWith] = useState(after)
  const [fileDiff] = useState(() => fileDiffOf(name, contentsOf(before), contentsOf(openedWith)))
  // The diff got a last line break when the text had none: it is taken back out of what is saved.
  const hadLastLineBreak = openedWith === "" || openedWith.endsWith("\n")
  return (
    <EditProvider createEditor={createEditor}>
      <FileDiff
        fileDiff={fileDiff}
        options={DIFF_OPTIONS}
        edit
        onEditChange={(event) => {
          const contents = event.file.contents
          onChange(!hadLastLineBreak && contents.endsWith("\n") ? contents.slice(0, -1) : contents)
        }}
      />
    </EditProvider>
  )
}
