import { createHash } from "node:crypto"

/**
 * A hash of the two texts of a record, which tells whether they changed since a person read them.
 * The spaces around a text do not count, as they do not put the record back to draft.
 */
export function contentHashOf({
  input,
  expectedOutput,
}: {
  input: string
  expectedOutput: string
}): string {
  return createHash("sha256")
    .update(JSON.stringify([input.trim(), expectedOutput.trim()]))
    .digest("base64url")
}
