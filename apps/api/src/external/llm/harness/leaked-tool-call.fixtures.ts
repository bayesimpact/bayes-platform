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
