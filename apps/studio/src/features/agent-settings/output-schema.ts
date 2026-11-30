import {
  type OutputFieldTypeDto,
  type OutputJsonSchemaDto,
  type OutputJsonSchemaPropertyDto,
  outputJsonSchemaSchema,
} from "@bayes-platform/studio-contracts"

/** A field of a form or an output, as the field editor lists it. */
export type SchemaField = {
  /** A key of the list that stays the same while the field is renamed. */
  key: string
  name: string
  /**
   * The field's type, its description and its constraints (choices, range, elements), carried
   * as they are stored so the editor never drops one it does not show. A choice being written
   * may hold no value yet.
   */
  property: OutputJsonSchemaPropertyDto
  isRequired: boolean
}

/**
 * The types the editor offers. They are not the JSON types: a "choice" is a text with a list of
 * the values it may take (`enum`), and an object, which only the JSON holds, is not offered.
 */
export const SCHEMA_FIELD_TYPES = ["string", "number", "boolean", "array", "enum"] as const
export type SchemaFieldType = (typeof SCHEMA_FIELD_TYPES)[number]

/** A form or an output with no field yet: what a tool just turned on starts from. */
export const EMPTY_OUTPUT_SCHEMA: OutputJsonSchemaDto = { type: "object", properties: {} }

/** The schema a stored value holds, or `null` when it is not one the app can edit by field. */
export function readOutputSchema(value: unknown): OutputJsonSchemaDto | null {
  const parsed = outputJsonSchemaSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * The fields of a schema in the author's order: those of `propertyOrdering` first, then the
 * others in the order of `properties`.
 */
export function fieldsOf(schema: OutputJsonSchemaDto): SchemaField[] {
  const properties = new Map(Object.entries(schema.properties))
  const ordered = (schema.propertyOrdering ?? []).filter((name) => properties.has(name))
  const names = [...new Set([...ordered, ...properties.keys()])]
  return names.flatMap((name) => {
    const property = properties.get(name)
    if (!property) return []
    return [
      {
        key: crypto.randomUUID(),
        name,
        property,
        isRequired: (schema.required ?? []).includes(name),
      },
    ]
  })
}

/**
 * Whether the questions of a stored form follow an order the author set. A form with no field
 * yet does, which is how a new form starts. A form that has fields and no `propertyOrdering`
 * does not: opening it never sets an order by itself.
 */
export function hasQuestionOrder(schema: OutputJsonSchemaDto): boolean {
  if (Object.keys(schema.properties).length === 0) return true
  return (schema.propertyOrdering?.length ?? 0) > 0
}

/** Why some fields are left out of the schema, or `null` when every field is in it. */
export function fieldsProblemOf(fields: SchemaField[]): "emptyName" | "duplicateName" | null {
  const names = fields.map((field) => field.name.trim())
  if (names.some((name) => name === "")) return "emptyName"
  return new Set(names).size === names.length ? null : "duplicateName"
}

/**
 * The schema of a list of fields. A field with a blank name, or with the name of a field before
 * it, is left out until it is corrected. A choice with no value yet is a plain text. With
 * `hasOrdering`, `propertyOrdering` holds the order of the fields, which is the order the agent
 * asks its questions in; without it, the agent chooses.
 */
export function schemaOf(fields: SchemaField[], hasOrdering: boolean): OutputJsonSchemaDto {
  const properties: OutputJsonSchemaDto["properties"] = {}
  const required: string[] = []
  for (const field of fields) {
    const name = field.name.trim()
    if (!name || Object.hasOwn(properties, name)) continue
    const { enum: choices, description, ...rest } = field.property
    properties[name] = {
      ...rest,
      ...(choices && choices.length > 0 ? { enum: choices } : {}),
      ...(description?.trim() ? { description } : {}),
    }
    if (field.isRequired) required.push(name)
  }
  return {
    type: "object",
    properties,
    ...(required.length > 0 ? { required } : {}),
    ...(hasOrdering ? { propertyOrdering: Object.keys(properties) } : {}),
  }
}

/** The type the editor shows for a field: a text with choices is a choice. */
export function fieldTypeOf(field: SchemaField): SchemaFieldType | "object" {
  return field.property.enum !== undefined ? "enum" : field.property.type
}

/**
 * A field with another type. A choice is a text that gets a list of values, empty at first;
 * any other type loses its choices, and a list starts as a list of texts. The other constraints
 * stay as they are.
 */
export function withType(field: SchemaField, type: SchemaFieldType): SchemaField {
  const { enum: choices, ...rest } = field.property
  if (type === "enum") {
    return { ...field, property: { ...rest, type: "string", enum: choices ?? [] } }
  }
  const jsonType: OutputFieldTypeDto = type
  return {
    ...field,
    property: {
      ...rest,
      type: jsonType,
      ...(type === "array" && rest.items === undefined ? { items: { type: "string" } } : {}),
    },
  }
}

/** A field with a bound of its range set, or cleared by a blank or a text that is no number. */
export function withBound(
  field: SchemaField,
  bound: "minimum" | "maximum",
  text: string,
): SchemaField {
  const { [bound]: _cleared, ...rest } = field.property
  const trimmed = text.trim()
  const value = Number(trimmed)
  return {
    ...field,
    property: trimmed === "" || Number.isNaN(value) ? rest : { ...rest, [bound]: value },
  }
}

/** A new field: a text with no name yet. */
export function newField(): SchemaField {
  return { key: crypto.randomUUID(), name: "", property: { type: "string" }, isRequired: false }
}

/** The fields with one of them moved one place up or down. */
export function moveField(fields: SchemaField[], index: number, offset: -1 | 1): SchemaField[] {
  const target = index + offset
  const moved = fields[index]
  const swapped = fields[target]
  if (!moved || !swapped) return fields
  return fields.map((field, position) =>
    position === index ? swapped : position === target ? moved : field,
  )
}
