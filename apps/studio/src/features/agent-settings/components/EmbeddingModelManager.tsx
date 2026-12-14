import { Button } from "@bayes-platform/app-ui/components/button"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import { EMBEDDING_MODELS, type ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { Settings2Icon } from "lucide-react"
import { embeddingModelsQueryOptions } from "../api/queries"
import { EmbeddingModelRow } from "./EmbeddingModelRow"

export type EmbeddingModelManagerProps = {
  project: ProjectParamsDto
}

/**
 * The embedding models of the platform with their state on the project, in a popover, for a
 * person who may change the project's documents: enabling one embeds every document with it, and
 * a ready one can become the default of new agents.
 */
export function EmbeddingModelManager({ project }: EmbeddingModelManagerProps) {
  // useQuery: the list shows in a popover of a tab that does not wait for it.
  const models = useQuery(embeddingModelsQueryOptions(project))
  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <Settings2Icon aria-hidden />
        <Trans>Manage models</Trans>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-96 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">
            <Trans>Embedding models</Trans>
          </p>
          <p className="text-xs text-muted-foreground">
            <Trans>
              Enabling a model embeds every document of the workspace with it. Once done, agents can
              retrieve with it. New agents use the default model.
            </Trans>
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {EMBEDDING_MODELS.map((catalogModel) => (
            <EmbeddingModelRow
              key={catalogModel.name}
              project={project}
              catalogModel={catalogModel}
              model={models.data?.find((model) => model.modelName === catalogModel.name)}
              isLoaded={models.data !== undefined}
            />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
