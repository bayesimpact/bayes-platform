import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import type { ProjectParamsDto } from "@bayes-platform/studio-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useQuery } from "@tanstack/react-query"
import { useId } from "react"
import { documentTagsQueryOptions } from "../api/queries"
import { retrievalScopesOf } from "../retrieval-scope"

export type RetrievalScopeFieldProps = {
  project: ProjectParamsDto
  /** The scope chosen, or an empty text while the person chose none. */
  value: string
  /** The version's default scope, or `null` when it has none. */
  defaultValue: string | null
  /** Whether to say that a scope is needed: none is chosen, the version has no default, and the person tried to send. */
  isMissing: boolean
  /** The tags the agent's version searches by, which no scope may be. */
  corpusTagIds: readonly string[]
  onChange: (value: string) => void
}

/**
 * The scope of a new conversation's document search, the value of its `{{retrieval_scope}}`
 * variable: a choice among the workspace's tags named `scope:<value>`. Left on its first line,
 * the conversation takes the version's default.
 */
export function RetrievalScopeField({
  project,
  value,
  defaultValue,
  isMissing,
  corpusTagIds,
  onChange,
}: RetrievalScopeFieldProps) {
  const { t } = useLingui()
  const id = useId()
  // useQuery: asked only when the version declares the variable, beside a message box that
  // does not wait for it.
  const tags = useQuery(documentTagsQueryOptions(project))
  const scopes = tags.data ? retrievalScopesOf(tags.data, corpusTagIds) : []
  return (
    <Field data-invalid={isMissing}>
      <FieldLabel htmlFor={id}>
        <Trans comment="The label of a list of scopes: the part of the agent's documents a conversation searches">
          Document scope
        </Trans>
      </FieldLabel>
      <NativeSelect
        id={id}
        value={value}
        disabled={tags.isPending}
        aria-invalid={isMissing}
        onChange={(event) => onChange(event.target.value)}
      >
        {/* The empty value sends no scope: the conversation takes the version's default. */}
        <NativeSelectOption value="">
          {defaultValue === null ? t`Choose a scope` : t`Default: ${defaultValue}`}
        </NativeSelectOption>
        {scopes.map((scope) => (
          <NativeSelectOption key={scope} value={scope}>
            {scope}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <FieldDescription>
        <Trans>
          Among the agent's documents, this conversation only searches those tagged with the chosen
          scope.
        </Trans>
      </FieldDescription>
      {tags.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
        >
          <Trans>The scopes of this workspace could not load.</Trans>
          <Button type="button" variant="outline" size="xs" onClick={() => void tags.refetch()}>
            <Trans>Try again</Trans>
          </Button>
        </div>
      ) : null}
      {tags.isSuccess && scopes.length === 0 ? (
        <FieldDescription>
          <Trans>
            This workspace has no scope yet. Give documents a tag whose name starts with{" "}
            <code>scope:</code> to add one.
          </Trans>
        </FieldDescription>
      ) : null}
      {isMissing ? (
        <FieldError>
          <Trans>Choose a scope: this version has no default one.</Trans>
        </FieldError>
      ) : null}
    </Field>
  )
}
