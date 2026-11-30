import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { type VersionStatus, versionStatusOf } from "@/lib/version-status"
import { usePlaygroundVersion } from "./use-playground-version"

/** The version the playground runs, as its marks name it, and where that version stands. */
export function usePlaygroundVersionLabel(agent: AgentParamsDto): {
  status: VersionStatus
  /** `null` until the versions are known. */
  label: string | null
} {
  const { t } = useLingui()
  const { version } = usePlaygroundVersion(agent)
  const revision = version?.revision
  const label = !version
    ? null
    : version.isDraft
      ? t({ message: `v${revision} · Draft`, comment: "A settings version not saved yet" })
      : version.isProduction
        ? t`v${revision} · in production`
        : t`v${revision}`
  return { status: versionStatusOf(version ?? undefined), label }
}
