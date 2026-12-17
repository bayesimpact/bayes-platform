import { z } from "zod"
import { ObjectSchema } from "./object-schema"

describe("ObjectSchema", () => {
  it("checks the object against a zod schema", () => {
    const schema = ObjectSchema.zod(z.object({ query: z.string() }))
    expect(schema.parse({ query: "opening hours" })).toEqual({
      success: true,
      value: { query: "opening hours" },
    })
    expect(schema.parse({ query: 3 }).success).toBe(false)
  })

  it("passes the object through with a JSON Schema, which checks nothing", () => {
    const schema = ObjectSchema.json({
      type: "object",
      properties: { query: { type: "string" } },
    })
    expect(schema.parse({ query: 3 })).toEqual({ success: true, value: { query: 3 } })
  })
})
