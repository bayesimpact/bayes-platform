/** The app under test, its sign-in page and the person who signs in. */
export type Target = { baseUrl: string; issuerUrl: string; userEmail: string }

/**
 * Where the journeys run: the `E2E_*` variables first, then the environment of the worktree
 * (`infra/worktree/.env`), then the main checkout's dev servers.
 */
export function resolveTarget(
  env: Record<string, string | undefined>,
  worktreeEnv: Record<string, string | undefined>,
): Target {
  return {
    baseUrl: withoutTrailingSlash(
      env.E2E_BASE_URL || worktreeEnv.WT_ORIGIN || "https://connect.localhost:5177",
    ),
    issuerUrl: withoutTrailingSlash(
      env.E2E_OIDC_ISSUER_URL || worktreeEnv.WT_AUTH_ISSUER || "http://localhost:5556",
    ),
    userEmail: env.E2E_USER_EMAIL || "admin@example.org",
  }
}

function withoutTrailingSlash(url: string): string {
  return url.replace(/\/+$/u, "")
}
