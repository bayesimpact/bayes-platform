import { Button } from "@bayes-platform/app-ui/components/button"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { DownloadIcon } from "lucide-react"

import { HighlightedCodeBlock } from "../components/HighlightedCodeBlock"
import { LONG_CODE } from "./story-data"

const TYPESCRIPT = `type Plan = { name: string; seats: number; price: number }

export function priceOf(plan: Plan, months: number): number {
  // A yearly plan costs two months less.
  return months >= 12 ? plan.price * (months - 2) : plan.price * months
}`

/** One sample per language the highlighter knows. */
const SAMPLES: Record<string, string> = {
  python:
    'def price_of(plan, months):\n    """A yearly plan costs two months less."""\n    return plan["price"] * (months - 2 if months >= 12 else months)',
  javascript: 'const plans = await fetch("/v1/plans").then((response) => response.json())',
  json: '{\n  "plan": "pro",\n  "seats": 5,\n  "renews": "monthly"\n}',
  bash: 'curl -H "Authorization: Bearer $API_KEY" https://api.example.org/v1/plans',
  sql: "SELECT name, price\nFROM plans\nWHERE seats >= 5\nORDER BY price;",
  yaml: "plan: pro\nseats: 5\nbilling:\n  renews: monthly",
  css: ".plan-card {\n  border-radius: 12px;\n  padding: 16px;\n}",
  html: '<section class="plan">\n  <h2>Pro</h2>\n  <p>$20 a month</p>\n</section>',
  diff: "- plan: free\n+ plan: pro\n  seats: 5",
  markdown: "# Plans\n\n- **Free**: one seat\n- **Pro**: five seats",
  tsx: "export function PlanCard({ name }: { name: string }) {\n  return <h2>{name}</h2>\n}",
  ansi: "\u001b[32m✔\u001b[0m Plan updated to \u001b[1mPro\u001b[0m",
}

/** A line far longer than the block, which only `canWrap` lets the person wrap. */
const LONG_LINES = `{"plan":"pro","seats":5,"features":["priority support","shared account","invoices by email","yearly discount","team management","usage reports"]}
{"plan":"team","seats":20,"features":["dedicated support","single sign-on","audit log","custom roles","everything in the Pro plan"]}`

/**
 * Code highlighted by the shadcn Code Block, with its language and a copy button. A long result
 * can number and wrap its lines (`canWrap`) and show its start only (`isCollapsible`).
 */
const meta = {
  title: "Chat/Markdown/HighlightedCodeBlock",
  component: HighlightedCodeBlock,
  args: { code: TYPESCRIPT, language: "typescript" },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HighlightedCodeBlock>

export default meta
type Story = StoryObj<typeof meta>

/** TypeScript, with its language in the header and a copy button. */
export const Default: Story = {}

/** An alias of a language (`ts`, `py`, `sh`, `yml`…) highlights as the language. */
export const LanguageAlias: Story = {
  args: { language: "ts" },
}

/** Every language the highlighter loads, one block each. */
export const EveryLanguage: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      {Object.entries(SAMPLES).map(([language, code]) => (
        <HighlightedCodeBlock key={language} code={code} language={language} />
      ))}
    </div>
  ),
}

/** A language the highlighter does not know: plain text, under its name. */
export const UnknownLanguage: Story = {
  args: {
    language: "rust",
    code: 'fn main() {\n    println!("Pro plan: $20 a month");\n}',
  },
}

/** No language: the header reads "text". */
export const NoLanguage: Story = {
  args: { language: "", code: "Plan: Pro\nSeats: 5\nPrice: $20 a month" },
}

/** A title of the page's in place of the language (`title`). */
export const WithTitle: Story = {
  args: { title: "plans.ts" },
}

/** The page's actions in place of the copy button (`actions`), such as a download. */
export const WithActions: Story = {
  args: {
    title: "plans.json",
    language: "json",
    code: SAMPLES.json,
    actions: (
      <Button variant="ghost" size="icon-xs" aria-label="Download the file">
        <DownloadIcon aria-hidden className="size-3.5" />
      </Button>
    ),
  },
}

/** The code still streams (`isIncomplete`): the copy button is off. */
export const Incomplete: Story = {
  args: { isIncomplete: true, code: "export function priceOf(plan: Plan) {\n  return plan." },
}

/** Numbered lines and a toggle that wraps the long ones (`canWrap`): a document. */
export const CanWrap: Story = {
  args: { canWrap: true, language: "json", code: LONG_LINES },
}

/** A long code shows its first 24 lines, and the rest on demand (`isCollapsible`). */
export const Collapsible: Story = {
  args: { isCollapsible: true, code: LONG_CODE },
}

/** A code of 24 lines or less never folds, even when collapsible. */
export const CollapsibleButShort: Story = {
  args: { isCollapsible: true },
}

/** A long document: numbered, wrappable and folded, with a title and its own action. */
export const LongDocument: Story = {
  args: {
    canWrap: true,
    isCollapsible: true,
    title: "plans.ts",
    code: LONG_CODE,
  },
}
