#
# Help center (Astro, static), served by nginx.
#
# Build from the repository root:
#   docker build -f apps/help/Dockerfile -t bayes-platform/help .
#
# The per-install URLs are built with placeholders and replaced at container
# start (docker/40-runtime-config.sh), so one image serves every install:
#   PUBLIC_APP_URL       the "back to the app" link
#   PUBLIC_API_BASE_URL  the API base URL shown on the public API pages
#   PUBLIC_SITE_URL      canonical links and sitemap; Astro requires a valid
#                        URL at build time, hence a placeholder host
#   APP_VERSION          the deployed version shown in the footer (Helm sets
#                        the image tag), hidden when unset
#
FROM node:24.21.0-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json turbo.json ./
COPY apps/help ./apps/help
COPY packages ./packages

RUN npm ci \
    --workspace=@bayes-platform/help \
    --include-workspace-root

ENV PUBLIC_APP_URL=__PUBLIC_APP_URL__ \
    PUBLIC_API_BASE_URL=__PUBLIC_API_BASE_URL__ \
    PUBLIC_APP_VERSION=__PUBLIC_APP_VERSION__ \
    PUBLIC_SITE_URL=https://public-site-url.placeholder.invalid

RUN npx turbo run build --filter=@bayes-platform/help

#
# Runtime: nginx, non root, port 8080.
#
FROM nginxinc/nginx-unprivileged:1.27-alpine
USER root
# `apk upgrade` takes the Alpine security fixes released after the nginx image
# was built. OS_PATCH_DATE: the date of the day in the publish workflow, so
# the registry cache serves this layer for one day at most (see the API
# Dockerfile). Before the copy of the site, which changes more often.
ARG OS_PATCH_DATE=""
RUN echo "OS patches as of ${OS_PATCH_DATE:-the first build of this layer}" \
    && apk upgrade --no-cache
USER nginx

COPY apps/help/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY apps/help/docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
COPY --from=build /app/apps/help/dist /usr/share/nginx/html

USER root
RUN chmod +x /docker-entrypoint.d/40-runtime-config.sh \
    && chown -R nginx:nginx /usr/share/nginx/html
USER nginx

EXPOSE 8080
