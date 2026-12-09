import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useContext, useState } from "react"
import type { OpenedResource } from "../resource-media"

/** The id of the forms' tab in the side panel host. */
export const FORMS_TAB_ID = "chat-forms"

/** The id of the tab of a resource in the side panel host: one per URL. */
export const resourceTabId = (url: string) => `resource:${url}`

type OpenPanels = { isFormsOpen: boolean; resources: OpenedResource[] }

const NO_PANEL: OpenPanels = { isFormsOpen: false, resources: [] }

/**
 * The panels docked beside the conversation, as artifacts in the Claude app: the chat's (the forms,
 * and the resources a reply points to) and the owner's.
 *
 * Under a side panel host, the forms and each resource open together as tabs, and the owner's panel
 * closes none of them. Without one, there is room for a single panel: opening the owner's closes
 * the chat's (which does not come back when the owner's closes), and the forms and a resource
 * replace each other.
 */
export function useConversationPanel(isOwnerPanelOpen: boolean) {
  const host = useContext(SidePanelHostContext)
  const [open, setOpen] = useState<OpenPanels>(NO_PANEL)
  const [wasOwnerPanelOpen, setWasOwnerPanelOpen] = useState(isOwnerPanelOpen)
  // Adjusted while rendering, as React advises for a state that follows a prop.
  if (isOwnerPanelOpen !== wasOwnerPanelOpen) {
    setWasOwnerPanelOpen(isOwnerPanelOpen)
    if (isOwnerPanelOpen && !host) setOpen(NO_PANEL)
  }

  const closeForms = () => setOpen((current) => ({ ...current, isFormsOpen: false }))
  // Opens the forms, or brings their tab forward, as the side panel's « + » menu asks.
  const openForms = () => {
    if (host && open.isFormsOpen) host.activate(FORMS_TAB_ID)
    else if (host) setOpen((current) => ({ ...current, isFormsOpen: true }))
    else setOpen({ isFormsOpen: true, resources: [] })
  }
  const toggleForms = () => {
    if (!host) {
      setOpen((current) => (current.isFormsOpen ? NO_PANEL : { isFormsOpen: true, resources: [] }))
    } else if (open.isFormsOpen && host.activeTabId !== FORMS_TAB_ID) {
      host.activate(FORMS_TAB_ID)
    } else {
      setOpen((current) => ({ ...current, isFormsOpen: !current.isFormsOpen }))
    }
  }
  const openResource = (resource: OpenedResource) => {
    if (!host) {
      setOpen({ isFormsOpen: false, resources: [resource] })
    } else if (open.resources.some(({ url }) => url === resource.url)) {
      host.activate(resourceTabId(resource.url))
    } else {
      setOpen((current) => ({ ...current, resources: [...current.resources, resource] }))
    }
  }
  const closeResource = (url: string) =>
    setOpen((current) => ({
      ...current,
      resources: current.resources.filter((resource) => resource.url !== url),
    }))

  return {
    isFormsOpen: open.isFormsOpen,
    openedResources: open.resources,
    toggleForms,
    openForms,
    openResource,
    closeForms,
    closeResource,
    hasHost: host !== null,
  }
}
