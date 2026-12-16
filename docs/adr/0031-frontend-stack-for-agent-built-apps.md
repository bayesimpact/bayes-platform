# ADR 0031: The frontend stack for agent-built apps, starting with the Desk

* **Status**: Proposed
* **Date**: 2026-10-20
* **Deciders**: Alexis
* **Amended**: 2026-11-16, by Didier: the sandbox of MCP Apps is one package every app imports
  (section 2.4, "The shared sandbox of MCP Apps")
* **Amended**: 2026-11-25, by Alexis: the permission catalog is a package of its own, which the
  contracts packages import instead of copying its strings (section 2.12)
* **Amended**: 2026-11-25, by Alexis: the sign-in module is a package every app of the stack
  imports, the question section 7 left for the second app (sections 2.4 and 2.9)
* **Amended**: 2026-11-25, by Alexis: the route helper and the error body are a package every
  contracts package and the API import, instead of a copy in each (sections 2.12 and 2.13)
* **Amended**: 2026-11-25, by Alexis: the API client is a package every app of the stack imports,
  instead of a copy in each (sections 1, 2.4, 2.7, 2.11, 4, 6 and 7)
* **Amended**: 2026-11-25, by Alexis: the Biome configuration, the GritQL plugins and the
  component files check are a package every app of the stack uses, instead of a copy in each
  (sections 2.3, 2.4, 2.11, 4 and 7)
* **Amended**: 2026-11-26, by Alexis: the hooks and helpers the apps of the stack held in the same
  copy are a package every app imports, instead of a copy in each (sections 2.4, 2.6, 2.8, 2.13,
  4, 6 and 7)
* **Amended**: 2026-11-26, by Alexis: the shadcn components, their stylesheet and the design
  tokens are a package the Desk and Evaluation share, instead of a copy in each (sections 2.2,
  2.4, 2.9, 4, 6 and 7)
* **Amended**: 2026-11-26, by Alexis: the chat's schemas and routes are a package the Desk and
  Evaluation contracts re-export, instead of a copy in each (sections 2.4, 2.12, 4 and 6)
* **Amended**: 2026-11-26, by Alexis: the chat's logic and hooks are a package the Desk and
  Evaluation import, instead of a copy in each (sections 2.3, 2.4, 2.11, 4 and 6)
* **Amended**: 2026-11-26, by Alexis: the shared packages have one list,
  `docs/frontend/shared-packages.md`, which the other documents point to instead of repeating it
  (sections 2.3, 2.4, 2.11, 4 and 6)
* **Amended**: 2026-11-26, by Alexis: the compositions that know no feature, and the texts they
  show, are part of `packages/app-ui`, which has a catalog of its own (section 2.4)
* **Amended**: 2026-11-27, by Alexis: the chat's calls to the API are part of `packages/chat`, which
  each app gives its routes and its client through a chat object (sections 2.4, "The shared chat
  logic", 2.6 and 2.7)
* **Amended**: 2026-11-27, by Alexis: the chat's components, its Markdown, its texts and its
  stylesheet are part of `packages/chat`, which has a catalog of its own, so the chat is shared
  whole and Evaluation's parity check is gone (sections 2.4 ("The shared chat logic") and 7)
* **Amended**: 2026-12-10, by Alexis: the hook that lets the hidden sidebar peek is part of
  `packages/frontend-lib`, instead of a copy in the Desk, Evaluation and the Playground (section
  2.4, "The shared hooks and helpers")
* **Amends**: [ADR 0010](0010-factory-per-model-and-story-per-route.md),
  [ADR 0011](0011-frontend-architecture.md) and [ADR 0012](0012-form-architecture.md), which keep
  governing `apps/web` until each of its apps is rebuilt on this stack, and
  [ADR 0025](0025-worktree-dev-environments.md) (a `desk` service in each environment)
* **Scope**: every frontend rebuilt from now on. First: `apps/desk` and `packages/desk-contracts`
  (new), `apps/api/src/domains/desk/` and `apps/api/src/common/schema-route/` (new), a context
  module in `apps/api/src/common/context/`, `docs/frontend/conventions.md` (new), the serving of web
  apps in `apps/api/src/common/web-app/`, `apps/api/Dockerfile` and the Helm chart (the Desk's
  theme mount), `apps/api/.dependency-cruiser.cjs`, the link of agent invitations
  (`apps/api/src/domains/invitations/` and Studio's copy button), `infra/worktree/`,
  `infra/oidc-picker/`, `infra/keycloak/`, `.github/workflows/ci.yml`, the `lib/auth/` of each
  app, the shared packages that `docs/frontend/shared-packages.md` lists, and
  `apps/web/src/desk/`
  (deleted at the cutover).

---

## 1. Context

Every frontend of the platform will be rebuilt on a new stack, one app at a time: the Desk first,
then Studio, evaluation, review campaigns and the conversation apps. Coding agents write most of
that code, so the stack and its rules are chosen for them first: an agent should be right the first
time, and know it at once when it is not.

The Desk is where project members use published agents: an agent grid, conversations with streamed
replies, memories, document and CSV extraction runs. Today it is the `desk` scope of `apps/web`.
`apps/web/src/desk` holds 11 files, but its routes import 249 modules at runtime, 62 of them from
Studio features, because Desk screens reuse Studio code. Counting type imports, through Redux store
types that aggregate every scope, they reach 466. It follows ADR 0011 (slices, thunks, listener
middleware, SPI services). Across its screens the Desk calls 45 distinct API endpoints, on routes
shaped for Studio, some of them reads sent as POST, and opening one conversation takes a waterfall
of about ten requests, some sent twice. Responses are typed at compile time only: `defineRoute`
carries phantom types, the DTO types are written by hand, and nothing parses a response at
runtime. Among the routes the Desk calls, Zod checks only two request bodies. Components show text
through i18next keys (`t("agentSession.delete.title")`), so neither a reader nor an agent sees the
words on screen in the code.

The new stack takes the stack and conventions of the `new-webapp` skill of the webapp kit (version
1.0.0), a starter that coding agents follow to build React apps. This ADR adopts its frontend
rules: TanStack Router and Query, React Hook Form with Zod, Tailwind and shadcn/ui, Vitest, MSW and
Playwright, boundaries checked by tools, and conventions that agents load from `AGENTS.md`. The
skill only starts empty folders, so it is not run here: this ADR carries its rules over by hand.
Three constraints frame the work:

* The Desk is an app of its own. It shares no code with `apps/web` or Studio: its code, its
  packages, its endpoints and its DTOs are its own. A few packages are the exception: the sandbox
  of MCP Apps (section 2.4), the permission catalog and the route helper, which it reads through
  its contracts (section 2.12), and the sign-in and the API client, which it shares with the other
  apps of the stack (section 2.4).
* The NestJS API and `packages/api-contracts` keep their conventions, routes and DTOs. The Desk's
  endpoints sit next to the existing ones and call the same domain services.
* Every Desk endpoint has a Zod schema for what it receives and for what it returns.

Part of what the kit assumes does not hold here: one Cloudflare Worker that serves a Hono API, a
client typed by Hono inference (`hc<AppType>`), Better Auth or Supabase for sign-in, pnpm,
TypeScript 7, RFC 9457 errors and cursor pagination. Its single origin for the app and the API does
hold (section 2.14). The kit also leaves out what this product needs: OpenID Connect sign-in,
organizations and projects with role-based permissions, streamed LLM replies and long extraction
runs, French and English, one build configured at runtime for every install, and a monorepo.
Section 2 keeps the kit's frontend rules, replaces those parts and says where it departs from the
kit.

## 2. Decision

**Every frontend is rebuilt, one app at a time, as an app of its own, on the stack and the rules
below, chosen for coding agents. The Desk comes first: it becomes `apps/desk`, a Vite SPA served by
the API at `/app`, which shares no code with `apps/web` but the sandbox of MCP Apps (section
2.4) and the permission catalog its contracts re-export (section 2.12). Its contracts live in
`packages/desk-contracts`, and it calls only Desk endpoints. Each endpoint has Zod schemas for its
params, query, body, response and stream events, and both the API and the Desk enforce them at
runtime.**

### 2.1 Built for coding agents

* **An app is a closed world.** An agent working on the Desk reads the Desk, its contracts package
  and the endpoints behind it, and nothing else. No component, helper or rule of another app applies
  to it, and a change in another app cannot break it.
* **A tool checks every rule it can.** TypeScript in strict mode, Biome, dependency-cruiser, knip,
  the Zod schemas, the translation checks and the tests turn a broken rule into an error message.
  Prose rules are kept for what no tool sees. One command, `check`, gives the verdict and stays fast
  enough to run after every change.
* **The code says what it does where it does it.** English text sits in the components, a route's
  file path is its URL, a feature lives in one folder, types come from the schemas, and no
  injection layer stands between a component and the API. Named exports and one component per file
  named like it make every symbol and every string on screen greppable.
* **One way to do each thing.** Every app on the stack follows the same conventions, written once,
  and two recipes cover most changes.
* **An agent can see its work.** Storybook renders every screen without the API, a worktree
  environment runs the real stack, and Playwright drives both.
* **Well-known libraries, read before use.** The stack sticks to libraries with large and current
  documentation, and an agent reads that documentation before it uses an API.

### 2.2 Stack

| Layer | Choice |
|---|---|
| App | React 19 with the React Compiler, Vite, TypeScript in strict mode |
| Routing | TanStack Router, file-based through its Vite plugin, base path `/app` |
| Server state | TanStack Query |
| API client | One `fetch` wrapper driven by the route objects and their schemas |
| Validation | Zod 4, schemas shared with the API through `@bayes-platform/desk-contracts` |
| Forms | React Hook Form, `zodResolver`, shadcn `Field` components |
| Tables | TanStack Table v8 (section 2.3), rendered with the shadcn `Table` |
| Text | Lingui: English in the components, French in a PO catalog (section 2.10) |
| UI | Tailwind CSS v4 and shadcn/ui components on Base UI, generated into `packages/app-ui`, which the apps share (section 2.4), `cva`, `cn()`, lucide-react, sonner |
| Sign-in | `oidc-client-ts`, in `@bayes-platform/sign-in`, which every app of the stack imports (sections 2.4 and 2.9) |
| Tests | Vitest with Testing Library and happy-dom, MSW 2, Storybook 10 (section 2.11), Playwright |
| Quality | Biome, dependency-cruiser, knip |

No Redux, react-router, axios, i18next or Radix. Zustand is the only client store
allowed, for real global client state and with a human's go.

### 2.3 Versions and monorepo tooling

The kit installs the latest versions with pnpm and TypeScript 7. The Desk joins the npm workspaces
instead, as `@bayes-platform/desk` (private, 0.0.0). The shared lockfile and the root tooling
(Biome, turbo, CI) are the only ties it keeps with the other workspaces:

* npm is the only package manager, and the root `package-lock.json` the only lockfile. Commands are
  npm ones (`npm run <script> -w @bayes-platform/desk`, `npx`). No git hook: CI is the gate, as for
  the rest of the repo.
* Runtime libraries keep one copy in the lockfile. The Desk's ranges admit the versions the
  monorepo resolves (React `^19.2.0`, Tailwind, React Hook Form and its resolvers, Vite, Vitest,
  TypeScript, Biome), so the browser bundle holds a single React and a single Zod, with no
  `resolve.dedupe`. A shared library moves for every workspace at once, in the
  [monthly dependency check](../monthly-dependency-check.md).
* A library new to the monorepo enters at its latest stable version: TanStack Router and Query,
  Lingui, Base UI, Testing Library's React package, happy-dom, Playwright, knip. Three choices
  follow from the lockfile. TanStack Table uses the v8 of `apps/web`, one copy for both: v8
  changes its table in place, which the React Compiler cannot memoize, so the components that call
  `useReactTable` opt out of it with `"use no memo"`, until a move to v9, the first version
  compatible with the compiler. Storybook uses the 10 of `apps/web` too. MSW stays on 2, which
  the monorepo's Vitest 4 expects, and moves to 3 with Vitest 5. Component tests use happy-dom,
  since jsdom 30 nests under `apps/desk` and moves the `undici` the API runs on.
* The Desk and its contracts use the Zod 4 the monorepo resolves (4.4 today). Any Desk PR whose
  lockfile moves a version the API loads runs the API suite.
* The Desk's dependencies arrive in one deliberate update of the existing `package-lock.json`,
  with npm 11 as in the images. Regenerating the lockfile over a filled `node_modules` drops Linux
  binaries, and `--legacy-peer-deps` prunes peers the API needs, so neither is used. The diff also
  carries about a hundred lines of flag churn. `@hookform/resolvers` stays on 5, since 6.0.0 fails
  to install on a peer conflict.
* The Desk type-checks with the monorepo's TypeScript 7 (`tsc`, the root `@typescript/native`
  alias), while the tools that need a compiler API (dependency-cruiser, Storybook) get TypeScript
  6 through the root `typescript` alias, as the root `CLAUDE.md` describes.
* The Desk's tsconfig is already written for 7: `moduleResolution: "bundler"`, no `baseUrl`,
  relative `paths` (`@/*` to `./src/*`), `strict`, `noUncheckedIndexedAccess`,
  `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`,
  `erasableSyntaxOnly`, `noUnusedLocals` and `noUnusedParameters`, and never `ignoreDeprecations`.
  App code compiles with the DOM lib and without Node types, and config files have a tsconfig of
  their own. `erasableSyntaxOnly` holds because neither the Desk nor its contracts declare an enum
  or import `packages/api-contracts`, whose shared files still declare some.
* `vite.config.ts` declares the same `@/*` alias and lists `tanstackRouter()`, then `react()` with
  Lingui's macro plugin before the React Compiler in its Babel plugins, then `lingui()` and
  `tailwindcss()`. The contracts resolve through the `exports` of `packages/desk-contracts`, with no
  alias.
* The root Biome configuration stays. `apps/desk/biome.json` extends it, adds the kit's stricter
  rules for Desk code (no enum, no non-null assertion, no default export outside config files, no
  `console.log`) and ignores the generated `routeTree.gen.ts`, as knip does. `routeTree.gen.ts` is
  committed, so CI can typecheck without running Vite. Since 2026-11-25 those rules and the GritQL
  plugins are in `packages/frontend-config/biome.app.json`, which every app of the stack shares,
  and an app's `biome.json` extends the root configuration and that file, by path
  (`"root": false`,
  `"extends": ["../../biome.json", "../../packages/frontend-config/biome.app.json"]`).
  The shared packages that hold React code extend them the same way
  (`docs/frontend/shared-packages.md`).
  Biome 2.3 accepts `"//"` only alone, and does not follow an `extends` inside an extended file.
  The shared file is not named `biome.json`, so its folder keeps the root configuration.

### 2.4 Folders and boundaries

```text
apps/desk/
  AGENTS.md, CLAUDE.md      what is specific to the Desk; CLAUDE.md imports the shared rules too
  public/theme/             default theme files, replaced by each install's own
  src/
    app/                    config (Zod-validated), query client, router, providers, i18n
    routes/                 thin file-based routes; routeTree.gen.ts is generated
    features/<feature>/
      api/                  keys.ts, queries.ts, mutations.ts
      components/           components of the feature, skeletons included
      hooks/                hooks that do not touch the network
      schemas.ts            schemas of the app only: a form with no endpoint, a .refine
      index.ts              what the rest of the app may import, and nothing more
      load-*.ts             the loaders of the feature's routes
    components/shared/      DataTable and other compositions
    hooks/                  hooks shared by features, such as useReloadWhenSafe
    lib/                    api-client.ts, auth/, not-found.ts and other code shared by
                            features
    locales/                en.po (source), fr.po
    stories/                stories of the whole Desk, one per state of its mocked world
    styles/                 global.css (Tailwind, the shared stylesheet, the chat's, the app's own
                            rules)
    test/                   setup, MSW handlers, fixture factories, render helpers
  .storybook/               Storybook on the MSW handlers
packages/desk-contracts/    the Desk's routes and Zod schemas
packages/<shared>/          the packages no app owns (docs/frontend/shared-packages.md)
```

dependency-cruiser enforces the direction of imports between the folders of `src/`:

* `routes/` imports feature `index.ts` files, `components/`, `lib/` and `app/`.
* A feature imports another feature through its `index.ts` only, and preferably not at all: shared
  code moves to `lib/` or `components/shared/`.
* `components/`, `hooks/` and `lib/` import neither `features/` nor `routes/`.
* The Desk imports nothing from another app or from a package another app owns: `apps/web`,
  `apps/api`, `packages/ui` and `packages/api-contracts` are out of bounds. Its workspace
  dependencies are `@bayes-platform/desk-contracts` and the shared packages an app imports,
  which no app owns (see below, and `docs/frontend/shared-packages.md`). It reaches the
  permission catalog, the route helper and the chat's contracts through its contracts only.
  Only `lib/auth/` imports `@bayes-platform/sign-in`, no code of the app imports
  `oidc-client-ts`, and only `lib/api-client.ts` imports `@bayes-platform/api-client`.
* No cycles.

knip reports unused files, exports and dependencies. Both tools run in the Desk's
`check:boundaries` script, which CI already runs through turbo. They only see imports, so these
boundaries can still be bypassed (section 6).

Apart from the packages below, and the packages its contracts re-export (section 2.12),
the Desk shares no code with the other apps: what it needs lives in it, even where `apps/web` has
its own version. Whether the apps of the new stack share code with each other was left for the
second one (section 7). Evaluation answered it on 2026-11-25 for the sign-in ("The shared
sign-in" below), the route helper of the contracts (section 2.12) and the API client ("The shared
API client" below), and on 2026-11-26 for the hooks and helpers held in the same copy ("The shared
hooks and helpers" below) and for the shadcn components with their tokens ("The shared shadcn
components" below), and on 2026-11-27 for the chat's components and texts ("The shared chat
logic" below). Each app keeps its other code.

`docs/frontend/shared-packages.md` is the one list of the shared packages: what each one holds,
who imports it, what it may depend on and what it must not hold today, with the steps that add
one. The other documents point to it for what a package holds and for its limits. The paragraphs
below list the packages shared up to the shadcn components; the list holds every one shared
since. They, and those of
section 2.12, keep the reasons each package was shared, with its limits as of that day: where
one differs from the list, the list wins.

**The shared sandbox of MCP Apps.** `packages/mcp-app-host` (`@bayes-platform/mcp-app-host`) runs an MCP
App in its sandbox: the page of the outer frame, the transport between the frames, the handshake,
the Content Security Policy built from the domains an app declares, and the checks on the links
and messages an app asks for. `apps/web`, `apps/agent-widget` and the
Desk all import it. It is the security boundary between an MCP server's HTML and the person's
session, so it has one implementation: its three copies had already drifted (one checked
the messages it received, two did not), and a fix made in one copy left the two others
exposed. The package stays within these limits, which keep the Desk a closed world for everything
else:

* No app owns it, and it holds nothing of an app: no React, no component, no style, no
  translation, no contract. Each app keeps its own hook or component around it, its placeholder,
  its texts and the way it finds an app's HTML.
* It depends on `@modelcontextprotocol/ext-apps` and `@modelcontextprotocol/sdk` alone, and
  imports no other workspace package, `packages/api-contracts` included. What an app passes it is
  typed by the package itself.
* It follows the TypeScript options of the new stack (`erasableSyntaxOnly`,
  `verbatimModuleSyntax`), resolves through its `exports` with no build, and has its own specs.

**The sandbox origin.** An install may serve the outer frame from an origin of its own, on a domain
apart from the platform's: `https://{label}.<environment>.bayes-usercontent.org` on the hosted
platform. The host and the sandbox then name each other's origin in every message, where a frame
written through `srcdoc` has an opaque origin that only a random id can stand for.

* The label is the start of the SHA-256 of the app's MCP server id, 32 hexadecimal characters: the
  apps of one server share an origin, which no other server has. The package computes it, so the
  three apps cannot disagree.
* Each app reads the origin's template in its own configuration (`mcpAppSandboxOrigin` for
  `apps/web` and the Desk, `VITE_MCP_APP_SANDBOX_ORIGIN` for `apps/agent-widget`) and passes it to
  the package. The build of `apps/web` publishes the page of the outer frame at
  `/mcp-app-sandbox.html`, from the package's `sandbox-page` export, and the install lets the
  sandbox origin reach that one path.
* The frame that runs the app keeps its opaque origin, and its policy. The sandbox origin holds no
  cookie and no storage an app could read, so any page may frame it: it only gets a frame that
  runs the HTML it sends itself. Giving an app the sandbox origin (storage, a stable origin for
  CORS) needs its own decision, and a list of the hosts the page answers to.
* The page is served with no Content Security Policy: a `srcdoc` frame inherits its parent's.
* Without a template, or for an app whose server is unknown, the host writes the page itself, as
  before. Local development, the tests and Storybook run that way.

**The shared sign-in.** `packages/sign-in` (`@bayes-platform/sign-in`) is the sign-in of the apps
of the stack: the OIDC client on `oidc-client-ts` (section 2.9), the guards that keep an app from
sending the person to the provider in a loop, the reading of the provider's refusals and of the
API's (`SIGN_IN_REFUSALS`, a copy of `SIGN_IN_ERRORS` in `api-contracts`, which it cannot import),
and the `login_hint` of an invitation's link. The Desk held it in `lib/auth/`, and Evaluation
started from a copy of it, so the two copies had the same ten files, about 650 lines with their
specs, and differed only in names. Three reasons make it one package:

* The apps share one session on the origin. Their copies must agree on the key of the stored user,
  the name of the refresh lock and the reading of another app's sign-out. A copy that drifts on
  one of them breaks the session of every app, with no error in the one that changed.
* It is security code: PKCE, the check of the path a sign-in returns to, the refresh under a lock,
  the end of a session the provider refuses to renew. A fix made in one copy left the other
  exposed, as the three copies of the MCP App host had shown.
* Every app rebuilt on the stack after Evaluation (Studio, the review campaigns, the conversation
  apps) would copy it once more.

It stays within the limits of the MCP App host, which keep each app a closed world:

* No app owns it, and it holds nothing of an app: no React, no component, no style, no text a
  screen shows, no contract. Each app keeps its own `lib/auth/session.ts` around it, with its mock
  mode, the callback route, the pages that explain a sign-in problem and their texts.
* An app makes its client with `createOidcClient` and its guards with `createSignInGuards`, and
  passes what is its own: its base path (`/app/`), its storage namespace (`desk`, which keeps its
  sign-in states under `desk.oidc.`), and its configuration, read when the session is first used.
  The Desk adds the move of the session it kept on its own before every app shared one
  (`adoptDeskSession`), which only it needs.
* It depends on `oidc-client-ts` and Zod alone, and imports no other workspace package.
* It follows the TypeScript options of the new stack, resolves through its `exports` with no build,
  and has its own specs, among them the two apps that refresh one session at once. CI runs them in
  the Desk's job.

**The shared API client.** `packages/api-client` (`@bayes-platform/api-client`) is the client of
the apps' endpoints (section 2.7): `createApiClient`, which builds a request from the route's
schemas, parses the response, refreshes the token once after a 401 and then starts a new sign-in,
the reading of a server-sent event stream (`readServerSentEvents`), and the rule of the queries
that retry (`shouldRetryQuery`). The Desk held it in `lib/api-client.ts`, `lib/stream.ts` and
`app/query-client.ts`, and Evaluation started from a copy of it: about 360 lines and 380 of specs
that differed only in names. It is one package for the reasons of the sign-in: it holds the steps
that end a session and start a new sign-in, which must not drift between two apps on one session,
and every app rebuilt after Evaluation would copy it once more. It keeps the same limits:

* No app owns it, and it holds nothing of an app: no React, no component, no text a screen shows,
  no route. Each app creates its client once, in its `lib/api-client.ts`, with the functions of its
  own `lib/auth/session.ts`, so the app's mock mode and sign-in guards stay the app's. The rest of
  the app imports that file, never the package, and `app/query-client.ts` keeps the app's
  `QueryClient` and its options.
* It depends on Zod, `@bayes-platform/schema-route` and `@bayes-platform/sign-in` alone: the
  types of a route, the error body, and the sign-in errors it throws and the API's refusals it
  reads.
* It follows the TypeScript options of the new stack, resolves through its `exports` with no build,
  and has its own specs, which CI runs in the Desk's job.

**The shared hooks and helpers.** `packages/frontend-lib` (`@bayes-platform/frontend-lib`) holds
the hooks and helpers that the Desk and Evaluation each held in `hooks/` and `lib/`, the same file
in both apps: the loaders' `loaderStaleTime` and `startQuery`, `pollWhile`, `hasOwnKey`, the dates
and durations of `Intl` (`relativeTimeOf`, `fullDateTimeOf`, `shortDateTimeOf`, `durationOf`), the
size of a file, the URLs a reply may open and the tab a signed URL opens in, the upload to a
signed URL, the tasks of a Markdown text, the highlights of quoted passages, `isApplePlatform`,
`useNow`, `useMediaQuery`, `useCopyText`, `useInertPageBehind`, `useResizableWidth` and
`useSpeechRecognition`, with the browser types of the speech recognition. Evaluation started from
copies of them, so the two apps held about 700 lines twice, and the first changes had already
landed in one copy only (`startQuery` in the Desk; `shortDateTimeOf` and the `onResize` of
`useResizableWidth` in Evaluation): the package keeps them all. Among them is code a drift
makes unsafe: the check that a reply's link is https or a library file of the API, before a tab
opens it. `useSidebarPeek`, which lets the hidden sidebar peek over the page, joined them later.
The Desk, Evaluation and the Playground held a copy each, and its behavior has one right answer in
every app, yet the Desk's copy had already drifted: it peeked from the sidebar's button alone,
until it took the copy of the other two. Its limits:

* No app owns it, and it holds nothing of an app: no component, no style, no text a screen shows,
  no contract and no configuration, and no route but the library file link `toResourceUrl` lets
  a reply open, which both apps hold until a route of their own serves it. Its one network call
  is the PUT of an upload's bytes to a signed URL (`putFileToSignedUrl`). A helper that reads the
  app's configuration (`app-update.ts`) or follows the app's own pages stays in the app, and
  one that shows a text goes with a package that has a catalog (the chat's `field-text.ts`); the
  hook shadcn's CLI writes (`use-mobile.ts`) lives in `packages/app-ui`, with the components. The
  highlights of quoted passages take names no app owns (`bayes-platform-quote`, `bayes-platform-cited`,
  `bayes-platform-cited-jump`), which the chat's stylesheet styles: the prefix keeps them apart from any
  library's highlights in the page's one registry.
* It depends on React and TanStack Query alone, as peers, so the app keeps one copy of each, and
  imports no other workspace package.
* The apps import it directly: a file of `hooks/` or `lib/` that only re-exported it would be a
  copy with a name.
* It follows the TypeScript options of the new stack, resolves through its `exports` with no build,
  and has its own specs, which CI runs in the Desk's job. Its hooks go through the React Compiler
  of each app, whose Vite plugin compiles the package's source with the app's. Its `biome.json`
  extends the apps' rules and GritQL plugins (`biome.app.json`, section 2.3), so a hook here meets
  the checks it would meet in an app. knip does not run on it.

**The shared chat logic.** `packages/chat` (`@bayes-platform/chat`) holds the logic and the
hooks of the chat that the Desk and Evaluation each held in `features/conversation`: the
messages of a conversation and the stream of a reply (`toChatMessages`, `startTurn`,
`applyReplyEvent`), the annotations and quoted passages of a reply and the hooks that follow the
person's selection, the task checks, the MCP Apps a reply shows, the media of its resources, the
document of the message box, and the form that reports a problem with a reply. Since 2026-11-27 it
also makes the chat's calls to the API: the queries of a conversation's messages, of its MCP Apps
and of a document's public state, the hooks that send a message or a feedback and open a document
or an attachment, the stream of a reply and the upload of an attachment. Each app creates one
chat object in `features/conversation/chat.ts` with `createChat`, and gives it what it alone
knows: its routes and the functions of its API client, its settings, the texts that name the app
(messages of the app's own catalog) and two callbacks, for what the app refreshes when a tool runs
and when a reply ends. The layout route of the signed-in pages gives the object to
`<ChatProvider>`, and a hook of the package throws outside a provider.

The same day the chat's components moved too: the view of a conversation (`ConversationView`),
the message box, the view of a reply with its sources, resources, MCP App cards and feedback, the
forms and resource panels, the Markdown and its highlighter, and the stylesheet of the chat. They
had been the same in both apps but for their imports and comments, and the memory, which only the
Desk has, and a parity check in Evaluation compared them file by file. That check, its baseline
and its snapshot specs are deleted: a file that exists once cannot drift. The chat is shared
whole. Each app writes the component that owns a conversation (`ConversationPage` in the Desk,
`TesterSessionPage` in Evaluation), which gives `ConversationView` slots for what only that app
shows: the forms, the ends of the header, a side panel and the extras of a reply. One panel shows
beside a conversation at a time in both apps, which changed Evaluation: closing the feedback panel
no longer brings the forms back. The package has a catalog of translations of its own, as
`packages/app-ui` has, which each app declares in its `lingui.config.ts` and loads next to its
own, and the chat's stylesheet (`@bayes-platform/chat/chat.css`) holds its tokens, its highlights
and the Tailwind sources of its folder and of Streamdown. Its limits:

* No app owns it, and it holds nothing only one app shows: a message keeps the results of its
  tool calls, without their arguments, in which the Desk reads the facts its memory saved, so the
  package knows no memory. It writes no route by hand, has no client of its own (it calls the API
  through the routes and the client the app gives) and shows no text outside its catalog. A text
  that names an app is a message of the app's own catalog, which the app gives the chat object.
* It depends on React and TanStack Query as peers, on Zod, on `@bayes-platform/app-ui`, which it
  shares its look with, and on `@bayes-platform/chat-contracts`, `@bayes-platform/frontend-lib`
  and `@bayes-platform/mcp-app-host`, which no app owns either, and on the libraries of its
  Markdown, its message box and its forms. It imports the types of `@bayes-platform/api-client`,
  and nothing else of it.
* The apps import it directly: the index, `./locales` and `./chat.css`. It follows the
  TypeScript options of the new stack, resolves through its `exports` with no build, and has its
  own specs, which render with a test kit of its own and which CI runs in the Desk's job, with its
  component files check (`check:components`); the typecheck and Biome run for the whole
  repository. Its Vitest runs the React Compiler, as the apps do, and its `biome.json` extends the apps' rules, as
  `packages/frontend-lib` does. knip does not run on it, so its `index.ts` exports by
  name only what the apps import: an export they stop using then shows as unused in the package.

**The shared shadcn components.** `packages/app-ui` (`@bayes-platform/app-ui`) holds the shadcn
components on Base UI, the `use-mobile` hook shadcn's sidebar reads, `shadcn.css` and the
stylesheet of the design tokens (`globals.css`). The Desk and Evaluation each held them in
`src/components/ui/`, `src/hooks/` and `src/styles/`: 33 components in both, 30 of them the same
byte for byte and 3 apart in a comment only, and the same tokens. Each app's copy came from the
same CLI, on the same `components.json`, so a second copy only waited to drift. The package is
not `packages/ui`, the component library of `apps/web` on Radix, which stays out of bounds.
The compositions that moved in later (`SidePanel`, `HeaderActions`, `CopyButton`,
`RelativeTime`, `ExternalLink`) each existed in a copy in the Desk and a copy in Evaluation. A
text the chat and other screens show must be translated once, so the package has a catalog of its
own, which each app extracts and loads next to its own.

* The CLI still generates the components, as section 2.9 says. Each app's `components.json`
  points its `ui` alias at `@bayes-platform/app-ui/components` and its stylesheet at the
  package's `globals.css`, and its `hooks` and `lib` aliases at the package too, so
  `npx shadcn@latest add <name>`, run in an app, writes the component, its hooks and its
  helpers into the package, and the variables it needs into that stylesheet. The package has
  its own `components.json`, with the same style, base color and icon library, and its
  components import each other by the package's name, as the CLI writes them.
* An app imports a component by its path (`@bayes-platform/app-ui/components/button`), and
  its `global.css` imports Tailwind, then the package's stylesheet
  (`@bayes-platform/app-ui/globals.css`), then the chat's (`@bayes-platform/chat/chat.css`: its
  tokens, the sizes of its text and the yellow of its annotations and quotes, and its highlights,
  which no component of `app-ui` reads), then styles its own code. The package's stylesheet adds
  its folders to Tailwind's sources (`@source`), which an app's own sources do not reach.
* It holds shadcn's components, and the compositions that know no feature (`src/compositions/`,
  written by hand, apart from `src/components/`, which the CLI writes). The other compositions
  an app builds on them stay in its `components/shared/`, and a generated component changes only
  as section 2.9 allows. It depends on Base UI, `cva`, `cn`, lucide-react, sonner, `cmdk`,
  `@shadcn/react` and tw-animate-css, with React and Lingui as peers, and imports no other
  workspace package but `frontend-lib`.
* Its source goes through each app's Vite plugins, the React Compiler included. Its
  `biome.json` extends the apps' rules, and its `check` script runs its typecheck, Biome and its specs.
  knip does not run on it: its components export every part, used or not, as the CLI writes them.

No other package is shared on these grounds. Another one needs its own decision: an amendment
of this ADR that gives its reasons, and a row in the list.

### 2.5 Code conventions

* **TypeScript.** No `any`, `@ts-ignore` or `!` assertion. An `as` carries a comment that proves it
  safe, and a `@ts-expect-error` a comment that explains it. Types are derived (`z.input`,
  `z.output`, router inference) and never redeclared. `type` by default, `interface` only to extend
  another interface, `import type` for types, and string unions or `as const` objects instead of
  enums.
* **Components.** One exported component per file, named like the file (`AgentCard.tsx` exports
  `AgentCard`), with named exports only. A component stays under about 200 lines; beyond that, it
  splits into sub-components or hooks. Presentational components take props and return JSX, and
  their logic lives in hooks. Props are typed by an `AgentCardProps` type declared just above the
  component. No `useEffect` to derive state or to sync server data: compute it, or let TanStack
  Query hold it.
* **Naming.** Component files in `PascalCase.tsx`, other files in `kebab-case.ts(x)`. Hooks are
  `useXxx`, internal handlers `handleXxx`, handler props `onXxx`, booleans `isXxx`, `hasXxx` or
  `canXxx`. Loop variables get descriptive names, as the root `CLAUDE.md` requires.
* **Logs.** No `console.log`; `console.error` only for real errors.
* **Dependencies.** No library outside the stack of section 2.2 without saying why the existing
  ones fall short, and none that competes with it (a second UI kit, grid, store, styling system or
  translation library).

### 2.6 Routing and data loading

* The Desk keeps today's URLs, so bookmarks and links from Studio keep working:
  `/app/o/$organizationId/p/$projectId`, and under it `/a/$agentId`,
  `/a/$agentId/as/$agentSessionId`, `/a/$agentId/extraction`,
  `/a/$agentId/extraction/csv/$documentId` (the setup of a CSV file's run, new),
  `/a/$agentId/extraction/csv-runs/$csvRunId` and `/a/$agentId/extraction/runs/$extractionRunId`.
  `/app` becomes the Desk's home (section 2.9), and `/app/o/$organizationId` redirects to it; today
  the first shows an endless loader and the second the not-found page.
* Route files compose features and hold no business logic. Search params are validated by Zod 4
  schemas given directly to `validateSearch`, with no adapter, and path params through
  `params.parse`: an id that is not a UUID makes the page not found before any request (`uuidParams`
  in `lib/not-found.ts`). The URL holds filters, pagination, sorting and tabs, and a loader that
  reads search params declares them in `loaderDeps`.
* A loader starts every query its screen needs, in parallel, through the QueryClient of the router
  context: `context.queryClient.query({ ...xxxQueryOptions(...), staleTime: loaderStaleTime })`,
  the form TanStack Query 5.102 gives for the deprecated `ensureQueryData`. The loader returns
  cached data at once, and the component's `useSuspenseQuery` refreshes it in the background when
  it is stale. `loaderStaleTime` is `"static"` unless the query was invalidated: a plain
  `"static"` returns even an invalidated query's data, so a mutation's invalidation of a query no
  component observes would never reach the next loader.
  A query a loader does not wait for starts the same way, its error swallowed for the section that
  reads it (`startQuery` of `@bayes-platform/frontend-lib`), since `prefetchQuery` is deprecated
  too. Each feature's loaders sit in its `load-*.ts`, as `loadX(queryClient, params, deps?)`, and
  turn the API's 403, 404 and 422 into the not-found page (`orNotFound`).
* Components read with `useSuspenseQuery` or `useSuspenseQueries`, so data is always defined: no
  `isLoading`, no `data?.`, no `if (!data)`. A component never chains `useSuspenseQuery` calls on
  queries its loader did not start, since each would wait for the one before.
* Each route that loads data has a `pendingComponent` shaped like the page (skeletons, never a
  full-page spinner) and an `errorComponent` whose retry resets the query. A section that must not
  block its page gets a local `Suspense` with its own skeleton. `__root.tsx` holds a global error
  boundary.
* `useQuery` is an exception, justified in a one-line comment: a conditional query, optional data
  such as a badge, or live search with `placeholderData: keepPreviousData`.
* Each feature has a query key factory (`accountKeys.me()`), and each query is a
  `queryOptions` factory in `features/<feature>/api/queries.ts`, shared by loaders and components.
  The cache is read and written through `xxxQueryOptions(...).queryKey`, which carries the data's
  type, never through a bare key and a type argument.
  The router's `defaultPreloadStaleTime` is 0, so TanStack Query alone decides freshness. Queries
  never retry a 4xx, and mutations never retry.

### 2.7 Network code, mutations, forms and tables

* The chat's calls live in `packages/chat`, on the routes and the client the app gives it (section
  2.4). Every other network call, streams and signed-URL uploads included, lives in
  `features/<feature>/api` on top of `lib/api-client.ts`, which wraps
  `@bayes-platform/api-client` (section 2.4), and takes
  its types from the route's schemas. The one call outside the API client is the PUT of an
  upload's bytes to its signed URL (`putFileToSignedUrl` of `@bayes-platform/frontend-lib`),
  which a feature's mutation calls.
  No component calls `fetch`. An upload is one mutation that presigns, sends the bytes and confirms.
* Mutation hooks call the client and invalidate the affected keys on success, and on a 500 too,
  since a write may have committed before its response failed its schema. They never suspend: the
  UI reads `isPending`. Optimistic updates are reserved for the places whose UX needs them,
  starting with the chat.
* Forms use React Hook Form with `zodResolver(schema)`. The schema is the Desk request schema the
  API applies, and a rule about the data itself belongs there. Unlike the kit, whose forms validate
  exactly what the API validates, a form may add a `.refine` for a UX rule the server does not need.
  Fields are `Field`, `FieldLabel` and `FieldError` bound through `Controller`, with no `Form`
  wrapper, as the kit prescribes. `useWatch` replaces `watch()`, which the React Compiler cannot
  memoize.
* A 400 from a Desk endpoint carries the Zod issues (section 2.13), and the mutation maps them onto
  the fields with `setError`. Other failures become a toast. In phase 1, the existing endpoints
  answered a 400 with one message string, and every API failure became a toast. Since 2026-11-23
  the Desk endpoints answer a 400 with the issues, and the Desk still turns every API failure into a
  toast. The submit button is disabled while the form submits, and a submitted form confirms its
  outcome with a toast.
* Every data table goes through one `DataTable` in `components/shared/`. Column definitions sit in
  `features/<feature>/components/<entity>-columns.tsx`, typed on the row type. A server-paginated
  table uses TanStack Table's manual pagination, sorting and filtering. Its state lives in
  validated search params, the loader prefetches the page they describe, and the router transition
  keeps the previous page on screen while the next one loads. A small list loaded whole sorts,
  filters and paginates on the client with TanStack Table's row models. Every table has an empty
  state and a skeleton.
* State, in order of preference: a derived value, `useState`, the URL, TanStack Query. Server data
  is never copied into a client store; seeding a form from a query is fine.
* Loading errors reach the route's `errorComponent` or a local boundary paired with
  `QueryErrorResetBoundary`. Mutation errors are handled in the mutation and never reach an error
  boundary. No empty `catch`.

### 2.8 Streams

The kit uses realtime events only to invalidate queries. The Desk reads the reply stream and the run
status stream with `fetch` and a reader that also accepts the `id:` lines Nest writes, since
`EventSource` cannot send the bearer token.

* **Chat replies.** Sending a message is a mutation. It opens the reply stream (section 2.13),
  parses every event with the route's event schema and writes into the conversation's query cache
  with `setQueryData`: an optimistic user message and an assistant placeholder first, then text
  chunks and tool steps. Each agent that speaks gets a `start` and an `end` event, so a sub-agent
  that takes over adds a pair. A stream that closes with no `end` or `error` event fails the reply.
  Leaving the conversation aborts the stream. After the last `end`, the mutation invalidates the
  queries of the message and the conversation.
* **A reload during a reply.** The server keeps generating after a disconnect. While a message is
  `streaming`, its query refetches every 2 s (`refetchInterval`), with a pause while the tab is
  hidden, until the status settles. After 3 failures in a row or 30 minutes, the reply shows as
  interrupted.
* **Document and CSV run status, phase 1.** Until the Desk's status stream exists, the queries of
  a run and of the history poll while a run goes on (`pollWhile` of
  `@bayes-platform/frontend-lib`): every 2 s on a run's page, every 5 s in the history, while the tab is visible, and no more after 3 failures
  in a row. A CSV run keeps polling for a minute after it ends, while its results file arrives.
* **Document and CSV run status.** One status stream per agent stays open while runs are in
  progress and a mounted screen reads it, and reconnects with an exponential backoff from 1 s to
  15 s. Its events patch a run's status in the cache, and a final status invalidates the affected
  queries. The kit's realtime rule only invalidates; patching the status keeps a busy CSV run from
  refetching on every record, and the events come from a Desk endpoint that filters them by owner
  and checks them against the route's event schema.

`experimental_streamedQuery` is not used: it models a query, and a chat reply is a mutation that
edits the conversation's query.

### 2.9 Sign-in, home, runtime configuration and UI

* **Sign-in.** The Desk signs in with OpenID Connect (authorization code with PKCE) through
  `oidc-client-ts`. Its sign-in module started as a copy of the one in `apps/web`
  (`src/external/oidcClient.ts`, `src/config/oidc.config.ts`, the `login_hint` and return-path
  helpers, and their specs), wired to the Desk's configuration, and never changes in step with
  `apps/web`. Since 2026-11-25 it is `@bayes-platform/sign-in`, which every app of the stack
  imports (section 2.4), and the Desk's `lib/auth/session.ts` wraps it. It uses the identity provider and client
  of the install with redirect URIs of its own (`<origin>/app/auth/callback` after sign-in,
  `<origin>/app/` after sign-out). Every app of an origin shares one session: the stored user sits
  under the key `apps/web` uses (`oidc.user:<authority>:<client>`), so a person signed in to one
  app is signed in to the others, with the same account. Only the state of a sign-in in progress
  stays per app (`desk.oidc.`), since the provider sends the person back to the app that started
  it. A pathless `_authenticated` route checks the session in `beforeLoad` and starts sign-in with
  the return path in the state when there is none, and the callback route completes it and opens
  that path. Refreshes rotate the refresh token, which every app now holds: one Web Lock name,
  `oidc-token-refresh`, serializes the refreshes of every app and tab of the origin, and an app
  that waited for it reads the token the other one stored. Sign-out clears the QueryClient and
  invalidates the router, and so does a failed refresh, or another app or tab that signs out or
  switches account (the `storage` event of the shared key, compared by `sub`). `apps/web` reloads
  its page on the same event. `apps/web`'s module and the package can drift in everything but the
  storage key and the lock name, which their specs pin.
* **Home, invitations, access and terms.** `/app` shows the caller's pending agent invitations, to
  accept or decline, and the projects where they hold `desk.ui.read`. In phase 1, `/app` opens the
  agent the person used last, or the first one; it shows a page of its own only when there is no
  agent, and the invitations wait behind an envelope at the bottom of the sidebar. An agent
  invitation's link opens the Desk (section 2.13). Desk endpoints answer 403 to a caller without
  `desk.ui.read` (section 2.13), and when `GET {project}` (section 3) does, the Desk shows its
  not-found page. A person who has not accepted the current terms accepts them in the Desk before
  anything else.
* **Runtime configuration.** One build serves every install. `src/app/config.ts` reads
  `window.__CONFIG__`, which the API injects into the Desk's `index.html` from an allowlist of the
  Desk's own (`DESK_*` variables, with the OIDC defaults the API already derives), and falls back
  to the build-time `VITE_*` values. It validates the result with Zod at startup, coerces the
  values, which arrive as strings, is the only file that reads `import.meta.env`, and holds nothing
  secret. The client calls `/api` on the page's origin and reads no API URL from the configuration.
* **UI.** The shadcn CLI generates the components into `packages/app-ui`, which the Desk and
  Evaluation share (section 2.4), from an app's `components.json`, on Base UI. Base UI is the
  default shadcn starts new projects on, with its docs and new components written for it first;
  it comes from the team that built Radix, and the Desk has no Radix code to stay compatible with.
  Base UI composes with a `render` prop where Radix used `asChild`, and TypeScript rejects an
  `asChild` an agent writes out of habit. The Tailwind v4 tokens live in the package's
  `globals.css`, which each app's `src/styles/global.css` imports. They start from today's values,
  so the Desk looks like the rest of the platform. Desk code
  extends components with `cva` and changes a generated component only when composition falls
  short, minimally and with no business logic. The tenant theme (`theme.css`, logo, favicon) is
  read at runtime from `/app/theme/`, where each install mounts its files over the defaults of
  `public/theme/`.
* **Styling.** Tailwind only: the Desk writes no stylesheet, CSS module or inline style beyond the
  global entry that loads the tokens. Conditional classes go through `cn()`, and colors and spacing
  come from the tokens, with no arbitrary values. Semantic elements, a label on every field,
  keyboard navigation and a meaningful `alt` on every image are required.

### 2.10 Text and translations

Components hold their English text, through Lingui's macros. Lingui is built around source text:
the English sentence is the message, ICU MessageFormat carries plurals and variables, and a CLI
keeps the catalogs in step with the code.

```tsx
import { Plural, Trans, useLingui } from "@lingui/react/macro"

export function ConversationListHeader({ count, onCreate }: ConversationListHeaderProps) {
  const { t } = useLingui()
  return (
    <header>
      <h1>
        <Plural value={count} one="# conversation" other="# conversations" />
      </h1>
      <Button onClick={onCreate} aria-label={t`Start a new conversation`}>
        <Trans>New conversation</Trans>
      </Button>
    </header>
  )
}
```

* `<Trans>` holds text in JSX, `t` from `useLingui()` text in attributes and toasts, `<Plural>` and
  `plural` counts, and `msg` text defined outside a component and translated where it renders.
  Variables and inline components go inside the message: `<Trans>Delete {title}?</Trans>`.
* `npm run i18n:extract -w @bayes-platform/desk` (`lingui extract --clean`) writes every message to
  `src/locales/fr.po`, with the file and line it comes from; `en.po` fills itself from the source.
  The agent that changes a text translates the new French entries in the same change.
* `check` runs `lingui check sync` and `lingui check missing`, so a stale catalog or a missing
  French translation fails the PR. Changing an English text creates a new message, whose French
  then has to be written again.
* The same English with two meanings gets a `context` (`t({ message: "Open", context: "status" })`),
  and a `comment` tells the translator what a short text refers to.
* Agents work with Lingui's own skills: `lingui-best-practices` for the macros and the catalogs,
  `enhanced-message-context` for translator comments, `find-unwrapped-strings` to audit text left
  outside a macro, and `lingui-framework-setup` at the bootstrap. They are declared in the project's
  agent settings (`.claude/settings.json` for Claude Code), so every session in the repo has them,
  kept up to date by Lingui. When a skill and these rules disagree, on where the catalogs live for
  example, these rules win.
* The Desk keeps its own language choice: the person's pick in the user menu first, else the
  browser's language. Dates and numbers go through `Intl`. Zod messages shown in forms go through
  Lingui too. `<html translate="no">` stays, because browser translation breaks streamed text.
* Code, identifiers, commits and source texts are in English.

### 2.11 Tests and quality gate

* Vitest runs two projects. Pure logic (the app's sign-in wrapper, schemas) runs in node,
  unlike the kit's single jsdom project, and the shared packages that hold logic are
  tested in their own folders (the stream parser and the client in `packages/api-client`).
  Components and
  hooks run in happy-dom with Testing Library
  and user-event; a test checks what a person sees, queries by role and label (in English, the
  source text), and uses `data-testid` as a last resort. Test files sit next to the code.
* The network is mocked with MSW only, never by mocking TanStack Query, `fetch` or the client.
  Handlers live in `src/test/msw/`. Their fixtures come from factories whose output goes through the
  Desk response schemas, so a mock cannot drift from the contract. Stream handlers return a
  `ReadableStream`, since MSW's `sse()` only intercepts `EventSource`.
* Storybook (`npm run storybook -w @bayes-platform/desk`) serves the Desk on the same handlers, to
  build or check a screen without the API. Each story of `src/stories/` builds its own world of
  the handlers and opens the whole Desk at a page, with a memory history: the person navigates
  from there as in the Desk, so a story is both a state and the start of a journey. It takes the
  place of the route stories of ADR 0010, and of the mock mode the first version had (section 5).
  The worktree environment serves it, which makes a state easy to share.
* Playwright covers the critical journeys (sign-in, a conversation, a document run, a CSV run, a
  review campaign) with the real API and database. The journeys live in `apps/e2e`, the one workspace that depends
  on Playwright, and start by hand: on a local environment, or on the production image from GitHub.
  The conversation, with its sign-in, and the review campaign are written. Until the others are, the route specs and the
  stories cover them on the mocked API.
* Tests and stories are part of every change, never a follow-up: a new behaviour comes with the
  spec that checks it, a new state of a screen (empty, loading, error, a role, a long list) with
  its story, and a changed screen updates its specs and stories in the same change. They are how a
  change shows what it breaks, on purpose or not: a spec fails on a behaviour that moved, and the
  stories, which the tests render one by one, fail on a page that no longer renders and show a
  reviewer the rest. An agent writes code fast; without them, nobody sees what it changed beyond
  what it was asked. A change without its tests and stories is not done.
* Every bug fix comes with the test that would have caught it. Ids in tests come from
  `randomUUID()`, since `z.uuid()` rejects the hand-written ids some existing specs use.
* `npm run check -w @bayes-platform/desk` runs the typecheck, Biome, dependency-cruiser, knip, the
  translation checks and Vitest. It passes after each significant change, on top of the repo's
  completion criteria.
* A rule a tool can check is checked by a tool, since an agent forgets a written rule and never a
  failing check. Biome's GritQL plugins (`packages/frontend-config/biome-plugins/`, which every app
  of the stack shares) hold the rules a syntax pattern shows, such as an unjustified `useQuery`, an effect that only sets a state, or a
  `useReactTable` without `"use no memo"`; a script checks that a component file exports one
  component, named like the file. The React Compiler fails the dev server, Storybook and the tests
  on any component it gives up on (`panicThreshold`): it leaves such a component unmemoized without
  a word, and its reason most often names code that breaks a rule of React. The production build
  keeps the default and ships the component unmemoized.
* What no tool sees goes to a review: the `frontend-conventions-reviewer` agent
  (`.claude/agents/`) reads a diff against the conventions, and the `end-feature` skill runs it
  before the PR.

### 2.12 The Desk contract

Desk contracts live in a package of their own, `packages/desk-contracts`
(`@bayes-platform/desk-contracts`), written the way `packages/api-contracts` is: one folder per area
(`account`, `agent-sessions`, `agents`, `conversations`, `documents`, `extractions`,
`invitations`, `memories`, `organizations`, `projects`, and `common` for the params every area
extends), each with an `{area}.dto.ts` that holds the Zod schemas and an `{area}.routes.ts`, the
`{ payload }` and `{ data }` envelopes, the CRUD keys `getAll`, `getOne`, `createOne`, `updateOne`
and `deleteOne`, and one `Desk{Area}Routes` object per area. It depends on Zod,
`@bayes-platform/permissions`, `@bayes-platform/schema-route` and
`@bayes-platform/chat-contracts` alone, and imports nothing from `packages/api-contracts`. The Desk resolves it as source through its `exports`. The API requires its CommonJS build at runtime
and maps it to its source in Jest, as it does for `api-contracts`. In phase 1 the API did not
import it; it does since the Desk endpoints of 2026-11-23 (section 2.13).

**The permission catalog.** The contracts first held copies of the permission strings the apps read
(`desk.ui.read`, the session keys of an agent, the keys of Evaluation), and nothing checked that a
copy still matched its source: a renamed key would have hidden a page or a button with no error.
Since 2026-11-25 the catalog, `packages/permissions/src/index.ts`, is a package of its own,
`@bayes-platform/permissions`, and its one declaration. `api-contracts` re-exports it, so the API and
`apps/web` import it as before, and each contracts package re-exports the constants its app reads.
Like the MCP App host, no app owns it, and it stays within limits that keep the apps closed worlds:
no dependency and no import, strings, string unions and pure functions only, nothing a screen shows,
and the TypeScript options of the new stack (`erasableSyntaxOnly`, `verbatimModuleSyntax`). The apps
reach it through their contracts only. As the contracts do, it has a CommonJS build the API
requires, which the API image and the `contracts` service of a worktree environment build first.

**The route helper.** Each contracts package first held its own `defineSchemaRoute` and error body,
and the API declared the shape of a route a third time, so that a route of either package fit. The
three copies had to keep one shape, and only the typecheck of the API's handlers checked it. Since
2026-11-25, `packages/schema-route` (`@bayes-platform/schema-route`) holds `defineSchemaRoute`,
`defineStreamRoute`, the types of a route and the error body. Each contracts package re-exports it,
so the apps import it from their contracts as before, and the layer of the API takes its route
types from it. No app owns it, and it stays within limits that keep the apps closed worlds: Zod as
its one dependency, no import of another workspace package, no route, no schema of an app, no
React, nothing a screen shows, and the TypeScript options of the new stack. It has a CommonJS build the API requires, which the API image and the `contracts` service of a
worktree environment build first.

**The chat's contracts.** Evaluation's contracts first copied the Desk's chat: the schemas of a
conversation, of its forms and of the documents its replies cite, and the routes that read and
send its messages. The copies differed by their comments and by the file a schema lived in, and
the routes by one segment of their path: the type of the session (`live` for the Desk,
`review_campaign_tester` for Evaluation). Since 2026-11-26, `packages/chat-contracts`
(`@bayes-platform/chat-contracts`) holds the schemas once, with `conversationRoutesAt(projectPath,
sessionType)` and `documentsRoutesAt(projectPath)`, which return the routes under the project path
an app's contracts declare (`PROJECT_PATH`), so the prefix of the app's routes is written once. The
type of a path keeps its `:name` segments, so `defineSchemaRoute` still checks each route's
params. Their names do not end in `Routes`, which the API's routes specs read as a routes object. Each contracts package re-exports the package and declares the chat's routes under its
own path, beside the routes only its app has (the Desk creates and deletes a conversation), so
the apps and the API import them from their contracts as before, and the chat code the apps
will share reads one type of route (`ConversationRoutes`, `DocumentsRoutes`). No app owns it,
and it stays within limits that keep the apps closed worlds: Zod and
`@bayes-platform/schema-route` as its dependencies, no route or schema only one app reads, no
React, nothing a screen shows, and the TypeScript options of the new stack. It has a CommonJS
build the API requires through the contracts, which the API image and the `contracts` service
of a worktree environment build after the route helper.

* A route is declared with `defineSchemaRoute`, a helper of `@bayes-platform/schema-route` that the
  package re-exports. It takes the method, the path and the schemas of the params, query, body and response, and infers the request and
  response types from them. A stream route is declared with `defineStreamRoute`, which takes an
  `event` schema in place of the response. `defineSchemaRoute` returns `path`, `getPath` and
  `method`, as `defineRoute` does, plus a `schemas` property, with no phantom
  `request` and `response`. The API's handlers take the route through `@SchemaRoute`, and its e2e
  specs through `testSchemaRequester`; building a typed path is the client's job. A part the route
  does not read must be empty, and an absent body counts as empty, so nothing unchecked comes in.
* Schemas are named by role, after the kit's `xxxInput`, `xxxOutput` and `xxxQuery`, with the
  `Schema` suffix of the existing contracts (`createConversationInputSchema`,
  `conversationOutputSchema`), and their types take the `Dto` suffix. Types derive from schemas
  only: `z.input` for what a client sends, `z.output` for what it gets. A Desk DTO is never written
  by hand.
* The package defines its own enums and constants (agent types, message statuses, tool names,
  accepted MIME types) with `z.enum` and `as const` objects. The API maps its domain values onto
  them, and a compile-time check in the Desk module proves the mapping covers every domain value.
* Response schemas use JSON types only, with no transform, pipe or codec, so the API and the Desk
  check the same JSON with the same schema. Dates stay epoch milliseconds, as everywhere else in the
  API, and the Desk turns them into dates for display.
* Ids are `z.uuid()`, enums `z.enum`, and input objects are strict (`z.strictObject`). A field that
  may have no value is `.nullable()` and always present, since `JSON.stringify` drops `undefined`.
* Query values arrive as strings. Numbers use `z.coerce.number<string>()` with a rule that rejects
  an empty string, flags `z.stringbool()`, and a sort key is a `z.enum` of the sortable fields.
  Nested filters travel as one JSON parameter, through a `z.codec` that turns a malformed value into
  an issue. The client builds the query string with `z.encode`, and the input guard answers 400 to
  any error a schema raises.
* Lists keep the API's offset pagination: the rows under `items`, beside `total`, `page` and
  `limit`, with a 0-based page and a limit of 100 at most, which maps onto TanStack Table pages. The
  kit's cursor pagination is not adopted.
* Reads are GET, which fits TanStack Query and HTTP semantics.
* The params of every route extend `agentParamsSchema` or `projectParamsSchema` of `common/`, and
  each area exports the `Dto` of the params the Desk passes (`AgentParamsDto`,
  `ConversationParamsDto`). The Desk's client keeps the keys a route declares, so a caller passes
  a wider object as it is.

### 2.13 Desk endpoints on the API

**Phase 1 (Alexis, 2026-10-21).** The Desk is first built on the API as it is, and this section
waits for the backend to be rebuilt, once the Desk's screens are right. Until then, `apps/api`
changes as little as possible and only in its usual way. The Desk reads the existing endpoints,
filtering on the client what they return for every app, and a missing endpoint is written like the
other routes and controllers of `apps/api`, with `ZodValidationPipe` on its body.
`packages/desk-contracts` describes the routes the Desk calls and the fields it reads, the Desk
checks every response against it, and the API does not import it. `docs/frontend/conventions.md`
holds the rules of this phase. The note of 2026-11-23 below supersedes this one.

**The Desk on its own API (Alexis, 2026-11-23).** The first step of this section gives the Desk
endpoints of its own, as faithful copies. Every route of `packages/desk-contracts` (42 routes, one
of them the reply stream) starts with `desk/` and has a handler in `apps/api/src/domains/desk/`, in
`DeskModule`. Its folders follow the areas of the contracts, with two exceptions: the
`agent-sessions` routes live by agent type in `conversations/`, `extractions/` and
`csv-extractions/`, and `csv-extractions/` serves the CSV routes of `extractions`. A folder may
hold several controllers: `conversations/` has three. The Desk calls only these endpoints, with
one exception: a resource card of a reply links to a library file at
`organizations/.../resource-libraries/.../resources/.../file` (`toResourceUrl` of
`@bayes-platform/frontend-lib`),
a route outside `desk/` and outside the contracts. The context
resolvers come from `ResourceContextModule` in `apps/api/src/common/context/`, so the Desk module
registers no entity of another domain. `apps/api/src/common/schema-route/` holds `@SchemaRoute`,
its input guard and its response interceptor, and [`docs/schema-routes.md`](../schema-routes.md)
is their guide. The input guard parses the params, query and body
with the route's schemas before any resolver runs, and answers 400 with the issues. The interceptor
parses each response with the route's schema, strips unknown keys, and answers 500 on a mismatch.
The API requires the CommonJS build of the contracts (`dist`) at runtime, and Jest maps the package
to its source. Each Desk endpoint copies the endpoint the Desk called before, with the session type
fixed to `live`: the same method, params, body and response, the same permission on the same
resource, and the same status codes and tracked activities. Two things change: every schema refusal
answers 400, and a response holds only the fields the contract declares. The rest of this section
stays the target, and these parts wait for later changes:

* the Desk access guard and `@DeskRoute` (`desk.ui.read` on the project, `agent.read` on the agent
  with a 404);
* the agent list built from `PermissionService.listResourceIds` and a repository method;
* reads in GET, paths without `live`, and `desk/me` as a home that filters projects and
  invitations;
* the check of stream events on the server, and the typed `error` event;
* the source document read through the caller's own run, and feedback through the caller's own
  conversation;
* a Desk route for the file of a library resource, which the Desk still links outside `desk/`.

* The Desk is the first app with endpoints of its own, and the next apps follow the same pattern: a
  contracts package, a path prefix and an API module named after the app, and an access guard on the
  app's UI permission (`studio.ui.read`, `evaluation.ui.read` and so on).
* Desk endpoints live in `apps/api/src/domains/desk/`, a cross-domain module in the read-model layer
  of ADR 0007 (still proposed), beside `me` and `analytics`, that also carries commands. It takes
  its schemas from `@bayes-platform/desk-contracts`, maps domain records onto the Desk DTOs, and
  calls the exported services of the feature modules, never another domain's entities. Anything it
  persists itself goes through custom repositories (ADR 0020). The dependency-cruiser rules that
  list `me` and `analytics` list `desk` too. The context resolvers it needs come from a context
  module in `apps/api/src/common/context/`, which registers their entities and exports the guard
  and the resolvers, so the Desk module registers no entity of another domain.
* Paths start with `desk/` and keep the param names the context resolvers read:
  `desk/organizations/:organizationId/projects/:projectId/agents/:agentId/...`, `:agentSessionId`,
  `:agentCsvExtractionRunId`. They inherit the `api` prefix and bearer auth. Nothing goes under
  `/public`, and the Desk itself needs no CORS: its routes only fall under the `FRONTEND_URL` policy
  the API applies to `/api` paths, which this ADR does not widen.
* Paths carry no version, unlike the kit's `/api/v1`: the Desk and the API ship in one image, so a
  breaking change reaches both in one release. A tab still running an old build that gets a response
  its schema rejects shows an error page that offers to reload.
* `apps/api/src/common/schema-route/` holds the generic part, which reads the `schemas` of any route
  that carries them. Its input guard parses the params, query and body with the route's schemas
  before any resolver runs. A malformed id then gets a 400 before it reaches the database, and a
  streamed route can still fail with an HTTP status, since no frame has gone out yet. Handlers read
  the parsed values through a parameter decorator. Its response interceptor parses each response
  with the route's schema before it leaves: unknown keys are stripped, and a mismatch is logged with
  its issue paths and answered with a 500. On a stream the headers are already sent, so it parses
  each event with the event schema instead, and a mismatch is logged and ends the stream with one
  typed `error` event.
* `@SchemaRoute(route, { permission, context, activity, status })` applies the guard chain
  (`JwtAuthGuard`, `UserGuard`, the input guard, then `ResourceContextGuard` for the resources
  `context` names and `CheckPermissionGuard` for a scoped `permission`), the interceptor,
  the HTTP method and the status code to each handler, so e2e tests, which do not run `main.ts`,
  exercise them. `permission` is required, so no route skips its check by omission. `activity`
  records what `@TrackActivity` records on the `live` routes, except on streams, where the
  activity interceptor would run once per event. `@DeskRoute` wraps it and adds the Desk access
  guard at the end of the chain. Desk controllers declare no guard of their own, since a controller
  guard runs before the handler's guards.
* A 400 from the input guard keeps Nest's body and adds the issues:
  `{ statusCode, message, error, issues: [{ path, code, message }] }`. Other errors keep Nest's
  default body, and the Desk parses both with one Zod schema, where `issues` and `error` are
  optional: a malformed JSON body (400) and an oversized one (413) carry neither. The kit's RFC
  9457 format is not adopted, so the API keeps one error shape.
* Authorization follows ADR 0019. With `@CheckPermission`, each route checks the key and resource
  that the matching route checks today: the session, extraction and CSV keys on the agent
  (`agent.conversation.session.create`, `csv_extraction_run.read` and so on), and `agent.read` on
  the agent for memories and the form schema. The `live` routes are the session and run routes that
  today's Desk calls, such as `conversation-agent-sessions/live` and `memories/live`. The Desk
  access guard adds two checks through `PermissionService`, the way `apps/api/CLAUDE.md` allows a
  second check: `desk.ui.read` on the project, which only `apps/web` checks today, and `agent.read`
  on the agent when the route names one. A caller who cannot read the agent gets the 404 an agent
  of another project gets, so the Desk does not reveal the project's other agents.
* The Desk's agent list takes `PermissionService.listResourceIds(userId, "agent.read")`, then a
  custom repository method that keeps the project's published agents, as the Apps agent list already
  does. `AgentsService.listAgents`, which reads agent memberships and also feeds Studio and the MCP
  `list_agents` tool, stays as it is. A source document is read through the caller's own run, with
  `agent.extraction.session.read`, and feedback goes through the caller's own conversation.
* On Desk routes only, these rules change who reaches what. Project owners and admins see every
  agent of the project, including one whose agent membership was removed. A project member reaches
  the agents they hold a membership on, and no longer the others by id. Review campaign testers and
  reviewers hold no `desk.ui.read` and stay out. People who joined a campaign before its roles
  existed still hold `project_member`, so they pass `desk.ui.read`, but they hold no agent
  membership and reach no agent. No key or role changes, and `docs/rbac-permission-matrix.md`
  records that `desk.ui.read` now also gates these routes.
* The account routes under `desk/me` (home, profile, terms, agent invitations, connected apps) name
  no project and serve any signed-in person, as `me` does today. The home lists only the projects
  where the person holds `desk.ui.read`, and only invitations to an agent.
* An agent invitation's link opens the Desk. The invitation email and Studio's "Copy invitation
  link" button build it as `<origin>/app/?login_hint=<email>`, and the Desk passes the hint on to
  sign-in. Project and review campaign invitations keep their link to `apps/web`.
* The session type is `live`, fixed by the server: the Desk never sends a session type or a
  settings revision.
* The reply stream takes the message in a POST body and answers 200. Every frame, failures inside
  the stream included, is a typed event, as in the public v1 stream, and the API and the Desk check
  it against the route's event schema. A stream handler never throws and never errors its
  Observable, which Nest would turn into an untyped `event: error` frame. A check that needs an
  HTTP status, such as the session being `live`, runs in a guard. Node closes a POST request once
  its body is read, so Nest never sees the client leave: the Desk completes the response Observable
  when the response closes, generation goes on as it does today, and a test aborts a reply midway
  to prove the stream ends. The status stream sends only the caller's own runs.
* File bytes go from the browser to the signed storage URL, outside the API. The presign call
  before them, and the confirm call after an extraction document's upload, are Desk endpoints like
  the others. An attachment URL is read through the caller's own conversation, where today's route
  finds the attachment anywhere in the project.
* Each folder of the Desk domain has an `auth.spec.ts` covering its routes, and one functional e2e
  spec per action, as `apps/api/CLAUDE.md` requires. The auth spec covers project owners, admins and members
  with and without a membership on the agent, campaign testers and reviewers, and organization
  roles with no project role. The default factories give the member an agent membership, so the
  cases without one are built explicitly.
* Existing routes stay, except the `live` ones. **Done (2026-11-23, after the first cut.)** Once
  the Desk called its own endpoints, nothing called the `live` session, message, stream, extraction
  and CSV routes: their five controllers and their route sets are gone, with their e2e cases moved
  onto the playground or, where the Desk's own specs now cover them, deleted. `live` stays a
  session type in the database, which the Desk writes. The one shared route of the set,
  `streamSessionStatus`, serves the playground alone now, since the Desk polls. `apps/web` then
  dropped the shape of the duality too: no session call carries a type, `buildType()` is gone, and
  the SPI of each session feature no longer declares the parameter. The session record still has
  its `type`, which the review campaign screens read, and the playground routes are now named in
  one place, the `external/*.api.ts` of each feature. One more route went with that sweep:
  `AgentSettingsRoutes.getFillFormOutputJsonSchema`, which the row of `GET
  {agent}/conversations/:agentSessionId` below records as replaced. Only a dead `isStudioInterface()`
  branch of the conversation middleware of `apps/web` still called it, and that branch, the state it
  filled and its selector are gone too.

**Evaluation on its own API (Alexis, 2026-11-24).** The second step gives Evaluation endpoints of
its own, as faithful copies, the way the Desk got them. Every route of
`packages/eval-contracts` starts with `eval/` and has a handler in `apps/api/src/domains/eval/`, in
`EvalModule`, and `routes.spec.ts` of that folder proves it. The reply stream of a tester's
conversation is one of these routes. Evaluation calls only these endpoints, with one exception: a
resource card of a reply links to a library file at
`organizations/.../resource-libraries/.../resources/.../file` (`toResourceUrl` of
`@bayes-platform/frontend-lib`), a
route outside `eval/` and outside the contracts. The folders follow the areas of the contracts, and
the evaluations and the review campaigns have a folder for each feature. The context resolvers that the
Desk does not use come from `EvaluationContextModule` in `apps/api/src/common/context/`, beside
`ResourceContextModule`, so the module registers no entity of another domain. The code of the
`evaluations` and `review-campaigns` domains stays where it is: only the controllers are new. The
API requires the CommonJS build of `eval-contracts`, as it does for the Desk, and Jest maps the
package to its source. The layer in `apps/api/src/common/schema-route/` then declared the shape of
a route itself and imported no contracts package, so a route of either package fit, and each
contracts package kept its own `defineSchemaRoute`. Since 2026-11-25 both contracts packages
re-export the helper from `@bayes-platform/schema-route`, and the layer takes its route types from
it (section 2.12). Each Evaluation endpoint copies the endpoint the app called before: the same method, params, body and response, the same permission on the same
resource, and the same status codes and tracked activities. Two things change: every schema refusal
answers 400, and a response holds only the fields the contract declares. Two query schemas of the
package changed so the API can check them: `page` and `limit` refuse an empty text, and a filter
that is not JSON is a Zod issue. These parts wait for later changes:

* the move of the entities, services, repositories and workers of `evaluations` and
  `review-campaigns` into the Evaluation module;
* the Evaluation access guard on `evaluation.ui.read`;
* the check of stream events on the server;
* an Evaluation route for the file of a library resource, which Evaluation still links outside
  `eval/`;
* a stream of the status of the evaluation runs, if Evaluation needs one: it polls today.

**The old evaluation endpoints are gone (2026-11-25).** Once Evaluation called its own endpoints,
nothing called most of the routes of the `evaluations` and `review-campaigns` domains, the
invitation routes of a campaign, and the message and stream routes of a campaign tester. Their
handlers, their routes in `api-contracts` and the DTOs that nothing else read are gone. Eleven
controller files went with them: the runs of both kinds of evaluation, the extraction datasets, the
report, the three of the reviewer, the tester's, the invitations of a campaign, and the two of a
tester's conversation. These routes stay, because the Studio calls them:
`EvaluationConversationDatasetsRoutes.getAll` and the four test-case routes, to save a conversation
as a test case, and `ReviewCampaignsRoutes.addMemberRole` and `revokeMembership`, for the member
page. The abstract `AgentMessagesController` and `StreamingController` of the `agents` domain serve
the playground alone. Four routes that no app called went too: the two status streams of the
evaluation runs, the CSV of a campaign report, which Evaluation builds in the browser,
`updateTesterFeedback`, and the single message of a tester's conversation. The services, the
repositories, the entities and the workers did not change, so the MCP evaluation tools, the
backoffice and the workers work as before. Three pieces of that code have no caller left and wait
for the move of the business code: `EvaluationConversationRunStatusStreamService`,
`EvaluationExtractionRunStatusStreamService` and `TesterService.updateFeedback`. One behaviour is
no longer served over HTTP: the old `updateOne` of a campaign took an `agentId` to point a draft
campaign at another agent, and the Evaluation schema refuses it. The service still holds that
logic. An e2e case of a removed handler that the specs of `apps/api/src/domains/eval/` did not
have was ported there before its spec was deleted. `apps/web` lost one dead branch: its invitation
client no longer has a campaign target, since Evaluation manages the invitations to a campaign.

### 2.14 Serving and environments

* **Production.** The `app-runtime` target of `apps/api/Dockerfile` builds the Desk in a stage of
  its own, with Vite's base set to `/app/`: it copies the `package.json` of the Desk and of its
  contracts and installs them with a filtered `npm ci`. The API's own stages build
  `packages/desk-contracts`, which the API requires at runtime. `registerWebApp` serves the Desk's
  build at `/app`, ahead of the fallback of `apps/web`, with its own `index.html` and its own
  injected configuration. Its headers follow the kit: immutable caching for the hashed files under
  `/app/assets/` only, `no-store` on the entry page, `nosniff` and a `Permissions-Policy` that
  allows the microphone for dictation. The `Referrer-Policy` stays the browser default. The Helm
  chart mounts each install's theme files into the Desk's build too. A script
  Content-Security-Policy is a follow-up for both apps (only `/oauth/` pages send one today,
  `frame-ancestors 'none'`): the inline configuration script first needs a nonce or a hash. The
  change also fixes the comments that still say the image serves `apps/web` at `/app/`.
* **Cutover.** Until the Desk matches today's screens, the image leaves it out and `apps/web` keeps
  serving `/app`. Every install registers the Desk's redirect URIs with its identity provider
  beforehand. One release then starts serving the Desk and deletes `apps/web/src/desk`. `apps/web`
  keeps `DeskRoutes` (`src/common/routes/desk-routes.ts`) for its links to the Desk, which open it
  with a full page load. The code the old Desk shared with the Studio stays.
* **Worktree environments.** A `desk` service, under a `desk` profile, runs the Vite dev server. On
  the environment's host it takes the paths that match `^/app(/|$)`, as the API router matches its
  own, with a redirect from `/app` to `/app/`. Its Traefik priority sits between those of the API
  and the web app, so the three share one origin as in production. The init step and the
  `contracts` service build and watch `packages/desk-contracts` as they do `api-contracts`. The same
  change adds the `nm-desk` volume (in `x-node-volumes`, the init service, the top-level volumes
  and `init.sh`) and updates the team's tooling: its list of `node_modules` folders, its services
  and presets, and the redirect URIs of the environment's sign-in client. The volume comes up front,
  before any package nests under `apps/desk`, so a later upgrade cannot stop environments from
  starting.
* **Local development.** The Desk dev server runs on port 5177 with the base `/app/` and proxies
  `/api` to the API. The sign-in samples (`infra/oidc-picker`, `infra/keycloak`) list its redirect
  URIs.
* **CI.** The PR workflow runs the Desk's tests and its `vite build`, since no PR job builds a web
  app today. The typecheck, the build of `packages/desk-contracts` and `check:boundaries` already
  run through turbo and need no change. The Playwright journeys have a workflow of
  their own, `e2e.yml`, started by hand: no PR waits for them.

### 2.15 Way of working

The kit's way of working comes with its stack:

* The rules every app on this stack shares live in `docs/frontend/conventions.md`, written from this
  ADR, which keeps the reasons. Each app adds its own `AGENTS.md` (`apps/desk/AGENTS.md`) for what
  is specific to it and links to the shared file, and its `CLAUDE.md` imports both
  (`@../../docs/frontend/conventions.md` and `@AGENTS.md`), so every agent reads the same text.
  Unlike the kit, whose `AGENTS.md` files are copied unchanged, these are written from this ADR.
  The repo's other apps keep their rules in `CLAUDE.md` and point to it from `AGENTS.md`; the new
  stack writes them in `AGENTS.md`, the file every agent tool reads, and `CLAUDE.md` imports it.
* An agent reads the root `CLAUDE.md` first, then the app's rules, and `apps/api/CLAUDE.md` too when
  the task touches Desk endpoints; these files win over habit. A deviation goes into an ADR first,
  then into the rules.
* Follow the patterns already in `apps/desk`. When in doubt, find an example there and imitate it,
  then read the library's documentation. Reading `apps/web` to learn what a screen does today is
  fine, but its code follows ADR 0011 and is never imported, copied or taken as a model. Two
  exceptions were copied once, each with a human's go: the sign-in module at the start (section
  2.9), and the Desk's dictation.
* One way to do each thing, little magic, small verified changes, and no unrequested refactor
  alongside a feature.
* Never guess an API. A signature comes from the types in `node_modules`, which describe the exact
  version installed, where an agent's memory and the documentation's `latest` may describe
  another. How and why come from the official documentation, which the conventions link next to
  the rule each page supports, rather than to a site's home: an agent that is sure of itself
  seldom looks something up, and a precise link costs it one read. Many of the stack's libraries
  publish their pages for agents, as an `llms.txt` index or as a Markdown version of each page
  (`https://lingui.dev/ref/macro.md`), which costs the fewest tokens. When the documentation
  contradicts these rules, stop, explain, propose a change and wait for a human's go.
* Follow the reference files `apps/desk/AGENTS.md` names, one per kind of code (a route with its
  loader, a query, a mutation, a form, a table, a stream): an agent imitates code more faithfully
  than it applies a written rule.
* Ask a human before an architecture decision, a new dependency, a version change or an action on
  a shared or remote system. A human types every secret.
* The first PR carries one real endpoint and the screen that reads it, end to end: contract, guards,
  interceptor, client, query, route, translations and MSW handler. Other screens start once it
  works.
* **A Desk endpoint**, contract first: its schemas and route in `packages/desk-contracts`, the
  permission keys, the service calls, the handler with `@DeskRoute`, the e2e specs, the MSW handler
  and its factory, then the repo's checks and the Desk's `check`, whose typecheck proves the Desk
  reads the new types.
* **A Desk feature**: its endpoint first when it is missing or must change, then keys, queries and
  mutations, components with their skeletons and their English text, `index.ts` with the strict
  minimum, the route with its loader, pending and error components, the French translations after
  `i18n:extract`, tests and `check`. Last comes a look in the browser (Playwright MCP when
  available) at desktop and phone widths, in French and English, with the loading, error and empty
  states.
* Both recipes become project skills once the first slice lands, so an agent follows them step by
  step.
* Definition of done: `check` passes with no ignored warning, `vite build` works, and the build
  served under `/app/` by `vite preview` loads and reloads a deep link. Screens load through their
  loader and `useSuspenseQuery` with skeletons, each `useQuery` carries its justification, error
  states offer a retry, empty states exist, every new text has its French translation, every new
  behaviour has its spec and every new state its story, and the screen was checked at desktop and
  phone widths. No API type is written by hand, and there is no
  dead code, `console.log`, unflagged TODO or unjustified dependency. The work ends with a summary
  of what was done, what remains, the decisions these rules did not cover, and the actions left to a
  human, such as registering a redirect URI with an install's identity provider.
* Forbidden: Redux, a store other than Zustand, or Zustand without a human's go; `fetch` in a
  component; a text shown to people outside a Lingui macro; `any`, `@ts-ignore`, a `!` assertion,
  or an `as` without a comment proving it safe; a secret in code, the configuration, a `VITE_*`
  value, a log or a commit, and a committed local `.env` file; code copied from one feature into
  another instead of moved to `lib/` or `components/shared/`; an import from another app or from a
  package another app owns; editing `AGENTS.md`, the shared conventions, a tsconfig,
  `apps/desk/biome.json`, or the dependency-cruiser, knip, Lingui, Vitest or Playwright config
  without a human's go; disabling a lint rule, a type check, a translation check or a test to make
  `check` pass.

## 3. First cut of the Desk endpoints

`{project}` stands for `desk/organizations/:organizationId/projects/:projectId` and `{agent}` for
`{project}/agents/:agentId`. In the Desk endpoints column, `GET`, `POST {agent}/conversations`
names two methods on one path, and `...` abbreviates the conversation, document or run path given
before it. Each endpoint's schemas and exact path are settled in its implementation PR.

This cut replaces today's 45 calls, and the three invitation calls of the onboarding, with 42
endpoints: screen-sized reads where the waterfall costs the most, resource-sized commands that map
one to one to mutations, and streams kept apart so they never block a screen. Screen-sized reads
depart from the kit's one-resource endpoints: each has one query key, which any mutation touching
part of it invalidates.

| Area | Desk endpoints | Today's calls they replace |
|---|---|---|
| Account | `GET desk/me`: the caller, the terms to accept, and the projects where they hold `desk.ui.read` | `GET me`, `GET organizations/mine` (twice), `GET projects/mine` |
| | `GET desk/me/invitations`; `POST .../:invitationId/accept`; `POST .../:invitationId/decline`: the caller's agent invitations | `GET me/invitations` and its accept and decline, today in the onboarding of `apps/web` |
| | `POST desk/me/terms-acceptances`; `PATCH desk/me`; `GET desk/me/connected-apps`, `DELETE desk/me/connected-apps/:grantId` | `POST me/terms-acceptances`; `PATCH me`; the OAuth grant list and revocation |
| Project | `GET {project}`: the organization, the project and the Desk features it enables, the published agents the caller can read, and whether the caller can open Studio | the organization's projects, the agent list |
| Conversations | `GET`, `POST {agent}/conversations`; `DELETE {agent}/conversations/:agentSessionId` | the three `conversation-agent-sessions/live` routes |
| | `GET {agent}/conversations/:agentSessionId`: the conversation, its messages, its forms and the form schema | the message list, `settings/:revision/output-json-schema`, the session looked up in the list |
| | `POST {agent}/conversations/:agentSessionId/messages`: the reply stream | `GET .../messages/stream?q=` |
| | `GET .../messages/:messageId`; `GET .../mcp-apps` | `POST .../messages/:messageId`; `POST .../messages/mcp-app-html` |
| | `POST .../attachments`; `GET .../attachments/:attachmentDocumentId/url` | the attachment presign and temporary URL |
| | `POST .../messages/:messageId/feedbacks` | `POST agent-messages/:agentMessageId/feedbacks` |
| | `GET .../sources/:documentId`: whether a cited document is public, and its URL when it is | `GET documents/:documentId/is-public` and `temporary-url` |
| Memories | `GET`, `DELETE {agent}/memories`; `DELETE {agent}/memories/:memoryId`; `POST {agent}/memories/proposals` | the four `memories/live` routes |
| Extraction | `GET {agent}/extraction-runs`: document and CSV runs in one list, with a `kind` | the two run lists |
| | `GET {agent}/extraction-runs/events`: status of the caller's runs | the two status streams |
| | `GET`, `POST {project}/extraction-documents`; `POST .../:documentId/confirm`; `DELETE .../:documentId`; `GET .../:documentId/columns` | the caller's documents, presign, confirm, delete, CSV columns |
| | `POST {agent}/document-runs`; `GET`, `DELETE {agent}/document-runs/:agentSessionId`; `GET .../document-url` | execute, read, delete, and Studio's document URL, which members cannot use |
| | `POST {agent}/csv-runs`: create and start in one call | create, then execute |
| | `GET`, `DELETE {agent}/csv-runs/:agentCsvExtractionRunId`; `GET .../records`; `POST .../retry`; `POST .../cancel`; `GET .../export-url` | the matching `csv-extraction-runs/live` routes |

## 4. Consequences

* The Desk depends on no other app's code. Its theme files, contracts and translations are its
  own, and a change in Studio cannot break it. The shared packages are the exception (section
  2.4, `docs/frontend/shared-packages.md`): a change to one of them reaches every app that imports
  it at once, on purpose, and the API too for the permission catalog, the route helper and the
  chat's contracts.
* A person signs in once for the Desk and Studio, which share one session on the origin (section
  2.9), and every install registers the Desk's redirect URIs with its identity provider.
* Some code exists twice while `apps/web` lives on, on purpose: components, sign-in, and the logic
  of the screens being rebuilt. The Desk's version follows this ADR, and the old screens leave with
  `apps/web/src/desk` at the cutover.
* One contract per endpoint is enforced on both sides: the server cannot leak an internal field,
  the Desk cannot read a field the server does not send, and a contract bug fails the endpoint's
  e2e tests before it reaches a screen.
* The text on screen reads in the component that shows it, and a missing or stale French
  translation fails the PR.
* On Desk routes the API checks `desk.ui.read` and `agent.read`. The routes behind today's Desk
  check `agent.read` for memories and the form schema only, and `desk.ui.read` nowhere.
* Desk endpoints fix gaps of the routes they replace: CSV record filters the server ignores, a
  status stream not filtered by owner, CSV columns and first rows read without an owner check, an
  attachment URL found anywhere in the project, and a document run whose source file opens through
  Studio's document URL, which answers 403 to project members.
* The 42 endpoints of the first cut and their e2e specs are new code. The API carried a second
  family of routes for the same features until the `live` routes were retired on 2026-11-23; the
  Desk handlers are still copies of the abstract controllers that serve the playground.
* The repo holds two frontend conventions, two translation libraries and two primitive libraries
  until the last app leaves `apps/web`: ADR 0011, i18next and Radix there, this ADR, Lingui and Base
  UI on the new stack. The skills scoped to
  `apps/web` (`check-use-state`, `check-factories-and-stories`, the frontend half of
  `crud-generator`) do not apply to the new stack, and its `check` script, Storybook and recipe
  skills take their place. `storybook-screenshot` works on the Desk's stories once given the
  Storybook's URL.
* Responses are parsed twice, once by each side. Zod 4 keeps that small for Desk payloads; if large
  transcripts make it visible, `z.compile` (Zod 4.5 and later) is the first lever.
* The cutover needs a second build served at `/app`, the Desk's theme mount and redirect URIs in
  every install, and the worktree changes.

## 5. Alternatives considered

* **Rebuilding the Desk inside `apps/web` on the new stack.** Its routes reach Studio code and the
  store types of every scope, and two styles in one app blur the boundary this ADR draws.
* **Sharing `apps/web`'s sign-in, components and onboarding.** It would give one session for both
  apps and nothing to register in each install, but the Desk would move with the code and the
  releases of `apps/web`.
* **A sandbox of MCP Apps in each app.** It was the first state: the Desk, `apps/web` and
  `apps/agent-widget` each had their copy. It kept the Desk free of any shared code, but a security
  boundary in three copies is three boundaries to review and to fix.
* **Desk contracts as a folder of `packages/api-contracts`.** One build less, but the Desk would
  import a package shared with Studio, with its TypeScript 5.5 build and the enums of its shared
  files.
* **Radix, as in `packages/ui`.** shadcn still supports it, but its new projects, its docs and its
  new components start from Base UI, and the Desk has no Radix code to stay compatible with.
* **A host of its own, as `apps/agent-widget` has.** It needs a CORS origin, a new image, Helm
  component and ingress, and links from Studio to another host.
* **A GET reply stream after a POST that creates the message.** Nest would see the client leave
  with no extra code, but the generation service would have to hold a pending message between the
  two calls.
* **i18next with keys, as in `apps/web`.** Components read keys, so the words on screen are not in
  the code. i18next can also take the English sentence as its key, with its separators turned off,
  but plurals still need suffixed entries in an English file, and extraction and checks come from a
  separate CLI. Lingui is built around source text, and its CLI checks the catalogs.
* **nestjs-zod.** The API's global class-validator pipe (`whitelist`, `forbidNonWhitelisted`) would
  run first on nestjs-zod's DTO classes and reject their properties, which carry no class-validator
  decorator. The library also has no NestJS 12 peer yet.
* **ts-rest.** No release since early 2025, and Zod 3 only.
* **oRPC.** It replaces the `defineRoute` shape and the `{ payload }` and `{ data }` envelopes this
  ADR keeps.
* **NestJS 12's built-in Standard Schema validation and serialization.** It is the target once the
  API moves to NestJS 12 and TypeScript 6. The schema route guard and interceptor read the same
  schemas and can be swapped for it then.
* **Parsing responses on one side only.** The server check keeps internal fields from leaking and
  catches contract bugs in e2e tests. The client check catches version skew between a deployed app
  and a deployed API.
* **ISO date strings with Zod codecs.** The rest of the API sends epoch milliseconds, and one
  convention is easier to hold than two.
* **A mock mode instead of Storybook.** The first version served the Desk on the handlers with
  `npm run dev:mock` and picked a state with `?mock=<scenario>`. Storybook replaced it on
  2026-10-21, on the same handlers: a story keeps a state at a link, the worktree environment
  serves and shares it, screenshots come per story, and a story of the whole Desk still lets the
  person go from page to page. The address bar no longer follows the page, which the story's
  starting page makes up for.

## 6. Open questions

* No tool reports a component of `packages/app-ui` that no app uses any more. knip did, while
  each app held its components; it does not run on the package, whose components export every
  part. A small check that each file of `src/components/` is imported by an app or by another
  component would close the gap.
* The Desk's independence is not fully enforced yet. dependency-cruiser only sees imports: a copied
  file, a CSS import or an edit of its configuration can still bring code of `apps/web`,
  `packages/ui` or `packages/api-contracts` into the Desk. This will cause problems, and a solution
  has to be found. The same holds for the shared packages: no tool checks yet that they stay
  within the limits of `docs/frontend/shared-packages.md`.
* Project owners and admins see every agent of the project in the Desk, while the Studio list and
  the MCP `list_agents` tool keep reading agent memberships. Should those two lists move to
  `PermissionService` as well?
* A new agent gives memberships to the project's admins and owners only. Should it give one to
  project members too, now that the Desk limits a member to the agents they hold a membership on?
* The `project_member` rows of people who joined a campaign before its roles existed are due to be
  removed by a later migration. Should the cutover wait for it?
* Moving the session keys from the project to the agent is a known follow-up with no public issue
  yet.
* Context7, an MCP server that serves current library documentation to agents, would spare them
  looking up each library's pages. It is a third-party service whose index is fed by the community,
  so the tech team decides whether to add it to `.mcp.json`.

## 7. Re-evaluate if

* The second app joins the stack: whether the apps of the new stack share code with each other (a
  design system, a sign-in module, the API client) is decided then, and the conventions get tested
  on a second app. Decided on 2026-11-25, with Evaluation: the sign-in, the route helper of the
  contracts, the API client and the Biome configuration with its checks are shared (sections 2.3,
  2.4 and 2.12), and the design system stays in each app. Decided on 2026-11-26: the hooks and
  helpers held in the same copy are shared too, and so are the shadcn components with their
  tokens, which no app had changed (section 2.4). Decided on 2026-11-27: the chat is shared whole,
  its components, its Markdown, its texts and its stylesheet included (section 2.4).
  `docs/frontend/shared-packages.md` lists what is shared since. Ask again when a third app joins.
* The API moves to NestJS 12, or TypeScript 7.1 ships a compiler API: a typecheck several times
  faster pays off with every agent run.
* Parsing large transcripts shows in response times.
* Session permissions move from the project to the agent, which would let the Desk access guard drop
  its own `agent.read` check.
