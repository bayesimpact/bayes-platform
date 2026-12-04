import { buildForm } from "./story-data"

// The forms of the stories of the form fields and of their panel.

/**
 * A form with every kind of value an agent notes, and the label each kind of key reads as: a
 * text, a number with its separators, yes and no, a list of plain values, a date as the agent
 * wrote it, an object and a list of objects as JSON, an empty text, a field with no value, and a
 * value the schema does not list, which comes last.
 */
export const formOfEveryValue = buildForm({
  state: {
    fullName: "Alex Martin",
    seat_count: 1250,
    monthlyBudget: 1999.5,
    wantsInvoice: true,
    "has-discount": false,
    preferredChannels: ["Email", "Phone", 3],
    startDate: "2026-12-01",
    billingAddress: { street: "1 Main Street", city: "Springfield" },
    teamMembers: [{ name: "Sam" }, { name: "Robin" }],
    companyNote: "",
    PDFUrl: "https://example.org/quote.pdf",
    extraNote: "Asked for a call back on Monday.\nPrefers mornings.",
  },
  outputJsonSchema: {
    properties: {
      fullName: { type: "string" },
      seat_count: { type: "number" },
      monthlyBudget: { type: "number" },
      wantsInvoice: { type: "boolean" },
      "has-discount": { type: "boolean" },
      preferredChannels: { type: "array" },
      startDate: { type: "string" },
      billingAddress: { type: "object" },
      teamMembers: { type: "array" },
      companyNote: { type: "string" },
      phoneNumber: { type: "string" },
      PDFUrl: { type: "string" },
    },
  },
})

/** The same values in an order of the schema's own, which the fields follow. */
export const formInSchemaOrder = buildForm({
  state: { plan: "Pro", seats: 5, fullName: "Alex Martin" },
  outputJsonSchema: {
    properties: { fullName: {}, plan: {}, seats: {} },
    propertyOrdering: ["plan", "seats", "fullName"],
  },
})

/** A form whose agent gave no schema: the noted values alone, in their order. */
export const formWithoutSchema = buildForm({
  state: { plan: "Team", seats: 12, wantsInvoice: false },
  outputJsonSchema: undefined,
})

/** A form the agent noted nothing in yet, with no schema. */
export const emptyForm = buildForm({ state: {}, outputJsonSchema: undefined })

/** A form whose schema lists fields the agent did not fill in yet: each one reads a dash. */
export const formWithNothingFilled = buildForm({ state: {} })

/** The form of a second agent the conversation was handed to. */
export const secondAgentForm = buildForm({
  agentId: "4fc27a8e-5b6d-4c9e-8f0a-1b2c3d4e5f60",
  agentName: "Billing Specialist",
  status: "concluded",
  state: { plan: "Team", seats: 12, wantsInvoice: false },
  outputJsonSchema: undefined,
})
