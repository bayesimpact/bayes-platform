#
# Layer order matters for the build cache: dependency manifests are copied and
# installed before the sources, so a code change only re-runs the compile
# steps. The Python/Torch layers of the GPU image depend on the requirements
# files only, never on the application code.
#

#
# 📦 Dependencies of the API (dev + prod), from the manifests only
#
FROM node:24.21.0-trixie-slim AS api-deps

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libc6 && rm -rf /var/lib/apt/lists/*

# Every workspace manifest the lockfile knows about, no sources.
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/api-contracts/package.json ./packages/api-contracts/
COPY packages/desk-contracts/package.json ./packages/desk-contracts/
COPY packages/eval-contracts/package.json ./packages/eval-contracts/
COPY packages/studio-contracts/package.json ./packages/studio-contracts/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/schema-route/package.json ./packages/schema-route/
COPY packages/chat-contracts/package.json ./packages/chat-contracts/
COPY packages/typescript-config/package.json ./packages/typescript-config/
COPY packages/ui/package.json ./packages/ui/

# Scope install to API + the contracts and the permissions and schema routes they share so packages/ui's runtime deps (vite, tailwind, radix, react)
# never enter node_modules/. Frontend workspaces are left on disk but their deps aren't installed.
RUN npm ci \
    --workspace=@bayes-platform/api \
    --workspace=@bayes-platform/api-contracts \
    --workspace=@bayes-platform/desk-contracts \
    --workspace=@bayes-platform/eval-contracts \
    --workspace=@bayes-platform/studio-contracts \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --workspace=@bayes-platform/chat-contracts \
    --include-workspace-root

#
# 📦 Production dependencies of the API, from the manifests only
#
# A fresh `npm ci --omit=dev` produces a cleaner tree than `npm prune --omit=dev`,
# which leaves extraneous packages (dev-only dependencies of other workspaces)
# lingering in node_modules.
#
FROM node:24.21.0-trixie-slim AS api-prod-deps

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/api-contracts/package.json ./packages/api-contracts/
COPY packages/desk-contracts/package.json ./packages/desk-contracts/
COPY packages/eval-contracts/package.json ./packages/eval-contracts/
COPY packages/studio-contracts/package.json ./packages/studio-contracts/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/schema-route/package.json ./packages/schema-route/
COPY packages/chat-contracts/package.json ./packages/chat-contracts/
COPY packages/typescript-config/package.json ./packages/typescript-config/
COPY packages/ui/package.json ./packages/ui/

RUN npm ci --omit=dev \
    --workspace=@bayes-platform/api \
    --workspace=@bayes-platform/api-contracts \
    --workspace=@bayes-platform/desk-contracts \
    --workspace=@bayes-platform/eval-contracts \
    --workspace=@bayes-platform/studio-contracts \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --workspace=@bayes-platform/chat-contracts \
    --include-workspace-root

# `next` is an optional peer of @llamaindex/workflow-core (via llamaindex) that npm
# auto-installs, and `sharp` only comes in as an optional dependency of `next`. The API
# uses neither at runtime. npm 11.19 (bundled in node 24.20) ignores `--omit=peer`, so
# drop them explicitly: they pin postcss 8.4.31 and sharp 0.34 with open HIGH CVEs.
RUN rm -rf node_modules/next node_modules/sharp node_modules/@img

# Ensure apps/api/node_modules exists (npm may skip creating it when everything hoists to root).
RUN mkdir -p /app/apps/api/node_modules

#
# 🏡 Production Build
#
FROM api-deps AS build

# Sources, after the install: a code change starts here.
COPY apps/api ./apps/api
COPY ./packages ./packages

# Generate the production build. The build script compiles src/ to dist/ with SWC (.swcrc).
RUN cd apps/api && npm run build
RUN cd packages/permissions && npm run build
RUN cd packages/schema-route && npm run build
RUN cd packages/chat-contracts && npm run build
RUN cd packages/api-contracts && npm run build
RUN cd packages/desk-contracts && npm run build
RUN cd packages/eval-contracts && npm run build
RUN cd packages/studio-contracts && npm run build

#
# 🌐 Web front build (only used by the app-runtime target)
#
# Builds apps/web with `/` as public path: the API serves the result at the
# root of its origin (see apps/api/src/common/web-app). No VITE_* tenant value
# is baked in: the API injects the runtime configuration into index.html from
# its own environment, so one image serves every tenant.
#
FROM node:24.21.0-trixie-slim AS web-build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/api-contracts/package.json ./packages/api-contracts/
COPY packages/mcp-app-host/package.json ./packages/mcp-app-host/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/typescript-config/package.json ./packages/typescript-config/
COPY packages/ui/package.json ./packages/ui/

RUN npm ci \
    --workspace=@bayes-platform/web \
    --workspace=@bayes-platform/mcp-app-host \
    --workspace=@bayes-platform/ui \
    --workspace=@bayes-platform/api-contracts \
    --workspace=@bayes-platform/permissions \
    --include-workspace-root

COPY apps/web ./apps/web
COPY ./packages ./packages

RUN cd apps/web && npm run build

#
# 🗂️ Desk build (only used by the app-runtime target)
#
# Builds apps/desk for its `/app/` base (vite.config.ts): the API serves the
# result at /app, ahead of the web front. As for the web front, no VITE_* value
# is baked in: the Desk reads the configuration the API injects into its
# index.html. Only the Desk, its contracts, the chat's contracts, the
# permissions, the schema routes, the MCP App host, the sign-in, the API
# client, the frontend config, the frontend lib, the chat and the shadcn
# components are installed.
#
FROM node:24.21.0-trixie-slim AS desk-build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/desk/package.json ./apps/desk/
COPY packages/desk-contracts/package.json ./packages/desk-contracts/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/schema-route/package.json ./packages/schema-route/
COPY packages/chat-contracts/package.json ./packages/chat-contracts/
COPY packages/mcp-app-host/package.json ./packages/mcp-app-host/
COPY packages/sign-in/package.json ./packages/sign-in/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/frontend-lib/package.json ./packages/frontend-lib/
COPY packages/chat/package.json ./packages/chat/
COPY packages/app-ui/package.json ./packages/app-ui/
# Whole, before the install: npm links the component check it gives as a binary.
COPY packages/frontend-config ./packages/frontend-config
COPY packages/typescript-config/package.json ./packages/typescript-config/

RUN npm ci \
    --workspace=@bayes-platform/desk \
    --workspace=@bayes-platform/desk-contracts \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --workspace=@bayes-platform/chat-contracts \
    --workspace=@bayes-platform/mcp-app-host \
    --workspace=@bayes-platform/sign-in \
    --workspace=@bayes-platform/api-client \
    --workspace=@bayes-platform/frontend-lib \
    --workspace=@bayes-platform/chat \
    --workspace=@bayes-platform/app-ui \
    --workspace=@bayes-platform/frontend-config \
    --include-workspace-root

COPY apps/desk ./apps/desk
COPY packages/desk-contracts ./packages/desk-contracts
COPY packages/permissions ./packages/permissions
COPY packages/schema-route ./packages/schema-route
COPY packages/chat-contracts ./packages/chat-contracts
COPY packages/mcp-app-host ./packages/mcp-app-host
COPY packages/sign-in ./packages/sign-in
COPY packages/api-client ./packages/api-client
COPY packages/frontend-lib ./packages/frontend-lib
COPY packages/chat ./packages/chat
COPY packages/app-ui ./packages/app-ui
COPY packages/typescript-config ./packages/typescript-config

RUN cd apps/desk && npm run build

#
# 📊 Evaluation app build (only used by the app-runtime target)
#
# Builds apps/eval for its `/eval/` base (vite.config.ts): the API serves the
# result at /eval, ahead of the web front. As for the Desk, no VITE_* value is
# baked in: the app reads the configuration the API injects into its
# index.html. Only the app, its contracts, the chat's contracts, the
# permissions, the schema routes, the MCP App host, the sign-in, the API
# client, the frontend config, the frontend lib, the chat and the shadcn
# components are installed.
#
FROM node:24.21.0-trixie-slim AS eval-build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/eval/package.json ./apps/eval/
COPY packages/eval-contracts/package.json ./packages/eval-contracts/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/schema-route/package.json ./packages/schema-route/
COPY packages/chat-contracts/package.json ./packages/chat-contracts/
COPY packages/mcp-app-host/package.json ./packages/mcp-app-host/
COPY packages/sign-in/package.json ./packages/sign-in/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/frontend-lib/package.json ./packages/frontend-lib/
COPY packages/chat/package.json ./packages/chat/
COPY packages/app-ui/package.json ./packages/app-ui/
# Whole, before the install: npm links the component check it gives as a binary.
COPY packages/frontend-config ./packages/frontend-config
COPY packages/typescript-config/package.json ./packages/typescript-config/

RUN npm ci \
    --workspace=@bayes-platform/eval \
    --workspace=@bayes-platform/eval-contracts \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --workspace=@bayes-platform/chat-contracts \
    --workspace=@bayes-platform/mcp-app-host \
    --workspace=@bayes-platform/sign-in \
    --workspace=@bayes-platform/api-client \
    --workspace=@bayes-platform/frontend-lib \
    --workspace=@bayes-platform/chat \
    --workspace=@bayes-platform/app-ui \
    --workspace=@bayes-platform/frontend-config \
    --include-workspace-root

COPY apps/eval ./apps/eval
COPY packages/eval-contracts ./packages/eval-contracts
COPY packages/permissions ./packages/permissions
COPY packages/schema-route ./packages/schema-route
COPY packages/chat-contracts ./packages/chat-contracts
COPY packages/mcp-app-host ./packages/mcp-app-host
COPY packages/sign-in ./packages/sign-in
COPY packages/api-client ./packages/api-client
COPY packages/frontend-lib ./packages/frontend-lib
COPY packages/chat ./packages/chat
COPY packages/app-ui ./packages/app-ui
COPY packages/typescript-config ./packages/typescript-config

RUN cd apps/eval && npm run build

#
# 🧪 Studio build (only used by the app-runtime target)
#
# Builds apps/studio, the playground, for its `/playground/` base
# (vite.config.ts): the API serves the result at /playground, ahead of the web
# front. As for the Desk, no VITE_* value is baked in: the app reads the
# configuration the API injects into its index.html. Only the Studio, its
# contracts, the chat's contracts, the permissions, the schema routes, the MCP
# App host, the sign-in, the API client, the frontend config, the frontend lib,
# the chat and the shadcn components are installed.
#
FROM node:24.21.0-trixie-slim AS studio-build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/studio/package.json ./apps/studio/
COPY packages/studio-contracts/package.json ./packages/studio-contracts/
COPY packages/permissions/package.json ./packages/permissions/
COPY packages/schema-route/package.json ./packages/schema-route/
COPY packages/chat-contracts/package.json ./packages/chat-contracts/
COPY packages/mcp-app-host/package.json ./packages/mcp-app-host/
COPY packages/sign-in/package.json ./packages/sign-in/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/frontend-lib/package.json ./packages/frontend-lib/
COPY packages/chat/package.json ./packages/chat/
COPY packages/app-ui/package.json ./packages/app-ui/
# Whole, before the install: npm links the component check it gives as a binary.
COPY packages/frontend-config ./packages/frontend-config
COPY packages/typescript-config/package.json ./packages/typescript-config/

RUN npm ci \
    --workspace=@bayes-platform/studio \
    --workspace=@bayes-platform/studio-contracts \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --workspace=@bayes-platform/chat-contracts \
    --workspace=@bayes-platform/mcp-app-host \
    --workspace=@bayes-platform/sign-in \
    --workspace=@bayes-platform/api-client \
    --workspace=@bayes-platform/frontend-lib \
    --workspace=@bayes-platform/chat \
    --workspace=@bayes-platform/app-ui \
    --workspace=@bayes-platform/frontend-config \
    --include-workspace-root

COPY apps/studio ./apps/studio
COPY packages/studio-contracts ./packages/studio-contracts
COPY packages/permissions ./packages/permissions
COPY packages/schema-route ./packages/schema-route
COPY packages/chat-contracts ./packages/chat-contracts
COPY packages/mcp-app-host ./packages/mcp-app-host
COPY packages/sign-in ./packages/sign-in
COPY packages/api-client ./packages/api-client
COPY packages/frontend-lib ./packages/frontend-lib
COPY packages/chat ./packages/chat
COPY packages/app-ui ./packages/app-ui
COPY packages/typescript-config ./packages/typescript-config

RUN cd apps/studio && npm run build

#
# 💬 Chat widget build (only used by the app-runtime target)
#
# Builds apps/agent-widget: the widget page (dist/) and the launcher script partner pages load
# (dist-launcher/). The API serves both on the widget's own host. No VITE_* value is baked in:
# the widget reads the configuration the API injects into its page, and an empty VITE_API_URL
# makes it call the API on its own host when none is injected.
#
FROM node:24.21.0-trixie-slim AS agent-widget-build

WORKDIR /app
COPY package.json package-lock.json turbo.json ./
COPY apps/agent-widget ./apps/agent-widget
COPY packages ./packages

# The widget imports the Bayes Impact loader of @bayes-platform/chat: the chat package comes with
# the workspace packages it depends on.
RUN npm ci \
    --workspace=@bayes-platform/agent-widget \
    --workspace=@bayes-platform/api-contracts \
    --workspace=@bayes-platform/app-ui \
    --workspace=@bayes-platform/chat \
    --workspace=@bayes-platform/chat-contracts \
    --workspace=@bayes-platform/frontend-lib \
    --workspace=@bayes-platform/mcp-app-host \
    --workspace=@bayes-platform/permissions \
    --workspace=@bayes-platform/schema-route \
    --include-workspace-root

ENV VITE_API_URL=""
RUN npx turbo run build --filter=@bayes-platform/agent-widget

#
# 🚀 Runtime Base (shared)
#
FROM node:24.21.0-trixie-slim AS runtime-base

WORKDIR /app
# `apt-get upgrade` takes the Debian security fixes released after the Node
# image was built (zlib1g, apt), so trivy does not flag them.
#
# OS_PATCH_DATE: the publish workflow passes the date of the day, so the
# registry cache serves this layer for one day at most. Without it the layer
# stays cached for as long as the Node image tag above, and the published
# images miss every fix released since. Empty in a local build: cached as usual.
ARG OS_PATCH_DATE=""
RUN echo "OS patches as of ${OS_PATCH_DATE:-the first build of this layer}" \
  && apt-get update && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends libc6 && rm -rf /var/lib/apt/lists/*

# The runtime only calls `node`. The package managers bundled in the Node image
# carry their own dependencies (and CVEs), so drop them.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

# Set to production environment
ENV NODE_ENV=production

# Copy only the necessary files
COPY --from=api-prod-deps /app/node_modules node_modules
COPY --from=api-prod-deps /app/apps/api/node_modules /app/apps/api/node_modules
COPY --from=build /app/packages/api-contracts /app/packages/api-contracts
COPY --from=build /app/packages/desk-contracts /app/packages/desk-contracts
COPY --from=build /app/packages/eval-contracts /app/packages/eval-contracts
COPY --from=build /app/packages/studio-contracts /app/packages/studio-contracts
COPY --from=build /app/packages/permissions /app/packages/permissions
COPY --from=build /app/packages/schema-route /app/packages/schema-route
COPY --from=build /app/packages/chat-contracts /app/packages/chat-contracts
COPY --from=build /app/apps/api/dist /app/apps/api/dist

# Commit built, from the build argument. The release version is not known yet:
# the deployment passes it as APP_VERSION.
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA

#
# 🚀 API Runtime (no Docling)
#
FROM runtime-base AS api-runtime

CMD ["node", "--enable-source-maps", "/app/apps/api/dist/main.js"]

#
# 🚀 App Runtime: API + web front + Desk + Evaluation app + Studio in one image
#
# Same process as api-runtime, plus the built web front served at /, the built
# Desk at /app, the built Evaluation app at /eval and the built Studio at
# /playground. The API keeps /api and /public. WEB_APP_DIST_DIR,
# DESK_APP_DIST_DIR, EVAL_APP_DIST_DIR and STUDIO_APP_DIST_DIR switch the
# serving on; the API image stays API-only.
#
FROM api-runtime AS app-runtime

COPY --from=web-build /app/apps/web/dist /app/apps/web/dist
ENV WEB_APP_DIST_DIR=/app/apps/web/dist
COPY --from=desk-build /app/apps/desk/dist /app/apps/desk/dist
ENV DESK_APP_DIST_DIR=/app/apps/desk/dist
COPY --from=eval-build /app/apps/eval/dist /app/apps/eval/dist
ENV EVAL_APP_DIST_DIR=/app/apps/eval/dist
COPY --from=studio-build /app/apps/studio/dist /app/apps/studio/dist
ENV STUDIO_APP_DIST_DIR=/app/apps/studio/dist
# The chat widget, served on its own host (WEB_AGENT_WIDGET_URL): its page and assets, and the
# launcher partner pages load as /launcher.js.
COPY --from=agent-widget-build /app/apps/agent-widget/dist /app/apps/agent-widget/dist
COPY --from=agent-widget-build /app/apps/agent-widget/dist-launcher/launcher.iife.js /app/apps/agent-widget/dist/launcher.js
ENV AGENT_WIDGET_APP_DIST_DIR=/app/apps/agent-widget/dist

#
# 🚀 CPU Workers Runtime (no Docling)
#
# Runs the same workers entrypoint as the GPU image; which queues it consumes is
# selected at runtime via WORKER_QUEUE_NAMES, and Docling is left disabled
# (DOCUMENT_EXTRACTOR_DOCLING_ENABLED=false). No Python/Torch/Docling layers.
#
FROM runtime-base AS cpu-workers-runtime

CMD ["node", "--enable-source-maps", "/app/apps/api/dist/workers-main.js"]

#
# 🐍 Docling base: Python, Torch (CUDA) and Docling, from the requirements only
#
# Nothing here depends on the application code, so these layers (several GB)
# survive every commit and only rebuild when a requirements file changes.
#
FROM node:24.21.0-trixie-slim AS docling-base

WORKDIR /app
# Same as runtime-base: take the Debian security fixes first.
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends \
  libc6 \
  python3 python3-pip python3-venv \
  libxcb1 libgl1 libglib2.0-0 \
  && rm -rf /var/lib/apt/lists/*

# Same as runtime-base: no package managers in the runtime image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

# Python dependencies are pinned in the requirements files (single source of
# truth for both this image and local testing). Torch must be installed first
# from the CUDA index, see requirements-torch.txt.
COPY apps/api/requirements-torch.txt apps/api/requirements-docling.txt /app/apps/api/

RUN python3 -m venv /opt/docling-venv \
  && /opt/docling-venv/bin/pip install --no-cache-dir --upgrade pip setuptools \
  && /opt/docling-venv/bin/pip install --no-cache-dir -r /app/apps/api/requirements-torch.txt \
  && /opt/docling-venv/bin/pip install --no-cache-dir -r /app/apps/api/requirements-docling.txt \
  # pip is build-time only. Its vendored msgpack/setuptools copies carry HIGH CVEs
  # that trivy reports, so remove it from the runtime venv once installs are done.
  && /opt/docling-venv/bin/pip uninstall -y pip \
  && ln -s /opt/docling-venv/bin/docling /usr/local/bin/docling

# Needed for the docling TS wrapper to execute our custom document_chunker CLI
# inside the container (`apps/api/bin` is not part of runtime-base).
COPY apps/api/bin /app/apps/api/bin

# We need the sample PDF for the Docling self-test
# Warning: this test is only run if the environment variable WORKER_DOCLING_SELF_TEST_ENABLED is set to true
COPY apps/api/test/fixtures/sample.pdf /app/apps/api/bin/sample.pdf

# The workers run as the node user (uid 1000, see the chart), not as root.
# The Hugging Face models go to a cache that user reads, instead of root's home.
ENV HF_HOME=/opt/docling-cache/huggingface

# Pre-warm: downloads the Docling models into the image. Depends on the
# chunker script and the fixture only. The second run forces OCR: RapidOCR
# loads its models on the first page it OCRs and downloads them into its own
# package folder, so a PDF with a text layer never fetches them. Both folders
# then go to the node user, so a model this pre-warm missed can still be
# downloaded at run time.
RUN chmod +x /app/apps/api/bin/document_chunker || true \
  && mkdir -p "$HF_HOME" \
  && /opt/docling-venv/bin/python /app/apps/api/bin/document_chunker.py \
    --doc-path /app/apps/api/bin/sample.pdf \
    --output-json /tmp/docling-prewarm.json \
    --max-nodes 1 \
  && /opt/docling-venv/bin/python /app/apps/api/bin/document_chunker.py \
    --doc-path /app/apps/api/bin/sample.pdf \
    --output-json /tmp/docling-prewarm-ocr.json \
    --max-nodes 1 \
    --force-full-page-ocr \
  && chown -R node:node /opt/docling-cache \
    "$(/opt/docling-venv/bin/python -c 'import pathlib, rapidocr; print(pathlib.Path(rapidocr.__file__).parent / "models")')"

# Same as runtime-base: the Debian security fixes of the day (OS_PATCH_DATE).
# Last in this stage, not in the first `apt-get upgrade` above: a new date
# rebuilds this small layer only, and the Torch and model layers stay cached.
ARG OS_PATCH_DATE=""
RUN echo "OS patches as of ${OS_PATCH_DATE:-the first build of this layer}" \
  && apt-get update && apt-get upgrade -y --no-install-recommends \
  && rm -rf /var/lib/apt/lists/*

#
# 🚀 GPU Workers Runtime (Docling enabled)
#
# The Docling base plus the same runtime files as runtime-base.
#
FROM docling-base AS gpu-workers-runtime

ENV NODE_ENV=production

COPY --from=api-prod-deps /app/node_modules node_modules
COPY --from=api-prod-deps /app/apps/api/node_modules /app/apps/api/node_modules
COPY --from=build /app/packages/api-contracts /app/packages/api-contracts
COPY --from=build /app/packages/desk-contracts /app/packages/desk-contracts
COPY --from=build /app/packages/eval-contracts /app/packages/eval-contracts
COPY --from=build /app/packages/studio-contracts /app/packages/studio-contracts
COPY --from=build /app/packages/permissions /app/packages/permissions
COPY --from=build /app/packages/schema-route /app/packages/schema-route
COPY --from=build /app/packages/chat-contracts /app/packages/chat-contracts
COPY --from=build /app/apps/api/dist /app/apps/api/dist

# Commit built, from the build argument. The release version is not known yet:
# the deployment passes it as APP_VERSION.
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA

CMD ["node", "--enable-source-maps", "/app/apps/api/dist/workers-main.js"]
