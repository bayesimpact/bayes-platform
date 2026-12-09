/**
 * Whether the page offers the memory, by its button or in the side panel's « + » menu: the agent
 * remembers facts, or the memory's tab is open. A person who cannot read the memory reads no
 * fact, so is offered none.
 */
export const isMemoryOffered = (factCount: number, isOpen: boolean) => factCount > 0 || isOpen
