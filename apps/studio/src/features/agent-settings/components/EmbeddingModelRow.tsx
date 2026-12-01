import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Button } from "@bayes-platform/app-ui/components/button"
import { Progress } from "@bayes-platform/app-ui/components/progress"
import type {
  EmbeddingModelNameDto,
  ProjectEmbeddingModelOutputDto,
  ProjectParamsDto,
} from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { LoaderCircleIcon } from "lucide-react"
import { toast } from "sonner"
import { useEnableEmbeddingModel, useSetDefaultEmbeddingModel } from "../api/mutations"

export type EmbeddingModelRowProps = {
  project: ProjectParamsDto
  /** A model of the platform: its name for the API, the name shown, the size of its vectors. */
  catalogModel: { name: EmbeddingModelNameDto; label: string; dimensions: number }
  /** The model on this project, or `undefined` while the project never enabled it. */
  model: ProjectEmbeddingModelOutputDto | undefined
  /** Until the list is loaded, a model that is absent is not known to be off: a job may run. */
  isLoaded: boolean
}

/**
 * An embedding model of the platform with its state on the project: a person who may change the
 * project's documents enables it, which embeds every document with it, tries a failed one again,
 * or makes a ready one the default of new agents.
 */
export function EmbeddingModelRow({
  project,
  catalogModel,
  model,
  isLoaded,
}: EmbeddingModelRowProps) {
  const { t, i18n } = useLingui()
  const enable = useEnableEmbeddingModel(project)
  const setDefault = useSetDefaultEmbeddingModel(project)
  const status = model?.status
  const isRunning = status === "pending" || status === "processing"
  const numbers = new Intl.NumberFormat(i18n.locale)
  const processed = numbers.format(model?.processedChunks ?? 0)
  const total = numbers.format(model?.totalChunks ?? 0)
  const count = numbers.format(catalogModel.dimensions)
  const progressPercent =
    model && model.totalChunks > 0
      ? Math.min(100, Math.round((model.processedChunks / model.totalChunks) * 100))
      : 0
  const modelName = catalogModel.name

  return (
    <li className="flex flex-col gap-1.5 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{catalogModel.label}</p>
          <p className="text-xs text-muted-foreground">
            {modelName} · <Trans>{count} dimensions</Trans>
          </p>
        </div>
        {isLoaded ? (
          <div className="flex shrink-0 items-center gap-1">
            {model?.isDefault ? (
              <Badge variant="outline">
                <Trans comment="The embedding model new agents of the project search with">
                  Default
                </Trans>
              </Badge>
            ) : null}
            {status === "completed" ? (
              <Badge className="bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
                <Trans comment="An embedding model the project finished embedding with">
                  Ready
                </Trans>
              </Badge>
            ) : status === "processing" ? (
              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                <Trans comment="An embedding model that embeds the project's documents now">
                  Processing
                </Trans>
              </Badge>
            ) : status === "pending" ? (
              <Badge variant="secondary">
                <Trans comment="An embedding model whose embedding waits to start">Pending</Trans>
              </Badge>
            ) : status === "failed" ? (
              <Badge variant="destructive">
                <Trans comment="An embedding model whose embedding stopped on an error">
                  Failed
                </Trans>
              </Badge>
            ) : (
              <Badge variant="outline">
                <Trans>Not enabled</Trans>
              </Badge>
            )}
          </div>
        ) : (
          <LoaderCircleIcon
            aria-hidden
            className="size-4 animate-spin motion-reduce:animate-none"
          />
        )}
      </div>

      {isRunning ? (
        <div className="flex flex-col gap-1">
          <Progress
            value={progressPercent}
            aria-label={t`Embedding of the workspace's documents`}
          />
          <p className="text-xs text-muted-foreground">
            <Trans>
              {processed} / {total} chunks
            </Trans>
          </p>
        </div>
      ) : null}

      {status === "failed" && model ? (
        <div className="flex flex-col gap-1">
          {model.error ? (
            <p className="text-xs text-destructive" title={model.error}>
              {model.error}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            <Trans>
              Retry picks up where it left off: {processed} / {total} chunks already embedded.
            </Trans>
          </p>
        </div>
      ) : null}

      {status === "completed" && model && !model.isDefault ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          disabled={setDefault.isPending}
          onClick={() =>
            setDefault.mutate(model.id, {
              onError: () => toast.error(t`Could not change the default embedding model`),
            })
          }
        >
          <Trans>Make default</Trans>
        </Button>
      ) : null}

      {status !== "completed" ? (
        <Button
          type="button"
          size="sm"
          variant={status === "failed" ? "outline" : "default"}
          className="self-start"
          disabled={!isLoaded || isRunning || enable.isPending}
          onClick={() =>
            enable.mutate(modelName, {
              onSuccess: () =>
                toast.success(t`Embedding model ${modelName} enabled, re-embedding documents`),
              onError: () => toast.error(t`Could not enable the embedding model`),
            })
          }
        >
          {status === "failed" ? <Trans>Retry</Trans> : <Trans>Enable</Trans>}
        </Button>
      ) : null}
    </li>
  )
}
