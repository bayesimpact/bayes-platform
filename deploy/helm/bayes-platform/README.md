# Bayes platform on Kubernetes

This chart installs the full platform on a Kubernetes cluster:

| Component | What it is | Image |
|---|---|---|
| api | NestJS API (`/api`, `/public`), the web front it serves at `/`, and the chat widget it serves on the host of `urls.agentWidget` | `app` |
| cpu-workers | async jobs (extraction, evaluations, maintenance jobs) | `cpu-workers` |
| gpu-workers | document embeddings with Docling on one GPU (optional) | `gpu-workers` |
| pdf-converter | PDF to page images for image-only LLMs (`s3` storage) | `pdf-converter` |
| help | the help center | `help` |
| postgresql | bundled Postgres with pgvector (optional) | `pgvector/pgvector` |
| redis | bundled Redis for the job queues (optional) | `redis` |

Two ways to run it:

- **Self-contained**: bundled Postgres and Redis, documents on a volume. The default `values.yaml`. Good for a test cluster or a small install.
- **Managed services**: external Postgres, external Redis, a Cloud Storage bucket through its S3 API, a GPU node pool. See `values-managed.example.yaml`.

## Requirements

- Kubernetes 1.27 or newer, `helm` 3.
- An ingress controller (the chart writes Ingress resources for the `nginx` class) and, for TLS, cert-manager with a ClusterIssuer.
- A StorageClass. The bundled Postgres and Redis use `ReadWriteOnce` volumes. The local document storage needs `ReadWriteMany` when the API and the workers run on different nodes.
- An OpenID Connect provider (Keycloak, Dex, Auth0, Okta...) with a public client for the web app (authorization code + PKCE). Accounts must have a verified email. The web app asks for `openid profile email offline_access`: the provider must allow `offline_access` for its users, or set `web.env.WEB_OIDC_SCOPE` to `openid profile email`. Coming from Auth0: [docs/upgrading/auth0-to-oidc.md](../../../docs/upgrading/auth0-to-oidc.md).
- For embeddings: a Google Cloud project with Vertex AI (`gemini-embedding-001`). Self-hosted embedding models are not supported yet.
- For the GPU workers: a node pool with NVIDIA GPUs and the device plugin installed (GKE does this for you).

Minimum cluster size for the self-contained install without GPU: 4 vCPU and 8 GiB of RAM free, 80 GiB of storage.

## Images

Every release publishes the five images, public, on GitHub Container Registry: `ghcr.io/bayesimpact/bayes-platform/<component>:<version>` (for example `.../app:26.09.1`). Every push to `main` also publishes `main`, `latest` and `main-<run>-<short sha>` once the tests pass (every build also pushes `sha-<short sha>`, tests or not). No credentials are needed to pull them.

The chart is published as an OCI artifact under the release version without the leading zero of the month (release `26.09.1`, chart `26.9.1`: CalVer allows the zero, semver does not, and OCI chart tags are semver):

```bash
helm install platform oci://ghcr.io/bayesimpact/charts/bayes-platform --version 26.9.1 -n platform --create-namespace -f my-values.yaml
```

Its `appVersion` is the release tag, and it is the default image tag. Set `global.image.tag` to run another build.

### Build your own

From the repository root, one image per component:

```bash
REGISTRY=ghcr.io/your-org/bayes-platform
TAG=$(git rev-parse --short HEAD)

docker build -f apps/api/Dockerfile --target app-runtime         -t $REGISTRY/app:$TAG .
docker build -f apps/api/Dockerfile --target cpu-workers-runtime -t $REGISTRY/cpu-workers:$TAG .
docker build -f apps/api/Dockerfile --target gpu-workers-runtime -t $REGISTRY/gpu-workers:$TAG .
docker build -f apps/pdf-converter/Dockerfile                    -t $REGISTRY/pdf-converter:$TAG .
docker build -f apps/help/Dockerfile                             -t $REGISTRY/help:$TAG .
```

Push them to your registry, then set `global.image.registry` and `global.image.tag` (and `global.imagePullSecrets` if the registry is private).

The GPU workers image is close to 10 GB (Torch with CUDA, Docling). Build it only if you enable `gpuWorkers`.

The web front is inside the `app` image: the API serves it at `/` (its own routes live under `/api` and `/public`) and hands the browser its configuration (`window.__CONFIG__`) from the `WEB_*` environment variables, so the same image works for every install. `help` is a static site served by nginx, configured the same way when its container starts.

The chat widget is inside the `app` image too. The API serves it on the host of `urls.agentWidget`, and only there: its launcher (`/launcher.js`), the page the launcher frames on a partner's site (also the public page) and their assets. That host must differ from the hosts of `urls.web` and `urls.api`, so that a browser keeps the widget apart from the web front. The API builds the widget page for each embed token: it tells the browser which sites may frame it (the allowed sites of the agent's embed settings, as `frame-ancestors`) and refuses the page opened as a tab unless the agent's public page is on. With `urls.agentWidget` empty, or `agentWidget.enabled` set to `false`, the API does not serve the widget and the chart gives it no Ingress.

The chart no longer runs the `web-embed` Deployment, the former way to serve the widget as a static front end, and no longer reads `urls.webEmbed`, the former address of the widget. The web front writes the address of `urls.agentWidget` in the embed snippets, and the API accepts the calls of the widget from that address and from those of `agentWidget.extraUrls` only. Before the upgrade, set `urls.agentWidget` and move the pages that load the widget from the former address.

## Secrets

The API and the workers read their secrets from one Kubernetes Secret. Create it before the install:

```bash
kubectl create namespace platform
kubectl -n platform create secret generic platform-secrets \
  --from-literal=MCP_ENCRYPTION_KEY=$(openssl rand -hex 32) \
  --from-file=OAUTH_SIGNING_PRIVATE_KEY=./oauth-signing-private.pem \
  --from-file=OAUTH_SIGNING_PUBLIC_KEY=./oauth-signing-public.pem \
  --from-literal=VLLM_MYMODEL_URL=https://... \
  --from-literal=VLLM_MYMODEL_APIKEY=...
```

With external services, add `DATABASE_PASSWORD` and `BULLMQ_REDIS_URL` (a `redis://` URL) to the same Secret.

In production, fill this Secret from your secret store (External Secrets Operator, sealed-secrets) rather than by hand. The bundled Postgres generates its own password and keeps it in `<release>-postgresql`.

## Install

From a checkout of the repository (or use the OCI chart above):

```bash
helm upgrade --install platform deploy/helm/bayes-platform \
  --namespace platform --create-namespace \
  --set global.image.tag=26.09.1 \
  --set secrets.existingSecret=platform-secrets \
  -f my-values.yaml
```

`my-values.yaml` holds at least:

```yaml
urls:
  web: https://platform.example.org        # the web front at /, which calls /api on its own origin
  api: https://api.platform.example.org    # the API for everything else (/api, /public, MCP OAuth metadata); may equal web
  agentWidget: https://widget.platform.example.org   # the chat widget, on a host of its own
  help: https://help.platform.example.org

config:
  OIDC_ISSUER_URL: https://idp.example.org/realms/platform   # must equal the `iss` claim
  OIDC_AUDIENCE: ""                                          # set when the provider puts one in `aud`
  OIDC_AUTHORIZATION_PARAMS: ""                              # e.g. {"organization":"org_xxx"} for an Auth0 organization
  ORGANIZATION_CREATOR_EMAIL_DOMAIN: "@example.org"
  BACKOFFICE_AUTHORIZED_DOMAIN: "@example.org"
  BACKOFFICE_AUTHORIZED_EMAILS: "admin@example.org"
  MCP_SERVER_TITLE: My platform
  GOOGLE_VERTEX_PROJECT: my-gcp-project

web:
  env:
    WEB_APP_TITLE: My platform
    WEB_OIDC_CLIENT_ID: platform-web   # the public client of the web app

ingress:
  clusterIssuer: letsencrypt-prod
  tls: true
```

To run MCP App cards on an origin of their own, set `urls.mcpAppSandbox` to a domain apart from the platform's, with `{label}` for the label of each MCP server (`https://{label}.usercontent.example.org`), and give it a wildcard DNS record and a wildcard certificate (`ingress.mcpAppSandboxTlsSecret`, or cert-manager with a DNS-01 issuer). That host serves the sandbox page alone.

Point the three DNS names (`api`, `agentWidget`, `help`) at the ingress controller. `/api/healthz` is not reachable through it (403): the probes call the pod directly, and the endpoint queries the database on every call. Set `ingress.healthzAllowFrom` to the ranges of an uptime checker that must call it. In the identity provider, add the `web` URL to the redirect URIs, post-logout redirect URIs and web origins of the web app client. The Desk, which the same image serves at `/app` with the same client, needs two more: `<web URL>/app/auth/callback` as a redirect URI and `<web URL>/app/` as a post-logout redirect URI. The Evaluation app, served at `/eval`, needs its own two: `<web URL>/eval/auth/callback` and `<web URL>/eval/`. So does the Studio, the playground, served at `/playground`: `<web URL>/playground/auth/callback` and `<web URL>/playground/`. Register them before the upgrade that brings the playground: the web front's agent pages link to it.

The database migrations run as a Job after the first install and before every upgrade. The Job of the last run stays, succeeded or failed, until the next upgrade replaces it. To read its output:

```bash
kubectl -n platform logs job/platform-bayes-platform-migrate
```

The same holds for the two other hook Jobs, `platform-superadmins` and `analytics-readers`. Older runs are in the logging of your cluster.

## Platform administrators

Global roles (`platform_superadmin`, `platform_staff`) are never granted automatically at sign-in: an operator decides who holds them.

- **In the values**: list the emails in `platformSuperadmins`. A Job runs after the migrations, on every install and upgrade, and grants `platform_superadmin` to each of them. The users are created if they never signed in, and linked to their identity at first sign-in, so the first administrator can sign in and create the first organization right away. Adding an email later grants it at the next upgrade. Removing one revokes nothing.
- **Grant, revoke or list by command**, from any api pod:

```bash
kubectl -n platform exec deploy/platform-bayes-platform-api -- \
  node /app/apps/api/dist/scripts/platform-role.js grant --email someone@example.org --role platform_superadmin
```

`revoke` and `list` work the same way.

## Analytics readers

The database has a read-only `analytics` schema for dashboards (`docs/analytics-schema.md`), readable through the role `analytics_reader` that the migrations create. List in `analyticsReaders.roles` the database roles of your dashboard tool (created by you, outside the chart): a Job runs after the migrations, on every install and upgrade, grants them the membership and sets `analyticsReaders.statementTimeout` on them (best effort: the timeout needs the ADMIN OPTION on the role, the Job logs the statement for an administrator when it is refused). Removing a role revokes nothing.

## Grafana dashboards

The chart ships the product dashboards (`dashboards/*.json`) for a Grafana
running in the cluster with the dashboards sidecar. `grafanaDashboards.enabled:
true` creates one ConfigMap per file, labelled `grafana_dashboard: "1"`, folder
from the annotation `grafana_folder` (value `grafanaDashboards.folder`). A single
file can override its folder with `grafanaDashboards.folders` (keyed by the file
name without `.json`), so it can be gated to a team in Grafana without touching
the rest. The dashboards query a datasource named `analytics`: the platform
database through its read-only `analytics` schema (`docs/analytics-schema.md`). The
chart installs neither Grafana nor the datasource.

Two of them cover LLM token consumption (ADR 0033):

- **LLM cost and usage** (`llm-cost-usage.json`), on the `analytics` datasource,
  in its own folder (`grafanaDashboards.folders.llm-cost-usage`, default `FinOps`):
  the cost per workspace, agent and model, computed live in the
  `analytics.llm_usage` view from the price in effect when each call was made. It
  filters by organization, workspace, agent and model, and its tables sort by any
  column. Create that folder and gate it to the team that should read the
  cost — the per-workspace cost is commercially sensitive.
- **LLM token burn** (`llm-token-burn.json`), on the cluster's Prometheus datasource
  (uid `prometheus`; point the dashboard at yours if it differs): the live token
  burn, from the `llm_tokens_total` metric emitted at the LLM call boundary.

## LLM traces

The API and the workers send their traces and metrics over OTLP to `config.OTEL_EXPORTER_OTLP_ENDPOINT`, and nothing when it is empty. The trace links of the UI come from `config.TRACE_URL_TEMPLATE` (`{traceId}` is replaced by our trace id).

- **A collector already runs in your cluster**: set `config.OTEL_EXPORTER_OTLP_ENDPOINT` to it, and give it the processors of `files/otel-collector.yaml` (the mapping from the AI SDK attributes to what Phoenix reads). Without them, the traces reach Phoenix unreadable.
- **No collector**: `otelCollector.enabled: true` deploys one with that file and points the API and the workers at it. It sends the traces to `otelCollector.phoenix.endpoint`, or to the bundled Phoenix. For a Phoenix with authentication, put an API key in the Secret and name it in `otelCollector.phoenix.apiKeySecretKey`.
- **No Phoenix**: `phoenix.enabled: true` deploys one, and `urls.phoenix` gives it a host and the trace links of the UI.

> **The bundled Phoenix is not production ready.** It has no authentication: anyone who reaches it reads every prompt and answer. One replica, SQLite on a volume by default (`phoenix.database.urlKey` switches to a Postgres you created). Restrict its ingress (`ingress.phoenixAnnotations`) or keep it without `urls.phoenix` and reach it with `kubectl port-forward`. For production, run your own Phoenix with sign-in, keep `phoenix.enabled: false` and set `otelCollector.phoenix.endpoint`.

## Queue dashboard

The chart deploys no queue dashboard. To examine or retry BullMQ jobs, run Bull Board as a separate Deployment on the same Redis, with oauth2-proxy in front for the OpenID Connect sign-in: see [infra/bull-board/README.md](../../../infra/bull-board/README.md).

## Self-hosted embedding models

A project starts with the models of `DOCUMENT_EMBEDDING_MODELS`. With the `embedding-models` feature flag, it can also embed its documents with BAAI/bge-m3 and let each agent search with it. The model runs outside the chart, on any server of the OpenAI embeddings API (`POST /v1/embeddings`): vLLM (`--runner pooling`), text-embeddings-inference, Ollama... Put its URL and key in the application Secret, next to the `VLLM_<MODEL>_*` keys: `EMBEDDER_BGE_M3_URL` and `EMBEDDER_BGE_M3_API_KEY`. Without them, bge-m3 cannot be enabled.

The `project-embedding-reembed` queue, listed in `cpuWorkers.queues`, embeds a project's documents when an admin enables a model.

## Managed services

See `values-managed.example.yaml`. The differences with the default:

- `postgresql.enabled: false` and `externalDatabase.*`. `externalDatabase.ssl` is `require` by default (Cloud SQL refuses plain connections when its `ssl_mode` is `ENCRYPTED_ONLY`); set `verify-full` and `sslCaSecretKey` to check the server certificate. The `vector` extension is created by the first migration when the database user is allowed to; otherwise run `CREATE EXTENSION IF NOT EXISTS vector;` once as an administrator. The database user also needs the `CREATEROLE` attribute: the analytics migration creates the `analytics_reader` role (see "Analytics readers"). A Cloud SQL user created through the Cloud SQL API or console has it; a user created with `CREATE USER` in SQL does not, and the migration Job fails with `Only roles with the CREATEROLE attribute may create roles`. Grant it once as an administrator: `ALTER ROLE <user> CREATEROLE;`.
- `redis.enabled: false` and `BULLMQ_REDIS_URL` in the Secret (`redis://` or `rediss://`, password in the URL). When the instance signs its certificate with its own CA (Memorystore with in-transit encryption), put the CA certificate (PEM) in the Secret and name its key in `externalRedis.sslCaSecretKey`.
- `storage.mode: s3` with `storage.s3.bucket` and, for a self-hosted store such as SeaweedFS, `storage.s3.endpoint` (reached by the pods) and `storage.s3.publicEndpoint` (reached by the browsers, which upload and download with signed URLs: the host is part of the signature). The access key pair goes in the Secret under `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`; leave `storage.s3.accessKeyIdKey` and `storage.s3.secretAccessKeyKey` empty to use an IAM role instead. The bucket must accept cross-origin `PUT` and `GET` from the web front. This mode also enables the `pdf-converter`.
- A Cloud Storage bucket uses `storage.mode: s3` too, through its S3 API: `storage.s3.endpoint: https://storage.googleapis.com`, `forcePathStyle: true`, and the HMAC key pair of a service account with `roles/storage.objectAdmin` on the bucket in the Secret. The CORS configuration of the bucket allows `PUT` and `GET` from the web front.
- `gpuWorkers.enabled: true` with `gpuWorkers.gpu.nodeSelector` set to the label of your GPU node pool. The pods request `nvidia.com/gpu: 1` and tolerate the `nvidia.com/gpu` taint. On GKE also set `gpuWorkers.gpu.driverLibraryPath: /usr/local/nvidia/lib64`: GKE mounts the NVIDIA driver libraries there without putting them on the loader path, and without it Torch silently runs on the CPU (Docling then hits its timeout on large documents). Clusters with the NVIDIA container toolkit or GPU Operator need nothing.

## Title and theme

The title comes from `web.env.WEB_APP_TITLE`. The accent color, logo and favicon are the three files of `apps/web/public/theme` (`theme.css` with `--primary`, `logo.svg`, `favicon.svg`), read by the browser at runtime. The image ships a dev default; `web.theme` mounts a tenant's files over it without rebuilding:

```yaml
web:
  theme:
    enabled: true
    css: |
      :root {
        --primary: oklch(74% 0.13 37);
      }
    logo: |
      <svg ...>...</svg>
    favicon: |
      <svg ...>...</svg>
```

All three files must be given: the mount replaces the whole `theme/` folder. The same files are mounted over the Desk's (`web.deskDistDir`), which reads them at `/app/theme/`, over the Evaluation app's (`web.evalDistDir`), which reads them at `/eval/theme/`, and over the Studio's (`web.studioDistDir`), which reads them at `/playground/theme/`. A change to `web.theme` rolls the API pods.

The help center has its own accent, `--brand-primary`, used by its feature walkthroughs. Same mechanism, one file: `help.theme.enabled: true` and `help.theme.css` with `:root { --brand-primary: ...; }`, usually the web front's `--primary`. A change rolls the help pods.

## Upgrade

```bash
helm upgrade platform deploy/helm/bayes-platform -n platform --reuse-values --set global.image.tag=$NEW_TAG
```

The migration Job runs before the new pods start. If it fails, the release is not upgraded and the current pods keep running.

## Uninstall

```bash
helm uninstall platform -n platform
```

The volumes of the bundled Postgres, the bundled Redis and the local document storage are kept (`helm.sh/resource-policy: keep`). Delete the PersistentVolumeClaims by hand when you want the data gone.

## Values

See `values.yaml`. Every key is documented in place. The main sections:

| Section | What it controls |
|---|---|
| `global.image` | registry, tag, pull policy, pull secrets |
| `urls` | the public URLs, used by the API (CORS, links) and by the front ends; `web` and `api` may be one host or two, the second serves `/api`, `/public` and the OAuth metadata of the MCP endpoint (`/.well-known/oauth-*`) only. `web` also becomes `FRONTEND_URL`, `MCP_OAUTH_REDIRECT_URL` and `APP_PUBLIC_URL` (links in emails), `api` becomes `API_PUBLIC_URL` (OAuth issuer and MCP endpoint URL, give MCP clients `<api>/api/mcp`); set them in `config` to override |
| `web.env` | browser configuration of the web front (`WEB_*`), served by the API |
| `secrets` | the Secret with the application secrets |
| `config` | the non-secret environment shared by the API and the workers |
| `postgresql`, `externalDatabase` | bundled or external database |
| `redis`, `externalRedis` | bundled or external Redis |
| `storage` | `local` volume or `s3` bucket |
| `api`, `cpuWorkers`, `gpuWorkers`, `pdfConverter`, `help` | one block per component: replicas, resources, placement |
| `agentWidget.enabled` | whether the API serves the chat widget on the host of `urls.agentWidget`. An empty `urls.agentWidget` keeps the widget off too |
| `agentWidget.extraUrls` | other addresses that show the same widget, each with an Ingress to the API. Their hosts must differ from those of `urls.web` and `urls.api` |
| `otelCollector`, `phoenix` | optional collector and Phoenix for the LLM traces (see "LLM traces") |
| `migrations` | the migration Job |
| `ingress` | class, annotations, cert-manager issuer, TLS |

## Limits of this version

- One OpenID Connect provider per install. People are invited by email in the members screens and accept in the app. The customer creates their accounts in the identity provider. Invitation emails are optional: set `config.SMTP_HOST`, `config.SMTP_FROM` and the `SMTP_USER` / `SMTP_PASSWORD` secret keys, otherwise admins copy each invitation link.
- Embeddings need Vertex AI. LLM calls can go to any OpenAI-compatible endpoint (`VLLM_*` secrets).
- The API has no health route yet, so its probes check the TCP port.
