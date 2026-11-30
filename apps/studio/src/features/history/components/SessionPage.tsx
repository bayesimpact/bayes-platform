import { fullDateTimeOf } from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { PageContainer } from "@/components/shared/PageContainer"
import { PageHeader } from "@/components/shared/PageHeader"
import { entryTitleOf, type HistoryEntry } from "../history-entries"

export type SessionPageProps = {
  entry: HistoryEntry
}

/**
 * The page of a playground extraction: its document and when it started, for now. The playground
 * of an extraction agent, which shows what it extracted, is not built in this app yet.
 */
export function SessionPage({ entry }: SessionPageProps) {
  const { i18n } = useLingui()
  const startedAt = fullDateTimeOf(entry.createdAt, i18n.locale)
  return (
    <PageContainer>
      <PageHeader
        title={entryTitleOf(entry, i18n)}
        description={
          <Trans>
            Playground extraction started on {startedAt}. It will open here once the playground of
            extraction agents is part of this Studio.
          </Trans>
        }
      />
    </PageContainer>
  )
}
