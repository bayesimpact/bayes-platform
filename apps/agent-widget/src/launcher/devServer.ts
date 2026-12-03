/**
 * The dev server of the agent widget, which the launcher stories load in their iframes: in a
 * worktree environment, the widget app of that worktree (`<name>-agent-widget-storybook.<domain>`
 * loads `<name>-agent-widget.<domain>`); otherwise http://localhost:5175, which `npm run dev` in
 * apps/agent-widget starts.
 */
export function widgetDevServer(): string {
  const { protocol, hostname, port } = window.location
  const worktreeHost = hostname.replace("-agent-widget-storybook.", "-agent-widget.")
  if (worktreeHost === hostname) return "http://localhost:5175"
  return `${protocol}//${worktreeHost}${port ? `:${port}` : ""}`
}
