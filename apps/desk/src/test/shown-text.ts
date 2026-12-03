/**
 * The text an element shows, without what only a screen reader reads (`sr-only`), such as the
 * words a tab of the command center adds to its number of agents.
 */
export function shownTextOf(element: Element): string {
  return [...element.childNodes]
    .filter((node) => !(node instanceof Element && node.classList.contains("sr-only")))
    .map((node) => node.textContent)
    .join("")
}
