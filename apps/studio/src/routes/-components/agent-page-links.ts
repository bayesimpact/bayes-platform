/**
 * Whether the sidebar shows the links to the pages about an agent under its version in
 * production: rename, analytics, embed, categories, feedback, members and safety. They are hidden
 * for now and come back when this turns true. Their pages and sheets stay, and still open from
 * their URL. The specs turn it on (`src/test/setup.ts`), so the links keep working until then.
 */
export const agentPageLinks = { isShown: false }
