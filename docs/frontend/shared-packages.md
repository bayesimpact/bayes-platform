# Shared packages

The packages no app owns, which the apps of the stack of
[ADR 0031](../adr/0031-frontend-stack-for-agent-built-apps.md) share. This file is the one list
of them: what each one holds, who imports it, what it may depend on, what it must not hold and
what to run after a change. The ADR keeps the reasons each one was shared, and
[the conventions](conventions.md) keep the rules of the apps. When another file and this one
disagree on a shared package, this one wins: fix the other.

Read the row of a package before you change it. A change to a shared package reaches every app
that imports it at once.

## The packages

| Package | Holds | Imported by |
|---|---|---|
| `packages/permissions` (`@bayes-platform/permissions`) | The RBAC permission catalog: the one place a permission string is declared | `api-contracts`, which re-exports it for the API and `apps/web`; the Desk and Evaluation contracts, which re-export the constants their apps read |
| `packages/schema-route` (`@bayes-platform/schema-route`) | `defineSchemaRoute`, `defineStreamRoute`, the types of a route and the body of an error response | The Desk and Evaluation contracts, which re-export it; the API's `src/common/schema-route/`; `api-client`; `chat-contracts` |
| `packages/chat-contracts` (`@bayes-platform/chat-contracts`) | The chat's Zod schemas (a conversation, its forms, the documents its replies cite), the params of a project's and an agent's routes, and the routes of a conversation and of its documents under an app's project path (`conversationRoutesAt`, `documentsRoutesAt`) | The Desk and Evaluation contracts, which re-export it and declare its routes under their `PROJECT_PATH`; `chat` |
| `packages/sign-in` (`@bayes-platform/sign-in`) | The OIDC client on the session every app of the origin shares, the guards against sign-in loops, the reading of the provider's and the API's sign-in refusals, the `login_hint` of an invitation's link | The `lib/auth/` of the Desk and of Evaluation, and nothing else of an app; `api-client` |
| `packages/api-client` (`@bayes-platform/api-client`) | `createApiClient` on the app's session, the reading of server-sent events, the retry rule of the queries | The `lib/api-client.ts` of the Desk and of Evaluation, and nothing else of an app; `chat`, for its types only |
| `packages/frontend-lib` (`@bayes-platform/frontend-lib`) | Hooks and helpers that hold nothing of an app: the loaders' `startQuery` and `loaderStaleTime`, `pollWhile`, `hasOwnKey`, dates and sizes on `Intl`, the safe URLs, the upload to a signed URL, the highlights of quoted passages, `useNow`, `useMediaQuery`, `useResizableWidth`, `useSidebarPeek`, `useSpeechRecognition`, `useStoredFlag` (its `src/index.ts` lists them) | The Desk and Evaluation, directly, from any folder; `chat`; `app-ui` |
| `packages/chat` (`@bayes-platform/chat`) | The chat's logic and hooks: its messages and the stream of a reply (`toChatMessages`, `applyReplyEvent`), the annotations and quoted passages, the task checks, the MCP Apps and the resources of a reply, the document of the message box, the form that reports a problem with a reply, the texts of a form's fields (`fieldLabelOf`, `fieldTextOf`). Its calls to the API: the chat object (`createChat`, `ChatProvider`, `useChat`), the queries of a conversation's messages, of its MCP Apps and of a document's public state, the mutation hooks (`useSendMessage`, `useSendFeedback`, `useOpenDocument`, `useOpenAttachment`, `useConversationSend`), the stream of a reply and the upload of an attachment. Its components (`src/components/`): the view of a conversation (`ConversationView`), the message box, the view of a reply with its sources, its resources, its MCP App cards and its feedback, the forms and the resource panels. Its Markdown (`Markdown`, `HighlightedCodeBlock`, the highlighter), its catalog of translations (`src/locales/`) and its stylesheet (`src/styles/chat.css`: the chat's tokens and highlights, and the Tailwind sources of Streamdown and of the package's folder). Its Storybook (`.storybook/`, `src/stories/`): each component and each of its options, on the test chat of `src/test/` and MSW, in each language of the catalog (`npm run storybook -w @bayes-platform/chat`, port 6012) | The Desk and Evaluation, directly, from any folder: the components and hooks through the index, the catalog through `loadMessages` of `@bayes-platform/chat/locales`, and the stylesheet through `@bayes-platform/chat/chat.css`, which each app's `global.css` imports after the stylesheet of `app-ui`; `apps/agent-widget`, for the Bayes Impact loader alone, by its path (`@bayes-platform/chat/components/DotGridLoader`), with its classes read by the widget's Tailwind (`@source`) and `cn` resolved to the widget's own (`vite.config.ts`), so nothing else of the package reaches partner pages |
| `packages/app-ui` (`@bayes-platform/app-ui`) | The shadcn components on Base UI, the `use-mobile` hook, `shadcn.css` and the stylesheet of the design tokens (`globals.css`); compositions written by hand that know no feature (`src/compositions/`: `SidePanel`, which the host's « Panel options » (`SidePanelControlsMenu`) gives a third or half of the room it shares with the page beside the sidebar, or the whole window, which the device keeps with its width, `ResizeHandle`, `HeaderActions`, `CopyButton`, `RelativeTime`, `ExternalLink`, `ShortcutKeys`; the host of the side panel's tabs, `SidePanelHostProvider` with its shortcut, ⌘J by default, `SidePanelHost`, `useSidePanelOpener` and `useShowSidePanelTab`, which brings the tab of what the person picks in front with the focus, though its panel mounts again for the pick, and its menus, the bar's button `SidePanelHostToggle`, « + » `SidePanelOpenMenu`, `SidePanelMoreTabsMenu` and `SidePanelControlsMenu`, on the lines of `SidePanelOpenerItem`; `useStoredPanelOpening`, whether a panel shows as the device keeps it, else as the window's room says, once the page is ready) and their catalog of translations (`src/locales/`). `src/testing/side-panel.ts` holds what the apps' specs and stories do with the side panel as a person does (`openInSidePanel`, `closeSidePanel`, `sidePanelTabs`, `tabTitles`, `barMenuItems`). Three contexts come from each app's shell: `SidePanelStorageKeyContext` (the key of the saved panel width, and of the full screen beside it) and `SidebarFoldContext` (how a panel folds the sidebar for the visit alone), which `SidePanel` reads, and `HeaderActionsContext` (the element of the page's actions), which `HeaderActions` reads. A panel the page shows by itself leaves the focus on the page unless it covers it, and the preset it opens at (`initialPreset`) is not kept: `onWidthChosen` says when the person gives a width of their own. A `.ts` file of `src/compositions/`, as a context is, needs its own entry in the package's `exports`, since the pattern of the compositions matches `.tsx` files only | The Desk and Evaluation: each component and each composition by its path, the catalog through `loadMessages` of `@bayes-platform/app-ui/locales`, and `globals.css` from the app's `global.css`; the apps' specs and stories, for `@bayes-platform/app-ui/testing/side-panel`; `chat`, for its components, the host's context and `useSidePanelOpener`. `npx shadcn@latest add`, run in an app, writes into `src/components/` |
| `packages/frontend-config` (`@bayes-platform/frontend-config`) | The Biome rules of the apps (`biome.app.json`), the GritQL plugins and the `check-component-files` check | The `biome.json` of the Desk, of Evaluation, of `frontend-lib`, of `chat` and of `app-ui`, which extend it; the `check:components` script of each app, of `chat` and of `app-ui` |
| `packages/mcp-app-host` (`@bayes-platform/mcp-app-host`) | The sandbox of MCP Apps: the page of the outer frame, the transport between the frames, the Content Security Policy, the checks on what an app asks for | `chat`, `apps/web` and `apps/agent-widget`; no file of the Desk or of Evaluation imports it |

The chat is shared whole: its logic, its calls to the API, its components, its Markdown, its
texts and its stylesheet live once in `packages/chat`. Each app keeps four things. It creates one
chat object in `features/conversation/chat.ts`, which gives where the API is (its routes and its
API client's functions), the app's settings, the texts that name the app (as messages of the
app's own catalog) and what the app does when a tool runs and when a reply ends. It writes the
component that owns a conversation (`ConversationPage` in the Desk, `TesterSessionPage` in
Evaluation), which gives `ConversationView` its slots: the forms (`forms`), the header
(`headerStart`, `headerEnd`), a side panel (`sidePanel`, a tab of the side panel host beside the
chat's forms and resources, whose menus open the forms through `useFormsOpener`), the bar of the
message box (`composerToolbar`), what is drawn over it (`composerDecoration`), and the extras and
the actions of a reply (`renderReplyExtras`, `renderReplyActions`). It keeps what only that app
shows (the Desk's memory, Evaluation's feedback panel). It loads the catalog of the package.

`packages/desk-contracts` and `packages/eval-contracts` are not shared: each belongs to its app.
`packages/studio-contracts` belongs to the new Studio (`apps/studio`) the same way.
`packages/ui` and `packages/api-contracts` belong to `apps/web` and the API, and are out of
bounds for the apps of the stack.

The new Studio is set up on the stack too. It imports `api-client`, `app-ui`, `chat`,
`frontend-lib`, `sign-in` and `frontend-config` as the Desk and Evaluation do, and its contracts
import `permissions` and re-export `schema-route` and `chat-contracts`: where this file names
the Desk and Evaluation as the users of one of these, read the Studio too, and run its `check`
after a change to one of them. Its chat object is in `features/conversation/chat.ts`, on the
playground sessions, and `ConversationPage` owns a conversation there.

## Limits

Every shared package follows these:

- No app owns it, and it holds nothing only one app needs. What differs by app stays in the app,
  which passes it in (a base path, a session, a project path) or keeps it around the package
  (its texts, its placeholder, its mock mode).
- It shows no text to people, unless it has a catalog of its own (`src/locales/`, as `app-ui`
  and `chat` have). Each app's `lingui.config.ts` declares each catalog next to its own, so the
  app's `i18n:extract` writes them and its `i18n:check` checks them. Each app's `activateLocale`
  loads them from one list (`SHARED_CATALOGS`), and the app's own messages win for a message
  they hold too. A text that names an app stays in the app: it is a message of the app's own
  catalog, which the app gives the package (the `texts` of `createChat`). The generated shadcn
  components of `app-ui` hold a few texts of their own (`code-block.tsx`, `command.tsx`,
  `dialog.tsx`, `message-scroller.tsx`, `sheet.tsx` and `sidebar.tsx` in `src/components/`),
  which are in no catalog: the CLI writes them outside a Lingui macro.
- It follows the TypeScript options of the stack (`erasableSyntaxOnly`, `verbatimModuleSyntax`).
- knip runs on no shared package, so no tool reports an export nobody imports any more. The
  `index.ts` of `frontend-lib` and of `chat` exports by name what their users import (the apps,
  and `app-ui` for `frontend-lib`): a change that removes the last use of an export removes the
  export too.

Each package adds its own. A dependency or an import beyond its list, test tooling aside, needs a
human's go, as a new shared package does.

| Package | May depend on | Must not hold |
|---|---|---|
| `permissions` | Nothing | A dependency, an import, an enum, a text shown to people. Strings, string unions and pure functions only |
| `schema-route` | Zod | A route, a schema of an app, React, an import of another workspace package |
| `chat-contracts` | Zod, `schema-route` | A route or a schema only one app reads, React |
| `sign-in` | `oidc-client-ts`, Zod | React, a component, a style, a contract, an import of another workspace package |
| `api-client` | Zod, `schema-route`, `sign-in` | A route, React, the app's session (it takes it from the app) |
| `frontend-lib` | React and TanStack Query, as peers | A component, a style, a contract, the app's configuration, a route beyond the library file link `toResourceUrl` checks, a network call beyond `putFileToSignedUrl`, an import of another workspace package |
| `chat` | React, React DOM, TanStack Query and Lingui as peers, Zod, `app-ui`, `chat-contracts`, `frontend-lib`, `mcp-app-host`, `api-client` for its types, `cn`, and the libraries of its Markdown, its message box and its forms (Streamdown, shiki, Tiptap, React Hook Form with its resolvers, Sonner, lucide-react) | A route written by hand, a client of its own (it calls the API through the routes and the client the app gives), a text outside its catalog, a text that names an app, the app's configuration, what only one app shows (the Desk's memory, Evaluation's feedback panel) |
| `app-ui` | Base UI, `cva`, `cn`, lucide-react, sonner, `cmdk`, `@shadcn/react`, tw-animate-css, `frontend-lib`, React and React DOM as peers, Lingui (`@lingui/core`, `@lingui/react`) as peers; in `src/testing/` alone, Testing Library (`@testing-library/react`, `@testing-library/user-event`), a dev dependency of the package and of each app, for the specs and stories only | In `src/components/`, a component the shadcn CLI did not generate; in `src/compositions/`, a component that knows a feature or that one app alone uses; business logic; a text outside its catalog, shadcn's own in `code-block.tsx`, `command.tsx`, `dialog.tsx`, `message-scroller.tsx`, `sheet.tsx` and `sidebar.tsx` aside; an import of another workspace package beyond `frontend-lib` |
| `frontend-config` | Nothing | A rule for one app only, a dependency |
| `mcp-app-host` | `@modelcontextprotocol/ext-apps`, `@modelcontextprotocol/sdk` | React, a component, a style, a contract, an import of another workspace package |

## Build and checks

The apps read every shared package as source, with no build: its `exports` point at `src/`, and
each app's Vite plugins, the React Compiler included, compile it with the app's code.
`frontend-config` holds no code of an app: its files are read by path.

The API requires the CommonJS build (`dist`) of `permissions`, `schema-route` and
`chat-contracts`, through the contracts packages. The API image, the `contracts` service of a
worktree environment and its `init.sh` build them before the contracts. In a worktree
environment, run `bayes wt up` after a change to one of them.

| After a change to | Run |
|---|---|
| `permissions` | The repository's completion criteria, and the `check-permission-matrix` skill |
| `schema-route`, `chat-contracts` | Their `typecheck`, the `check` of the Desk and of Evaluation, and in the API `src/common/schema-route/schema-route.spec.ts`, `src/domains/desk/routes.spec.ts` and `src/domains/eval/routes.spec.ts` |
| `sign-in`, `api-client`, `frontend-lib` | The package's `test` (`npm run test -w @bayes-platform/frontend-lib`, say), then the `check` of the Desk and of Evaluation |
| `chat` | `npm run check -w @bayes-platform/chat` (typecheck, Biome, the component files check and the specs, which render every story), then the `check` and the `build` of the Desk and of Evaluation, and after a change to `DotGridLoader` the `typecheck`, `test` and `build` of `apps/agent-widget`. After a change to a text, `npm run i18n:extract` in an app. A new component, or a new option of one, gets its stories in `src/stories/` |
| `app-ui` | `npm run check -w @bayes-platform/app-ui` (the same four steps), then the `check` and the `build` of the Desk and of Evaluation. After a change to a text, `npm run i18n:extract` in an app |
| `frontend-config` | `npm run biome:check`, then the `check` of the Desk and of Evaluation |
| `mcp-app-host` | Its `test`, then the `check` of the Desk and of Evaluation, and the tests of `apps/web` and `apps/agent-widget` |

CI runs the specs of `sign-in`, `api-client`, `frontend-lib`, `chat` and `app-ui` in the Desk's
job, with the component files check of `chat` and `app-ui`, and the specs of `mcp-app-host` with
the web tests. The path filters of `.github/workflows/ci.yml` start the Desk's and Evaluation's jobs when a package they import
changes.

## Adding a shared package

Sharing code between apps is a decision: it needs a human's go and an amendment of ADR 0031
that says why a copy in each app is worse. Code moves to a shared package when it has
one right answer for every app, or when a drift between the copies is unsafe. Code that an app
may want its own way stays in the app.

Then, in one change:

1. The package: `package.json` (its `exports` point at `src/`), `tsconfig.json`, a `biome.json`
   that extends `packages/frontend-config/biome.app.json` when it holds React code, and a
   `vitest.config.ts` with a `test` script when it has specs.
2. `package-lock.json`: the package's two entries and the dependency of each user, written in
   place. Never `npm install`.
3. For a package that shows text: a `src/locales/` catalog per language, which the package loads
   with `import.meta.glob` (`loadMessages`, as `app-ui` does, so only a Vite app loads it); its
   catalog in each app's `lingui.config.ts`; the call of `loadMessages` in each app's
   `activateLocale`, with the app's messages last; and the two specs of each app's
   `src/app/i18n.spec.ts` (every language of the app is in the package's `LOCALES`, and a message
   that any two catalogs the app loads both hold has one translation, every pair compared). The
   order of the merge is fixed: the shared packages' catalogs first, in one order, then the app's,
   which wins. Each app keeps one list of the shared catalogs it loads (`SHARED_CATALOGS`, the
   languages and the loader of each), which `activateLocale` and the spec both read: the new
   package joins it. A short message that both the package and an app's code show stays in both
   catalogs. The package has a minimal `lingui.config.ts` (its languages only), which Lingui's
   macro reads when the package's specs compile: the package has no extract script, since the apps
   extract. A `po.d.ts` in `src/locales/` declares the `*.po` modules and references the types of
   Vite. The specs' `src/test/setup.ts` loads no catalog, so a spec reads the English source text. A spec
   never uses a Lingui macro for a text of the package: the extraction would put the message back
   in the app's catalog.
4. Its users. An app that imports it: its `package.json`, and the allowlist of its
   `.dependency-cruiser.cjs` with the comment above it. A package the contracts re-export: the
   `package.json` and the `src/index.ts` of each contracts package, and no entry in an app's
   allowlist. A shared package that depends on it: its `package.json`.
5. `apps/api/Dockerfile`: the `desk-build` and `eval-build` stages and their comments, with every
   workspace package the new one depends on; every stage of the API when the API requires the
   package's build; the `web-build` stage when `apps/web` imports it, the `agent-widget-build` stage when the
   widget does.
6. `.github/workflows/ci.yml`: the path filter of the Desk's and of Evaluation's job, with its
   comment and its skip message, for the package and every workspace package it depends on, and a
   step that runs the package's specs.
7. For a package the API requires: `"main": "./dist/index.js"`, a `require` entry in its
   `exports`, its `build` and `dev` scripts and its `tsconfig.build.json`, as
   `packages/schema-route` has them; then the module map of `apps/api/jest.config.js`,
   `infra/worktree/init.sh` and the `contracts` service of `infra/worktree/docker-compose.yaml`,
   the `API_PATHS` of the `Makefile`, and `dev:workers-main-windows` in `apps/api/package.json`.
8. The docs: a row in each table of this file and the package's name in the lists around them,
   its name in the line of the root `CLAUDE.md`, the amendment and the reasons in ADR 0031, and
   what is specific to an app in its `AGENTS.md`. `conventions.md` changes only when the apps
   import the package in a way of their own (through one file, or through their contracts).
