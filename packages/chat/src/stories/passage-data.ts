import { findPassage, indexPassages } from "@bayes-platform/frontend-lib"

// The reply the stories of passages, annotations and their numbers select and quote from.

/** The text of the reply, one paragraph that wraps over a few lines. */
export const PASSAGE_REPLY_TEXT =
  "The Pro plan costs $20 a month. It adds priority support and lets five people share one account. Each plan renews every month, and you can change it at any time from the Billing tab, where your invoices also wait for you."

/** The ranges of passages in an element's text, the first occurrence of each, found ones only. */
export function rangesOf(element: HTMLElement | null, passages: string[]): Range[] {
  if (!element) return []
  const index = indexPassages(element)
  return passages.flatMap((passage) => {
    const range = findPassage(index, passage)
    return range ? [range] : []
  })
}
