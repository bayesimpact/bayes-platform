import { z } from "zod"

/** A value that may be absent or blank: both read as undefined. */
const optionalText = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined)

/** A JSON object of extra authorize parameters, such as `{"organization":"org_123"}` for Auth0. */
const authorizationParamsSchema = optionalText.transform((raw, context) => {
  if (!raw) return {}
  try {
    return z.record(z.string(), z.string()).parse(JSON.parse(raw))
  } catch {
    context.addIssue({ code: "custom", message: "must be a JSON object of strings" })
    return z.NEVER
  }
})

/** A link the install may set, such as its help center: absent, blank or an http(s) URL. */
const optionalUrl = optionalText.pipe(z.url({ protocol: /^https?$/ }).optional())

/**
 * The origin that serves the sandbox of MCP Apps: absent, blank or an http(s) origin with no
 * path, in which `{label}` may stand for a label of the app's MCP server.
 */
const optionalSandboxOrigin = optionalText.refine(
  (template) => {
    if (template === undefined) return true
    const candidate = template.replaceAll("{label}", "label")
    return URL.canParse(candidate) && /^https?:\/\/[^/]+$/.test(candidate)
  },
  { message: "must be an http(s) origin with no path, such as https://{label}.example.org" },
)

/** What every mode of the app configures. */
const sharedConfigSchema = z.object({
  /** The install's help center, which the user menu links to when it is set. */
  helpCenterUrl: optionalUrl,
  /** The deployed image tag (`26.10.7`, `main-1234-abc1234`), which the deployment sets. */
  appVersion: optionalText,
  /** The commit the image was built from. */
  gitSha: optionalText,
  /**
   * The origin that serves the sandbox of MCP Apps, apart from the app's own, such as
   * `https://{label}.staging.bayes-usercontent.org`: `{label}` stands for a label of the app's MCP
   * server. Unset, an app runs in a frame with an opaque origin that the app writes itself.
   */
  mcpAppSandboxOrigin: optionalSandboxOrigin,
  /** The base URL of the agent embed bundle (`launcher.js`, `index.html`); this origin when unset. */
  agentWidgetUrl: optionalUrl,
  /**
   * The id of this production build, which its `version.json` publishes too: an open tab learns
   * from that file that another build replaced its own. Undefined in dev, the tests and Storybook.
   */
  buildId: optionalText,
})

const apiModeConfigSchema = sharedConfigSchema.extend({
  mode: z.literal("api"),
  oidcAuthority: z.url(),
  oidcClientId: z.string().min(1),
  oidcAudience: optionalText,
  oidcScope: optionalText,
  oidcAuthorizationParams: authorizationParamsSchema,
})

/** The mock mode serves every screen from the MSW handlers, with no API and no sign-in: Storybook. */
const mockModeConfigSchema = sharedConfigSchema.extend({ mode: z.literal("mock") })

const configSchema = z.discriminatedUnion("mode", [apiModeConfigSchema, mockModeConfigSchema])

export type AppConfig = z.output<typeof configSchema>

/**
 * The app's configuration, read once at startup: `window.__CONFIG__`, which the API injects into
 * index.html when it serves the app, then the `VITE_*` values of the build. This file is the only
 * one that reads `import.meta.env`, and nothing here is secret.
 */
/**
 * Whether this build runs the mock mode, Vite's `mock` mode, which Storybook sets. A constant of
 * the build, so the production bundle has no mocked sign-in.
 */
export const isMockMode = import.meta.env.MODE === "mock"

function readConfig(): AppConfig {
  const env = import.meta.env
  // The stories show the help center's link and the version, with sample values.
  if (isMockMode) {
    return {
      mode: "mock",
      helpCenterUrl: "https://help.example.org",
      appVersion: "26.10.7",
      gitSha: undefined,
      mcpAppSandboxOrigin: undefined,
      agentWidgetUrl: "https://embed.example.org",
      buildId: undefined,
    }
  }

  const buildTime = {
    helpCenterUrl: env.VITE_HELP_CENTER_URL,
    appVersion: env.VITE_APP_VERSION,
    gitSha: env.VITE_GIT_SHA,
    mcpAppSandboxOrigin: env.VITE_MCP_APP_SANDBOX_ORIGIN,
    agentWidgetUrl: env.VITE_AGENT_WIDGET_URL,
    buildId: env.VITE_BUILD_ID,
    oidcAuthority: env.VITE_OIDC_AUTHORITY,
    oidcClientId: env.VITE_OIDC_CLIENT_ID,
    oidcAudience: env.VITE_OIDC_AUDIENCE,
    oidcScope: env.VITE_OIDC_SCOPE,
    oidcAuthorizationParams: env.VITE_OIDC_AUTHORIZATION_PARAMS,
  }
  const injected = Object.fromEntries(
    Object.entries(window.__CONFIG__ ?? {}).filter(([, value]) => value !== undefined),
  )
  const result = configSchema.safeParse({ mode: "api", ...buildTime, ...injected })
  if (!result.success) {
    throw new Error(`The app's configuration is invalid:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

export const appConfig = readConfig()

/**
 * The version the user menu shows: the deployed tag, or the short commit when only the build knows
 * it. Undefined when neither is set, as in local dev.
 */
export function displayedVersion({
  appVersion,
  gitSha,
}: Pick<AppConfig, "appVersion" | "gitSha">): string | undefined {
  return appVersion ?? gitSha?.slice(0, 7)
}

/**
 * The path the app is served under, with its slashes, which the API serves it at: Vite's `base` in
 * vite.config.ts is the same. A constant rather than `import.meta.env.BASE_URL`, which Vitest sets
 * to `/`, so the tests run the app under its real path.
 */
export const appBasePath = "/playground/"

/**
 * The platform's home, on the app's origin: the page of apps/web that lists the person's apps,
 * where a person who cannot open this app goes back to.
 */
export const platformHomePath = "/onboarding"
