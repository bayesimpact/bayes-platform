import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import type { OutputJsonSchemaDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { EMPTY_OUTPUT_SCHEMA, readOutputSchema } from "../output-schema"
import { SchemaFieldsEditor } from "./SchemaFieldsEditor"
import { SchemaJsonEditor } from "./SchemaJsonEditor"

export type OutputSchemaEditorProps = {
  /** The stored schema, whatever it holds. */
  value: Record<string, unknown> | string | undefined
  isDisabled: boolean
  /** Whether the fields have an order the person sets: those of a form do. */
  hasOrdering: boolean
  onChange: (schema: OutputJsonSchemaDto | string) => void
}

/**
 * The form an agent fills, or what an extraction agent returns, in two sub-tabs: its fields, one
 * card each, and its JSON Schema, which also holds what the cards do not show. Each sub-tab
 * starts from the schema as it stands when the person opens it.
 */
export function OutputSchemaEditor({
  value,
  isDisabled,
  hasOrdering,
  onChange,
}: OutputSchemaEditorProps) {
  // An extraction agent can start with no schema. Offer the first field without
  // writing an empty object to the draft just by opening the editor.
  const initial =
    value === undefined || (typeof value !== "string" && Object.keys(value).length === 0)
      ? EMPTY_OUTPUT_SCHEMA
      : value
  const schema = readOutputSchema(initial)
  const hasUnfinishedJson = typeof value === "string"
  return (
    <Tabs defaultValue={hasUnfinishedJson ? "json" : "fields"}>
      <TabsList>
        <TabsTrigger value="fields" disabled={hasUnfinishedJson}>
          <Trans comment="The sub-tab that lists the fields of a form, one card each">
            Visual editor
          </Trans>
        </TabsTrigger>
        <TabsTrigger value="json">
          <Trans comment="The sub-tab that shows a form as JSON Schema">Advanced mode</Trans>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="fields" className="pt-3">
        {schema ? (
          <SchemaFieldsEditor
            schema={schema}
            isDisabled={isDisabled}
            hasOrdering={hasOrdering}
            onChange={onChange}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            <Trans>The fields of this schema cannot show as cards. Edit it in the JSON tab.</Trans>
          </p>
        )}
      </TabsContent>
      <TabsContent value="json" className="pt-3">
        <SchemaJsonEditor value={initial} isDisabled={isDisabled} onChange={onChange} />
      </TabsContent>
    </Tabs>
  )
}
