import type { Meta, StoryObj } from "@storybook/react-vite"
import { FormFields } from "../components/FormFields"
import {
  emptyForm,
  formInSchemaOrder,
  formOfEveryValue,
  formWithNothingFilled,
  formWithoutSchema,
} from "./form-samples"
import { buildForm } from "./story-data"

/**
 * The fields of a form, in the schema's order, each with the value the agent noted, as text in
 * the person's language, or a dash. A field reads its label from its key.
 */
const meta = {
  title: "Chat/Panels/FormFields",
  component: FormFields,
  args: { form: buildForm() },
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormFields>

export default meta
type Story = StoryObj<typeof meta>

/** The form of the samples: texts, a number and a yes, and a field not filled in yet. */
export const Default: Story = {}

/**
 * Every kind of value: a text, numbers with separators, yes and no, a list on one line, a date as
 * written, objects as JSON, an empty text and a missing value as a dash, a text on two lines,
 * and a value the schema does not list, last. Keys in camelCase, snake_case, kebab-case and with
 * an acronym all read as words. Switch the language to see numbers and yes or no change.
 */
export const EveryKindOfValue: Story = {
  args: { form: formOfEveryValue },
}

/** The schema gives an order of its own: the fields follow it. */
export const SchemaOrder: Story = {
  args: { form: formInSchemaOrder },
}

/** The agent gave no schema: the values it noted, in their order. */
export const WithoutSchema: Story = {
  args: { form: formWithoutSchema },
}

/** The schema lists fields the agent did not fill in yet: a dash for each. */
export const NothingFilledYet: Story = {
  args: { form: formWithNothingFilled },
}

/** No schema and no value: the form says nothing was noted yet. */
export const Empty: Story = {
  args: { form: emptyForm },
}
