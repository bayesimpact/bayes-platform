/** A chip holds one short line: a longer question is dropped. */
export const FOLLOW_UP_QUESTION_MAX_LENGTH = 200

/**
 * Keeps the questions a chip can show: trimmed, non-empty, short, without
 * duplicates, and no more than the agent's maximum. The classifier may ignore
 * the maximum of its schema, so it is enforced here too.
 */
export function cleanFollowUpQuestions(questions: string[], maxQuestions: number): string[] {
  const seen = new Set<string>()
  const cleaned: string[] = []
  for (const question of questions) {
    const trimmed = question.trim()
    const key = trimmed.toLowerCase()
    if (!trimmed || trimmed.length > FOLLOW_UP_QUESTION_MAX_LENGTH || seen.has(key)) continue
    seen.add(key)
    cleaned.push(trimmed)
    if (cleaned.length >= maxQuestions) break
  }
  return cleaned
}
