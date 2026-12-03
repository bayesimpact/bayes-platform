/**
 * The dev server of the agent widget, which the launcher stories load in their iframes: in a
 * worktree environment, the widget app of that worktree (`<name>-agent-widget-storybook.<domain>` loads
 * `<name>-agent-widget.<domain>`, and `<name>-embed-storybook.<domain>` loads `<name>-embed.<domain>`
 * in an environment that keeps the former names); otherwise http://localhost:5175, which
 * `npm run dev` in apps/agent-widget starts.
 */
export function widgetDevServer(): string {
  const { protocol, hostname, port } = window.location
  const worktreeHost = hostname.replace(/-(agent-widget|embed)-storybook\./, "-$1.")
  if (worktreeHost === hostname) return "http://localhost:5175"
  return `${protocol}//${worktreeHost}${port ? `:${port}` : ""}`
}
