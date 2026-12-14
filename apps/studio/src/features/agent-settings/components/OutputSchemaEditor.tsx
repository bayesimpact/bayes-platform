import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bayes-platform/app-ui/components/tabs"
import type { OutputJsonSchemaDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { readOutputSchema } from "../output-schema"
import { SchemaFieldsEditor } from "./SchemaFieldsEditor"
import { SchemaJsonEditor } from "./SchemaJsonEditor"

export type OutputSchemaEditorProps = {
  /** The stored schema, whatever it holds. */
  value: Record<string, unknown> | undefined
  isDisabled: boolean
  /** Whether the fields have an order the person sets: those of a form do. */
  hasOrdering: boolean
  onChange: (schema: OutputJsonSchemaDto) => void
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
  const schema = readOutputSchema(value)
  return (
    <Tabs defaultValue="fields">
      <TabsList>
        <TabsTrigger value="fields">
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
        <SchemaJsonEditor value={value} isDisabled={isDisabled} onChange={onChange} />
      </TabsContent>
    </Tabs>
  )
}
