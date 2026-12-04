import { fileURLToPath } from "node:url"
import { lingui } from "@lingui/vite-plugin"
import type { StorybookConfig } from "@storybook/react-vite"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"

// The domain a worktree environment serves its Storybooks on, which it hands to Vite this way.
const environmentDomain = process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS

/**
 * The Storybook of the chat: each component of the package, and each of its options, on the test
 * chat of `src/test/` and handlers of MSW, with no app around it and no API.
 */
const config: StorybookConfig = {
  stories: ["../src/stories/**/*.stories.tsx"],
  // An MCP server at /mcp, for agents to list the stories and read their components.
  addons: ["@storybook/addon-mcp"],
  framework: "@storybook/react-vite",
  features: { componentsManifest: true },
  core: {
    disableTelemetry: true,
    allowedHosts: [".connect.localhost", ...(environmentDomain ? [environmentDomain] : [])],
  },
  // The package has no Vite config of its own, only Vitest's: the plugins of the apps that
  // render it, so the stories compile as the Desk does.
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    plugins: [
      ...(viteConfig.plugins ?? []),
      react({
        babel: {
          plugins: [
            // Lingui's macros compile before the React Compiler sees the components.
            "@lingui/babel-plugin-lingui-macro",
            // A component the compiler gives up on fails Storybook, as it fails the specs.
            ["babel-plugin-react-compiler", { panicThreshold: "all_errors" }],
          ],
        },
      }),
      // The catalogs of the chat and of app-ui, which the language of the toolbar loads.
      lingui({ configPath: fileURLToPath(new URL("./lingui.config.ts", import.meta.url)) }),
      tailwindcss(),
    ],
  }),
}

export default config
