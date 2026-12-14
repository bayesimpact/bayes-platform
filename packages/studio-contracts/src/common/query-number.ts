import { z } from "zod"

/** A whole number of the query, sent as text. An empty text is refused: `Number("")` is 0. */
export const queryNumberSchema = (numberSchema: z.ZodNumber) =>
  z.codec(z.string().trim().min(1), numberSchema, {
    decode: (text) => Number(text),
    encode: (value) => String(value),
  })
