// Tool calls models verbalized in their text instead of calling the tool,
// captured in production.

// gemini-3.5-flash-lite: the call as pseudo-XML.
export const LEAKED_PSEUDO_CALL =
  '<call:default_api:mandatory_tool xmlns:default_api="default_api" categoryNames:[greetings,QA],suggestedTitle:Règles de Warmachine et pays de pays/>'

// Opens with `<function:` and ends at the closing brace of its arguments:
// there is no `>` at all.
export const LEAKED_FUNCTION_CALL =
  "<function:default_api:mandatory_tool{categoryNames:[test],suggestedTitle:null}"

// No `<` at all: the namespace is glued to a garbled word and only the
// argument braces delimit the call.
export const LEAKED_BARE_CALL =
  "Lie:default_api:mandatory_tool{categoryNames:[],suggestedTitle:null}"

// Gemma: the bare tool name glued to its arguments, with no `<`, no `call:`
// and no `default_api:` at all.
export const LEAKED_NAME_ONLY_CALL =
  "mandatory_tool{categoryNames:[greetings,QA],suggestedTitle:Horaires d'ouverture le week-end}"

/**
 * Long texts that hold no complete call, each a shape on which a pattern that scans the rest of
 * the text again from every position takes seconds instead of milliseconds.
 */
export const LONG_LOOKALIKES: Array<{ shape: string; text: string }> = [
  { shape: "a run with no space", text: "-".repeat(64_000) },
  { shape: "a table separator", text: "|---".repeat(16_000) },
  { shape: "a repeated namespace", text: "Lie:default_api:".repeat(300) },
  {
    shape: "a repeated namespace before unbalanced braces",
    text: `${"default_api:".repeat(400)}a{b:{`,
  },
  { shape: "tags that never close", text: "<call:".repeat(16_000) },
]

/** Linear work on the texts above takes a few milliseconds: the margin is for a busy machine. */
export const LONG_LOOKALIKE_BUDGET_MS = 250
