/**
 * cmdk's score of a line for a search: 1 when the line's names hold every word of the search, in
 * any order, else 0, which hides the line. "billing reader" finds the Invoice Reader of the
 * Billing project. A fuzzy match would also find names that only hold the letters, which reads as
 * noise in a list of names.
 */
export function matchScoreOf(names: string[], search: string): 1 | 0 {
  const text = names.join(" ").toLocaleLowerCase()
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return words.every((word) => text.includes(word)) ? 1 : 0
}
