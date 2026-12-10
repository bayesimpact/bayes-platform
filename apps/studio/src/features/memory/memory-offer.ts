/**
 * Whether the page offers the memory, in the side panel's menus: the agent
 * remembers facts, or the memory's tab is open. A person who cannot read the memory reads no
 * fact, so is offered none.
 */
export const isMemoryOffered = (factCount: number, isOpen: boolean) => factCount > 0 || isOpen
