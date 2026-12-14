import {
  DEFAULT_THEMES,
  getFiletypeFromFileName,
  getThemes,
  preloadHighlighter,
} from "@pierre/diffs"

/** A text as a file the diff reads: a last line with no line break gets one, which means nothing here. */
export const contentsOf = (text: string) =>
  text === "" || text.endsWith("\n") ? text : `${text}\n`

// The app is light: the diff does not follow a dark system theme.
export const DIFF_OPTIONS = {
  diffStyle: "unified",
  disableFileHeader: true,
  overflow: "wrap",
  themeType: "light",
} as const

/** The loading of the highlighter, once per language, whether it succeeds or not. */
const highlighterLoads = new Map<string, Promise<void>>()

/**
 * The highlighter of a file's language, loaded before the first diff: a diff drawn while it loads
 * stays blank under React's StrictMode.
 */
export function highlighterFor(name: string): Promise<void> {
  const language = getFiletypeFromFileName(name)
  const loading = highlighterLoads.get(language)
  if (loading) return loading
  const loaded = preloadHighlighter({
    themes: getThemes(DEFAULT_THEMES),
    langs: [language],
  }).catch(() => undefined)
  highlighterLoads.set(language, loaded)
  return loaded
}
