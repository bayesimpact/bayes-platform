import { useShowSidePanelTab } from "@bayes-platform/app-ui/compositions/use-show-side-panel-tab"
import { useState } from "react"
import type { OpenedResource } from "../resource-media"

/** The id of the forms' tab in the side panel host. */
export const FORMS_TAB_ID = "chat-forms"

/** The id of the tab of a resource in the side panel host: one per URL. */
export const resourceTabId = (url: string) => `resource:${url}`

type OpenPanels = { isFormsOpen: boolean; resources: OpenedResource[] }

/**
 * The chat's panels beside the conversation, as artifacts in the Claude app: the forms, and the
 * resources a reply points to. Each is a tab of the side panel host, beside the owner's, and none
 * closes another.
 */
export function useConversationPanel() {
  const showTab = useShowSidePanelTab()
  const [open, setOpen] = useState<OpenPanels>({ isFormsOpen: false, resources: [] })

  const closeForms = () => setOpen((current) => ({ ...current, isFormsOpen: false }))
  // Opens the forms, as the side panel's menus ask: they list them only while their tab is closed.
  const openForms = () => setOpen((current) => ({ ...current, isFormsOpen: true }))
  const openResource = (resource: OpenedResource) => {
    if (open.resources.some(({ url }) => url === resource.url)) {
      // Opened again from another reply: its tab comes in front with the focus, as a new pick.
      showTab(resourceTabId(resource.url))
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
    openForms,
    openResource,
    closeForms,
    closeResource,
  }
}
