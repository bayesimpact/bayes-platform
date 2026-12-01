{{/*
Chart name and full release name.
*/}}
{{- define "bayes-platform.name" -}}
{{- .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "bayes-platform.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{/*
Name of a component: <fullname>-<component>.
Usage: {{ include "bayes-platform.componentName" (dict "root" . "component" "api") }}
*/}}
{{- define "bayes-platform.componentName" -}}
{{- printf "%s-%s" (include "bayes-platform.fullname" .root) .component | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{/*
Common labels and selector labels.
*/}}
{{- define "bayes-platform.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
app.kubernetes.io/name: {{ include "bayes-platform.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ include "bayes-platform.imageTag" . | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "bayes-platform.selectorLabels" -}}
app.kubernetes.io/name: {{ include "bayes-platform.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end -}}

{{/*
Full image reference for a component.
Usage: {{ include "bayes-platform.image" (dict "root" . "image" .Values.api.image) }}
*/}}
{{- define "bayes-platform.imageTag" -}}
{{- .Values.global.image.tag | default .Chart.AppVersion -}}
{{- end -}}

{{- define "bayes-platform.image" -}}
{{- printf "%s/%s:%s" .root.Values.global.image.registry .image (include "bayes-platform.imageTag" .root) -}}
{{- end -}}

{{- define "bayes-platform.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "bayes-platform.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{/*
Name of the Secret that holds the application secrets.
*/}}
{{- define "bayes-platform.secretName" -}}
{{- if .Values.secrets.existingSecret -}}
{{- .Values.secrets.existingSecret -}}
{{- else -}}
{{- printf "%s-secrets" (include "bayes-platform.fullname" .) -}}
{{- end -}}
{{- end -}}

{{/*
Name of the Secret with the bundled Postgres password.
*/}}
{{- define "bayes-platform.postgresqlSecretName" -}}
{{- printf "%s-postgresql" (include "bayes-platform.fullname" .) -}}
{{- end -}}

{{/*
Database connection: host, port, name, user. Password is injected from a Secret.
*/}}
{{- define "bayes-platform.databaseHost" -}}
{{- if .Values.postgresql.enabled -}}
{{- include "bayes-platform.componentName" (dict "root" . "component" "postgresql") -}}
{{- else -}}
{{- required "externalDatabase.host is required when postgresql.enabled is false" .Values.externalDatabase.host -}}
{{- end -}}
{{- end -}}

{{- define "bayes-platform.databasePort" -}}
{{- if .Values.postgresql.enabled -}}5432{{- else -}}{{ .Values.externalDatabase.port }}{{- end -}}
{{- end -}}

{{- define "bayes-platform.databaseName" -}}
{{- if .Values.postgresql.enabled -}}{{ .Values.postgresql.auth.database }}{{- else -}}{{ .Values.externalDatabase.database }}{{- end -}}
{{- end -}}

{{- define "bayes-platform.databaseUser" -}}
{{- if .Values.postgresql.enabled -}}{{ .Values.postgresql.auth.username }}{{- else -}}{{ .Values.externalDatabase.username }}{{- end -}}
{{- end -}}

{{/*
Is the pdf-converter deployed? "auto" follows the storage mode.
*/}}
{{- define "bayes-platform.pdfConverterEnabled" -}}
{{- $enabled := .Values.pdfConverter.enabled -}}
{{- if kindIs "bool" $enabled -}}
{{- if $enabled -}}true{{- end -}}
{{- else if eq (toString $enabled) "auto" -}}
{{- if eq .Values.storage.mode "s3" -}}true{{- end -}}
{{- else if eq (toString $enabled) "true" -}}true{{- end -}}
{{- end -}}

{{/*
Phoenix the collector sends the traces to: otelCollector.phoenix.endpoint, or
the bundled Phoenix.
*/}}
{{- define "bayes-platform.phoenixEndpoint" -}}
{{- if .Values.otelCollector.phoenix.endpoint -}}
{{- .Values.otelCollector.phoenix.endpoint -}}
{{- else if .Values.phoenix.enabled -}}
{{- printf "http://%s:6006" (include "bayes-platform.componentName" (dict "root" . "component" "phoenix")) -}}
{{- else -}}
{{- fail "otelCollector.phoenix.endpoint is required when phoenix.enabled is false" -}}
{{- end -}}
{{- end -}}

{{/*
Environment shared by the API, the workers and the migration job.
Non secret values come from the ConfigMap; here only the wiring that depends
on other chart values.
*/}}
{{- define "bayes-platform.sharedEnv" -}}
- name: NODE_ENV
  value: production
# The deployed image tag (26.10.7, main-1234-abc1234): the image itself cannot
# know it, the tags are added after the build.
- name: APP_VERSION
  value: {{ include "bayes-platform.imageTag" . | quote }}
- name: DATABASE_HOST
  value: {{ include "bayes-platform.databaseHost" . | quote }}
- name: DATABASE_PORT
  value: {{ include "bayes-platform.databasePort" . | quote }}
- name: DATABASE_NAME
  value: {{ include "bayes-platform.databaseName" . | quote }}
- name: DATABASE_USERNAME
  value: {{ include "bayes-platform.databaseUser" . | quote }}
- name: DATABASE_PASSWORD
  valueFrom:
    secretKeyRef:
{{- if .Values.postgresql.enabled }}
      name: {{ include "bayes-platform.postgresqlSecretName" . }}
      key: password
{{- else }}
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.externalDatabase.passwordKey }}
{{- end }}
{{- if and (not .Values.postgresql.enabled) .Values.externalDatabase.ssl }}
- name: DATABASE_SSL
  value: {{ .Values.externalDatabase.ssl | quote }}
{{- if .Values.externalDatabase.sslCaSecretKey }}
- name: DATABASE_SSL_CA
  valueFrom:
    secretKeyRef:
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.externalDatabase.sslCaSecretKey }}
{{- end }}
{{- end }}
{{- if .Values.redis.enabled }}
- name: BULLMQ_REDIS_URL
  value: {{ printf "redis://%s:6379" (include "bayes-platform.componentName" (dict "root" . "component" "redis")) | quote }}
{{- else }}
- name: BULLMQ_REDIS_URL
  valueFrom:
    secretKeyRef:
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.externalRedis.urlKey }}
{{- if .Values.externalRedis.sslCaSecretKey }}
- name: BULLMQ_REDIS_TLS_CA
  valueFrom:
    secretKeyRef:
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.externalRedis.sslCaSecretKey }}
{{- end }}
{{- end }}
- name: FRONTEND_URL
  value: {{ .Values.urls.web | quote }}
{{- if not (hasKey .Values.config "MCP_OAUTH_REDIRECT_URL") }}
# Where MCP servers send the browser back after an OAuth authorization: a
# route of the web front. Set config.MCP_OAUTH_REDIRECT_URL to override.
- name: MCP_OAUTH_REDIRECT_URL
  value: {{ printf "%s/oauth/mcp/callback" (trimSuffix "/" .Values.urls.web) | quote }}
{{- end }}
{{- if not (hasKey .Values.config "APP_PUBLIC_URL") }}
# Public URL of the web front, for the links put in emails (invitations).
# Set config.APP_PUBLIC_URL to override.
- name: APP_PUBLIC_URL
  value: {{ trimSuffix "/" .Values.urls.web | quote }}
{{- end }}
{{- if not (hasKey .Values.config "API_PUBLIC_URL") }}
# Public URL of the API, the base of the OAuth issuer and of the MCP endpoint
# URL. Set config.API_PUBLIC_URL to override.
- name: API_PUBLIC_URL
  value: {{ trimSuffix "/" .Values.urls.api | quote }}
{{- end }}
{{- include "bayes-platform.bucketEnv" . }}
{{- if eq .Values.storage.mode "local" }}
- name: LOCAL_STORAGE_SERVER_BASE_URL
  value: {{ .Values.urls.api | quote }}
{{- end }}
{{- if .Values.otelCollector.enabled }}
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: {{ printf "http://%s:4318" (include "bayes-platform.componentName" (dict "root" . "component" "otel-collector")) | quote }}
{{- end }}
{{- if and .Values.urls.phoenix (not .Values.config.TRACE_URL_TEMPLATE) }}
# Trace links of the UI: the Phoenix session of one of our trace ids.
- name: TRACE_URL_TEMPLATE
  value: {{ printf "%s/redirects/sessions/{traceId}" (trimSuffix "/" .Values.urls.phoenix) | quote }}
{{- end }}
{{- if include "bayes-platform.pdfConverterEnabled" . }}
- name: PDF_CONVERTER_URL
  value: {{ printf "http://%s:%d" (include "bayes-platform.componentName" (dict "root" . "component" "pdf-converter")) (int .Values.pdfConverter.port) | quote }}
- name: PDF_CONVERTER_AUTH
  value: none
{{- end }}
{{- end -}}

{{/*
envFrom: the shared ConfigMap and the application Secret.
*/}}
{{- define "bayes-platform.sharedEnvFrom" -}}
- configMapRef:
    name: {{ include "bayes-platform.componentName" (dict "root" . "component" "config") }}
{{- if or .Values.secrets.existingSecret .Values.secrets.create }}
- secretRef:
    name: {{ include "bayes-platform.secretName" . }}
{{- end }}
{{- end -}}

{{/*
Bucket of the s3 storage mode, shared by the API, the workers and the
pdf-converter: they read the same variables.
*/}}
{{- define "bayes-platform.bucketEnv" -}}
{{- if eq .Values.storage.mode "s3" }}
- name: STORAGE_BACKEND
  value: s3
- name: S3_BUCKET
  value: {{ required "storage.s3.bucket is required when storage.mode is s3" .Values.storage.s3.bucket | quote }}
- name: S3_ENDPOINT
  value: {{ .Values.storage.s3.endpoint | quote }}
- name: S3_PUBLIC_ENDPOINT
  value: {{ .Values.storage.s3.publicEndpoint | quote }}
- name: S3_REGION
  value: {{ .Values.storage.s3.region | quote }}
- name: S3_FORCE_PATH_STYLE
  value: {{ .Values.storage.s3.forcePathStyle | toString | quote }}
{{- if and .Values.storage.s3.accessKeyIdKey .Values.storage.s3.secretAccessKeyKey }}
- name: S3_ACCESS_KEY_ID
  valueFrom:
    secretKeyRef:
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.storage.s3.accessKeyIdKey }}
- name: S3_SECRET_ACCESS_KEY
  valueFrom:
    secretKeyRef:
      name: {{ include "bayes-platform.secretName" . }}
      key: {{ .Values.storage.s3.secretAccessKeyKey }}
{{- end }}
{{- else if ne .Values.storage.mode "local" }}
{{- fail "storage.mode must be local or s3. A Cloud Storage bucket uses s3: endpoint https://storage.googleapis.com and HMAC keys." }}
{{- end }}
{{- end -}}

{{/*
Volume and mount for the local file storage.
*/}}
{{- define "bayes-platform.storageVolume" -}}
{{- if eq .Values.storage.mode "local" }}
- name: documents
  persistentVolumeClaim:
    claimName: {{ include "bayes-platform.componentName" (dict "root" . "component" "documents") }}
{{- end }}
{{- end -}}

{{- define "bayes-platform.storageVolumeMount" -}}
{{- if eq .Values.storage.mode "local" }}
- name: documents
  mountPath: /app/dontsave_documents
{{- end }}
{{- end -}}

{{/*
Init container that waits for Postgres to accept connections.
*/}}
{{- define "bayes-platform.waitForDatabase" -}}
- name: wait-for-database
  image: busybox:1.37
  command:
    - sh
    - -c
    - |
      until nc -z {{ include "bayes-platform.databaseHost" . }} {{ include "bayes-platform.databasePort" . }}; do
        echo "waiting for the database"; sleep 2
      done
{{- end -}}

{{/*
Ingress host from a URL: strip the scheme and any path.
*/}}
{{- define "bayes-platform.host" -}}
{{- . | trimPrefix "https://" | trimPrefix "http://" | splitList "/" | first -}}
{{- end -}}

{{/*
Whether the API serves the chat widget: "true" or empty. It does on the host of
urls.agentWidget, unless agentWidget.enabled is false.
*/}}
{{- define "bayes-platform.agentWidgetEnabled" -}}
{{- if and .Values.agentWidget.enabled .Values.urls.agentWidget -}}true{{- end -}}
{{- end }}

{{/*
Whether the deprecated web-embed Deployment runs: "true" or empty.
*/}}
{{- define "bayes-platform.webEmbedEnabled" -}}
{{- $legacy := .Values.webEmbed | default dict -}}
{{- if and $legacy.enabled .Values.urls.webEmbed -}}true{{- end -}}
{{- end }}

{{/*
The address of the chat widget that the web front writes in the embed snippets:
urls.agentWidget where the API serves the widget, urls.webEmbed otherwise.
*/}}
{{- define "bayes-platform.widgetUrl" -}}
{{- if include "bayes-platform.agentWidgetEnabled" . -}}{{ .Values.urls.agentWidget }}{{- else -}}{{ .Values.urls.webEmbed }}{{- end -}}
{{- end }}

{{/*
The other addresses of the chat widget, comma-separated: agentWidget.extraUrls, and
urls.webEmbed while the API serves the widget on urls.agentWidget. The API accepts the calls
of the widget from these origins too.
*/}}
{{- define "bayes-platform.widgetExtraUrls" -}}
{{- $extra := list -}}
{{- if include "bayes-platform.agentWidgetEnabled" . -}}
{{- $extra = .Values.agentWidget.extraUrls | default list -}}
{{- if .Values.urls.webEmbed -}}{{- $extra = append $extra .Values.urls.webEmbed -}}{{- end -}}
{{- end -}}
{{- join "," ($extra | uniq) -}}
{{- end }}
