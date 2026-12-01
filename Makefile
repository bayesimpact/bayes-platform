.PHONY: docker

# Change detection configuration
BASE_REF ?= HEAD^1
TEST_DATABASE_URL ?= postgresql://connect_admin:passpass@localhost:5432/connect_test
TEST_ADMIN_DATABASE_URL ?= postgresql://admin:passpass@localhost:5432/postgres
TEST_MCP_ENCRYPTION_KEY ?= 0000000000000000000000000000000000000000000000000000000000000000

# Local image tags (no GCP references)
localApiImage = bayes-platform/api:local
localCpuWorkersImage = bayes-platform/cpu-workers:local
localGpuWorkersImage = bayes-platform/gpu-workers:local
localPdfConverterImage = bayes-platform/pdf-converter:local
smokeComposeFile = infra/docker-compose.api-workers-smoke.yaml
smokeEnv = API_IMAGE=${localApiImage} CPU_WORKERS_IMAGE=${localCpuWorkersImage} GPU_WORKERS_IMAGE=${localGpuWorkersImage}

# ==============================================================================
# Change Detection
# ==============================================================================

# Paths that affect API deployment
API_PATHS := \
	apps/api/src \
	apps/api/package.json \
	apps/api/nest-cli.json \
	apps/api/tsconfig.json \
	apps/api/Dockerfile \
	apps/api/requirements-torch.txt \
	apps/api/requirements-docling.txt \
	packages/api-contracts \
	packages/chat-contracts \
	packages/desk-contracts \
	packages/eval-contracts \
	packages/permissions \
	packages/schema-route \
	package.json \
	package-lock.json \
	turbo.json

# Patterns that should NOT trigger deployment (extended regex format)
API_EXCLUDE_PATTERNS := \.md$$|\.spec\.ts$$|\.e2e-spec\.ts$$|apps/api/test/|apps/api/README\.md

# Check if API has meaningful changes
check-api-changes:
	@echo "Checking for API changes between $(BASE_REF) and HEAD..."
	@CHANGED=$$(git diff --name-only $(BASE_REF) HEAD -- $(API_PATHS) | \
		grep -v -E '$(API_EXCLUDE_PATTERNS)' || true); \
	if [ -n "$$CHANGED" ]; then \
		echo "✓ API changes detected:"; \
		echo "$$CHANGED" | sed 's/^/  - /'; \
		exit 0; \
	else \
		echo "✗ No API changes detected (skipping deployment)"; \
		exit 1; \
	fi

# Check if frontend has meaningful changes (for future use)
check-web-changes:
	@echo "Checking for web changes between $(BASE_REF) and HEAD..."
	@CHANGED=$$(git diff --name-only $(BASE_REF) HEAD -- apps/web packages/ui | \
		grep -v -E '\.md$$|\.spec\.ts$$|\.test\.ts$$' || true); \
	if [ -n "$$CHANGED" ]; then \
		echo "✓ Web changes detected:"; \
		echo "$$CHANGED" | sed 's/^/  - /'; \
		exit 0; \
	else \
		echo "✗ No web changes detected"; \
		exit 1; \
	fi

# ==============================================================================
# Docker & Deployment
# ==============================================================================

trivy-scan: docker-build
	trivy image --ignore-unfixed --pkg-types os,library --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml ${localApiImage}
	trivy image --ignore-unfixed --pkg-types os,library --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml ${localCpuWorkersImage}
	trivy image --ignore-unfixed --pkg-types os,library --severity CRITICAL,HIGH --ignorefile .trivyignore.yaml ${localGpuWorkersImage}

docker-build: docker-build-api docker-build-cpu-workers docker-build-gpu-workers

docker-build-api:
	docker build --platform=linux/amd64 --target api-runtime -t ${localApiImage} -f apps/api/Dockerfile .

docker-build-cpu-workers:
	docker build --platform=linux/amd64 --target cpu-workers-runtime -t ${localCpuWorkersImage} -f apps/api/Dockerfile .

docker-build-gpu-workers:
	docker build --platform=linux/amd64 --target gpu-workers-runtime -t ${localGpuWorkersImage} -f apps/api/Dockerfile .

docker-build-pdf-converter:
	docker build --platform=linux/amd64 -t ${localPdfConverterImage} -f apps/pdf-converter/Dockerfile .

docker-check: docker-build-api
	@echo "Starting docker container and checking for successful startup..."
	@CONTAINER_ID=$$(docker run -d -p "3003:3000" ${localApiImage}); \
	echo "Container ID: $$CONTAINER_ID"; \
	i=1; \
	while [ $$i -le 30 ]; do \
		echo "Checking logs (attempt $$i/30)..."; \
		LOGS=$$(docker logs $$CONTAINER_ID 2>&1); \
		echo "$$LOGS"; \
		if echo "$$LOGS" | grep -q "Starting Nest application..."; then \
			echo "✓ Docker container started successfully"; \
			docker kill $$CONTAINER_ID >/dev/null 2>&1; \
			exit 0; \
		fi; \
		sleep 1; \
		i=$$((i + 1)); \
	done; \
	echo "✗ Failed to find 'Starting Nest application...' in docker logs"; \
	docker kill $$CONTAINER_ID >/dev/null 2>&1; \
	exit 1

# Smoke-tests both worker images. GPU must ship Docling; CPU must boot without it.
docker-workers-check: docker-gpu-workers-check docker-cpu-workers-check

docker-gpu-workers-check: docker-build-gpu-workers
	@echo "Starting GPU workers (Docling) with smoke dependencies and checking for successful startup..."
	@if ! $(smokeEnv) docker compose -f ${smokeComposeFile} up -d postgres redis gpu-workers; then \
		echo "✗ Smoke stack failed to start"; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} ps -a; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} logs --tail=50 postgres redis gpu-workers; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
		exit 1; \
	fi; \
	CONTAINER_ID=$$($(smokeEnv) docker compose -f ${smokeComposeFile} ps -q gpu-workers); \
	echo "Container ID: $$CONTAINER_ID"; \
	echo "Verifying Docling CLI in GPU workers container..."; \
	j=1; \
	DOC_VERSION=""; \
	while [ $$j -le 15 ]; do \
		DOC_VERSION=$$(docker exec $$CONTAINER_ID docling --version 2>/dev/null || true); \
		if [ -n "$$DOC_VERSION" ]; then \
			echo "✓ Docling CLI available: $$DOC_VERSION"; \
			break; \
		fi; \
		if ! docker ps -q --no-trunc | grep -q "$$CONTAINER_ID"; then \
			echo "✗ GPU workers container exited before Docling CLI check completed"; \
			docker logs $$CONTAINER_ID 2>&1; \
			$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
			exit 1; \
		fi; \
		sleep 1; \
		j=$$((j + 1)); \
	done; \
	if [ -z "$$DOC_VERSION" ]; then \
		echo "✗ Docling CLI check failed in GPU workers container"; \
		docker logs $$CONTAINER_ID 2>&1; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
		exit 1; \
	fi; \
	i=1; \
	while [ $$i -le 45 ]; do \
		echo "Checking logs (attempt $$i/45)..."; \
		LOGS=$$(docker logs $$CONTAINER_ID 2>&1); \
		echo "$$LOGS"; \
		if echo "$$LOGS" | grep -q "Workers app started"; then \
			echo "✓ GPU workers container started successfully"; \
			$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
			exit 0; \
		fi; \
		sleep 1; \
		i=$$((i + 1)); \
	done; \
	echo "✗ Failed to find 'Workers app started' in GPU workers logs"; \
	$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
	exit 1

docker-cpu-workers-check: docker-build-cpu-workers
	@echo "Starting CPU workers (no Docling) with smoke dependencies and checking for successful startup..."
	@if ! $(smokeEnv) docker compose -f ${smokeComposeFile} up -d postgres redis cpu-workers; then \
		echo "✗ Smoke stack failed to start"; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} ps -a; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} logs --tail=50 postgres redis cpu-workers; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
		exit 1; \
	fi; \
	CONTAINER_ID=$$($(smokeEnv) docker compose -f ${smokeComposeFile} ps -q cpu-workers); \
	echo "Container ID: $$CONTAINER_ID"; \
	echo "Verifying Docling is absent from CPU workers container..."; \
	if docker exec $$CONTAINER_ID sh -c 'command -v docling' >/dev/null 2>&1; then \
		echo "✗ Docling unexpectedly present in CPU workers image"; \
		$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
		exit 1; \
	fi; \
	echo "✓ Docling not installed in CPU workers image"; \
	i=1; \
	while [ $$i -le 45 ]; do \
		echo "Checking logs (attempt $$i/45)..."; \
		LOGS=$$(docker logs $$CONTAINER_ID 2>&1); \
		echo "$$LOGS"; \
		if echo "$$LOGS" | grep -q "Workers app started"; then \
			echo "✓ CPU workers container started successfully"; \
			$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
			exit 0; \
		fi; \
		if ! docker ps -q --no-trunc | grep -q "$$CONTAINER_ID"; then \
			echo "✗ CPU workers container exited before startup completed"; \
			docker logs $$CONTAINER_ID 2>&1; \
			$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
			exit 1; \
		fi; \
		sleep 1; \
		i=$$((i + 1)); \
	done; \
	echo "✗ Failed to find 'Workers app started' in CPU workers logs"; \
	$(smokeEnv) docker compose -f ${smokeComposeFile} down -v >/dev/null 2>&1; \
	exit 1

docker-smoke-up: docker-build
	$(smokeEnv) docker compose -f ${smokeComposeFile} up -d --build

docker-smoke-ps:
	$(smokeEnv) docker compose -f ${smokeComposeFile} ps

docker-smoke-logs:
	$(smokeEnv) docker compose -f ${smokeComposeFile} logs --tail=200 api cpu-workers gpu-workers postgres redis

docker-smoke-check: docker-smoke-up
	@echo "Waiting for services to settle..."
	@sleep 8
	@$(smokeEnv) docker compose -f ${smokeComposeFile} ps
	@if $(smokeEnv) docker compose -f ${smokeComposeFile} ps --status exited | grep -Eq "api|workers"; then \
		echo "✗ API or workers exited unexpectedly. Check logs with: make docker-smoke-logs"; \
		exit 1; \
	fi
	@echo "✓ API and workers are still running"

docker-smoke-down:
	$(smokeEnv) docker compose -f ${smokeComposeFile} down -v

# ==============================================================================
# Agent widget deployment
# ==============================================================================

# WEB_EMBED_BUCKET is the former name of this variable, still read.
AGENT_WIDGET_BUCKET ?= $(or $(WEB_EMBED_BUCKET),eu-connect-agent-embed)
# The API the hosted widget calls, baked into the build. Unset, the SPA falls back to localhost.
VITE_API_URL ?= https://api.platform.bayes.org
# The origin that serves the sandbox of MCP App cards, baked into the build too. It goes with the
# bucket: for another platform, set both. Empty, a card runs in a frame the widget writes itself.
VITE_MCP_APP_SANDBOX_ORIGIN ?= https://{label}.platform.bayes-usercontent.org

# The former name of the target.
deploy-web-embed: deploy-agent-widget

deploy-agent-widget:
	@case "$(VITE_API_URL)" in https://*) ;; *) echo "✗ VITE_API_URL must be the production API (https://api.platform.bayes.org): the build bakes it in, and without it the widget calls localhost" >&2; exit 1 ;; esac
	@case "$(VITE_MCP_APP_SANDBOX_ORIGIN)" in https://*) ;; *) echo "✗ VITE_MCP_APP_SANDBOX_ORIGIN must be the sandbox origin of the platform (https://{label}.platform.bayes-usercontent.org): without it the widget runs MCP App cards in a frame it writes itself, not on an origin of their own" >&2; exit 1 ;; esac
	@echo "→ Building the agent widget against $(VITE_API_URL), MCP App cards on $(VITE_MCP_APP_SANDBOX_ORIGIN)..."
	cd apps/agent-widget && VITE_API_URL=$(VITE_API_URL) VITE_MCP_APP_SANDBOX_ORIGIN='$(VITE_MCP_APP_SANDBOX_ORIGIN)' npm run build
	@echo "→ Building launcher..."
	cd apps/agent-widget && npm run build:launcher
	@echo "→ Uploading hashed assets (1 year cache)..."
	gsutil -m -h "Cache-Control:public, max-age=31536000" cp -r apps/agent-widget/dist/assets/* gs://$(AGENT_WIDGET_BUCKET)/assets/
	@echo "→ Uploading launcher.js (5 min cache)..."
	gsutil -h "Cache-Control:public, max-age=300" cp apps/agent-widget/dist-launcher/launcher.iife.js gs://$(AGENT_WIDGET_BUCKET)/launcher.js
	@echo "→ Uploading index.html (no cache)..."
	gsutil -h "Cache-Control:no-cache" cp apps/agent-widget/dist/index.html gs://$(AGENT_WIDGET_BUCKET)/index.html
	@echo "✓ agent widget deployed to https://storage.googleapis.com/$(AGENT_WIDGET_BUCKET)/"

npm-ci:
	@if [ -f node_modules/.package-lock-hash ] && [ "$$(cat node_modules/.package-lock-hash)" = "$$(sha256sum package-lock.json | cut -d' ' -f1)" ]; then \
		echo "package-lock.json unchanged, skipping npm ci"; \
	else \
		npm ci && sha256sum package-lock.json | cut -d' ' -f1 > node_modules/.package-lock-hash; \
	fi

ci-checks: npm-ci
	npm run biome:ci && npm run typecheck && npm run check:boundaries

# The database server of the API tests. GitHub Actions gets a throwaway server
# on a tmpfs. Locally, the tests use the dev server started from the main
# checkout: the tmpfs override would replace that container, and every
# database on it (main's and each worktree's) would disappear until the next
# plain `docker compose up`. So locally, start it if needed but never recreate
# it, and always from the main checkout's compose file.
MAIN_CHECKOUT := $(shell dirname "$$(git rev-parse --path-format=absolute --git-common-dir)")
ifeq ($(GITHUB_ACTIONS),true)
DB_TESTS_COMPOSE := docker compose -f infra/database/docker-compose.yaml -f infra/database/docker-compose.test.yaml
# The S3 integration tests (apps/api, *.spec.ts guarded by S3_TEST_ENDPOINT)
# run against the SeaweedFS that db-tests starts. Locally they are skipped
# unless S3_TEST_ENDPOINT is set (docker compose --profile storage up -d seaweedfs).
export S3_TEST_ENDPOINT := http://localhost:8333
else
DB_TESTS_COMPOSE := docker compose -f $(MAIN_CHECKOUT)/infra/database/docker-compose.yaml
endif

# `up -d` returns before Postgres accepts connections, and a fresh tmpfs server
# first runs initdb and the init scripts. pg_isready over TCP only answers once
# the final server listens, so the migrations that follow never race it.
db-tests:
ifeq ($(GITHUB_ACTIONS),true)
	$(DB_TESTS_COMPOSE) --profile storage up -d --wait --wait-timeout 180 pgvector redis seaweedfs
else
	$(DB_TESTS_COMPOSE) up -d --no-recreate pgvector redis
endif
	@for attempt in $$(seq 1 60); do \
	  $(DB_TESTS_COMPOSE) exec -T pgvector pg_isready -h 127.0.0.1 -U admin -q && exit 0; \
	  sleep 1; \
	done; \
	echo "Postgres did not accept connections within 60 seconds"; exit 1

# Volumes created before the analytics migration have connect_admin without
# CREATEROLE, and Postgres does not re-run infra/database/sql/common.sql.
# The analytics migration then fails with "permission denied to create role".
# Safe to run again. Does not recreate the container.
db-grant-createrole:
	docker compose -f infra/database/docker-compose.yaml exec -T pgvector psql -U admin -d connect -v ON_ERROR_STOP=1 -c \
	  "ALTER ROLE connect_admin CREATEROLE;"

# The dashboard role of the local Grafana (infra/database/grafana): reads the
# analytics schema through analytics_reader, created by the analytics migration.
# Run once after `npm run migration:run`; safe to run again.
analytics-dev-role:
	docker compose -f infra/database/docker-compose.yaml exec pgvector psql -U admin -d connect -v ON_ERROR_STOP=1 -c \
	  "DO \$$\$$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'grafana_ro') THEN CREATE ROLE grafana_ro LOGIN PASSWORD 'passpass'; END IF; END \$$\$$;" \
	  -c "GRANT analytics_reader TO grafana_ro;" \
	  -c "ALTER ROLE grafana_ro SET statement_timeout = '30s';"

tests: db-tests ci-checks
	cd apps/api && DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run migration:test:run && DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run test

tests-parallel: db-tests ci-checks
	cd apps/api && DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run migration:test:run && TEST_ADMIN_DATABASE_URL=${TEST_ADMIN_DATABASE_URL} TEST_MAX_WORKERS=${TEST_MAX_WORKERS} DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run test:parallel

tests-only-parallel: npm-ci db-tests
	cd apps/api && DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run migration:test:run && TEST_ADMIN_DATABASE_URL=${TEST_ADMIN_DATABASE_URL} TEST_MAX_WORKERS=${TEST_MAX_WORKERS} DATABASE_URL=${TEST_DATABASE_URL} MCP_ENCRYPTION_KEY=${TEST_MCP_ENCRYPTION_KEY} npm run test:parallel
