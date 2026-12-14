import { describe, expect, it } from "vitest"
import {
  fieldsOf,
  fieldsProblemOf,
  fieldTypeOf,
  hasQuestionOrder,
  moveField,
  newField,
  readOutputSchema,
  schemaOf,
  withBound,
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

  it("leave out a field whose name is blank or used before, and say so", () => {
    const [title, summary] = fieldsOf(schema)
    if (!title || !summary) throw new Error("The schema has two fields")
    const blank = [title, { ...summary, name: " " }]
    const twice = [title, { ...summary, name: "title" }]

    expect(fieldsProblemOf(blank)).toBe("emptyName")
    expect(Object.keys(schemaOf(blank, true).properties)).toEqual(["title"])
    expect(fieldsProblemOf(twice)).toBe("duplicateName")
    expect(schemaOf(twice, true)).toEqual({
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
      propertyOrdering: ["title"],
    })
    expect(fieldsProblemOf([title, summary])).toBeNull()
  })

  it("keep an order of the questions only when the author set one", () => {
    expect(hasQuestionOrder(schema)).toBe(true)
    expect(hasQuestionOrder({ type: "object", properties: {} })).toBe(true)
    expect(hasQuestionOrder({ type: "object", properties: { title: { type: "string" } } })).toBe(
      false,
    )
  })

  it("turn a text into a choice and back, a choice with no value yet being a plain text", () => {
    const [title] = fieldsOf(schema)
    if (!title) throw new Error("The schema has a field")
    const choice = withType(title, "enum")

    expect(fieldTypeOf(choice)).toBe("enum")
    expect(schemaOf([choice], false).properties.title).toEqual({ type: "string" })
    const filled = { ...choice, property: { ...choice.property, enum: ["Low", "High"] } }
    expect(schemaOf([filled], false).properties.title).toEqual({
      type: "string",
      enum: ["Low", "High"],
    })
    expect(withType(filled, "number").property).toEqual({ type: "number" })
  })

  it("set and clear the bounds of a number", () => {
    const [, , score] = fieldsOf(schema)
    if (!score) throw new Error("The schema has three fields")
    const bounded = withBound(withBound(score, "minimum", "0"), "maximum", " 10 ")

    expect(bounded.property).toEqual({ type: "number", minimum: 0, maximum: 10 })
    expect(withBound(bounded, "minimum", "").property).toEqual({ type: "number", maximum: 10 })
    expect(withBound(bounded, "maximum", "many").property).toEqual({ type: "number", minimum: 0 })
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
    expect(newField()).toMatchObject({ name: "", property: { type: "string" } })
  })
})

describe("readOutputSchema", () => {
  it("reads a stored schema, and refuses what is not one", () => {
    expect(readOutputSchema(schema)).toEqual(schema)
    expect(readOutputSchema({ type: "object", properties: {}, required: ["gone"] })).toBeNull()
    expect(readOutputSchema(undefined)).toBeNull()
  })
})
