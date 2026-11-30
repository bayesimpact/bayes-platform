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
  property: OutputJsonSchemaPropertyDto
  isRequired: boolean
}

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

/** Why a list of fields makes no schema yet, or `null` when it does. */
export function fieldsProblemOf(fields: SchemaField[]): "emptyName" | "duplicateName" | null {
  const names = fields.map((field) => field.name.trim())
  if (names.some((name) => name === "")) return "emptyName"
  return new Set(names).size === names.length ? null : "duplicateName"
}

/**
 * The schema of a list of fields. A form keeps the order of its questions in `propertyOrdering`;
 * an extraction's output has no order to keep.
 */
export function schemaOf(fields: SchemaField[], hasOrdering: boolean): OutputJsonSchemaDto {
  const names = fields.map((field) => field.name.trim())
  const required = fields.filter((field) => field.isRequired).map((field) => field.name.trim())
  return {
    type: "object",
    properties: Object.fromEntries(fields.map((field) => [field.name.trim(), field.property])),
    ...(required.length > 0 ? { required } : {}),
    ...(hasOrdering ? { propertyOrdering: names } : {}),
  }
}

/** A field with another type: an array starts as a list of texts, and loses what no longer fits. */
export function withType(field: SchemaField, type: OutputFieldTypeDto): SchemaField {
  const { description } = field.property
  return {
    ...field,
    property: {
      type,
      ...(description === undefined ? {} : { description }),
      ...(type === "array" ? { items: { type: "string" } } : {}),
    },
  }
}

/** A new field, named after its place so it differs from the others. */
export function newField(fields: SchemaField[]): SchemaField {
  const names = new Set(fields.map((field) => field.name))
  let index = fields.length + 1
  while (names.has(`field_${index}`)) index += 1
  return {
    key: crypto.randomUUID(),
    name: `field_${index}`,
    property: { type: "string" },
    isRequired: false,
  }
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
