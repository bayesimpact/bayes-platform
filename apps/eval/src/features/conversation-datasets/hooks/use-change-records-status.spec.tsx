import {
  CONVERSATION_DATASET_RECORDS_STATUS_MAX,
  EvalConversationDatasetsRoutes,
} from "@bayes-platform/eval-contracts"
import { i18n } from "@lingui/core"
import { I18nProvider } from "@lingui/react"
import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { Toaster } from "sonner"
import { describe, expect, it } from "vitest"
import { createQueryClient } from "@/app/query-client"
import { buildConversationDatasetRecord } from "@/test/factories/conversation-datasets.factory"
import { apiError, mockRoute } from "@/test/msw/mock-route"
import { server } from "@/test/msw/server"
import { useChangeRecordsStatus } from "./use-change-records-status"

const dataset = {
  organizationId: crypto.randomUUID(),
  projectId: crypto.randomUUID(),
  datasetId: crypto.randomUUID(),
}

describe("useChangeRecordsStatus", () => {
  it("does not say that no status changed when a first request went through", async () => {
    let requestCount = 0
    server.use(
      mockRoute(EvalConversationDatasetsRoutes.setRecordsStatus, () => {
        requestCount += 1
        return requestCount === 1 ? { success: true } : apiError(409)
      }),
    )
    const queryClient = createQueryClient({ isRetrying: false })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          {children}
          <Toaster />
        </QueryClientProvider>
      </I18nProvider>
    )
    const { result } = renderHook(() => useChangeRecordsStatus(dataset), { wrapper })
    const records = Array.from({ length: CONVERSATION_DATASET_RECORDS_STATUS_MAX + 1 }, () =>
      buildConversationDatasetRecord(),
    )

    act(() => result.current.changeStatus(records, "validated"))

    expect(
      await screen.findByText(
        "Only some of the statuses changed. Read the records again, then set the status of the others.",
      ),
    ).toBeInTheDocument()
  })
})
