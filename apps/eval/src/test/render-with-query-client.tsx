import { Toaster } from "@caseai-connect/app-ui/components/sonner"
import { QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import { createQueryClient } from "@/app/query-client"
import { renderWithI18n } from "./render-with-i18n"

/** Renders a component with the app's query client, as `renderWithI18n` does, and its toasts. */
export function renderWithQueryClient(ui: ReactElement) {
  return renderWithI18n(
    <QueryClientProvider client={createQueryClient({ isRetrying: false })}>
      {ui}
      <Toaster />
    </QueryClientProvider>,
  )
}
