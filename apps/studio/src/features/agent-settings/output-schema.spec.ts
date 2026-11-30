import { describe, expect, it } from "vitest"
import {
  fieldsOf,
  fieldsProblemOf,
  moveField,
  newField,
  readOutputSchema,
  schemaOf,
  withType,
} from "./output-schema"

const schema = {
  type: "object" as const,
  properties: {
    summary: { type: "string" as const, description: "A short summary" },
    title: { type: "string" as const },
    score: { type: "number" as const },
  },
  required: ["title"],
  propertyOrdering: ["title", "summary"],
}

describe("the fields of a schema", () => {
  it("come in the author's order, then the others, each with whether it is required", () => {
    expect(fieldsOf(schema).map((field) => [field.name, field.isRequired])).toEqual([
      ["title", true],
      ["summary", false],
      ["score", false],
    ])
  })

  it("make the same schema again, with the order of a form", () => {
    expect(schemaOf(fieldsOf(schema), true)).toEqual({
      ...schema,
      propertyOrdering: ["title", "summary", "score"],
    })
    expect(schemaOf(fieldsOf(schema), false)).not.toHaveProperty("propertyOrdering")
  })

  it("make no schema while a name is blank or used twice", () => {
    const [title, summary] = fieldsOf(schema)
    if (!title || !summary) throw new Error("The schema has two fields")
    expect(fieldsProblemOf([title, { ...summary, name: " " }])).toBe("emptyName")
    expect(fieldsProblemOf([title, { ...summary, name: "title" }])).toBe("duplicateName")
    expect(fieldsProblemOf([title, summary])).toBeNull()
  })

  it("change type, move and grow", () => {
    const fields = fieldsOf(schema)
    const [title] = fields
    if (!title) throw new Error("The schema has a field")

    expect(withType(title, "array").property).toEqual({ type: "array", items: { type: "string" } })
    expect(moveField(fields, 0, 1).map((field) => field.name)).toEqual([
      "summary",
      "title",
      "score",
    ])
    expect(moveField(fields, 0, -1)).toBe(fields)
    expect(newField(fields).name).toBe("field_4")
  })
})

describe("readOutputSchema", () => {
  it("reads a stored schema, and refuses what is not one", () => {
    expect(readOutputSchema(schema)).toEqual(schema)
    expect(readOutputSchema({ type: "object", properties: {}, required: ["gone"] })).toBeNull()
    expect(readOutputSchema(undefined)).toBeNull()
  })
})
