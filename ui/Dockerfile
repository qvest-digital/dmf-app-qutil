# The Qvest multiviewer: an Angular app built to static files and served by the
# same caddy:2-alpine the pod used before, so the sidecar's command, ports and
# probes are unchanged -- only where /srv comes from.
#
# The Caddyfile is deliberately NOT baked in. It stays a ConfigMap the chart
# renders from charts/qutil/files/Caddyfile and mounts at /etc/caddy, which
# keeps the reverse proxies to /api, /hls and /webrtc editable through GitOps
# without rebuilding this image.

FROM node:22-alpine AS build
WORKDIR /app

# Copy the manifests first so `npm ci` is cached until a dependency changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npx ng build --configuration production

# Caddy rebuilt from its release tag with a newer Go toolchain and the fixed
# modules. The caddy:2-alpine binary of v2.11.9 is built with Go 1.27.3 and
# carries golang.org/x/net v0.60.0 and klauspost/compress v1.20.1, all with
# fixed HIGH findings the image gate fails on. Drop this stage once an
# official image ships those versions.
FROM golang:1.27.5-alpine AS caddy
RUN go install github.com/caddyserver/xcaddy/cmd/xcaddy@v0.4.7
RUN xcaddy build v2.11.9 \
      --replace golang.org/x/net=golang.org/x/net@v0.64.0 \
      --replace github.com/klauspost/compress=github.com/klauspost/compress@v1.20.2 \
      --output /usr/bin/caddy

FROM caddy:2-alpine
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
# Changes daily so the package layer below picks up distribution security
# fixes.
ARG PKG_REFRESH
RUN apk upgrade --no-cache
COPY --from=build /app/dist/mxl-multiviewer/browser /srv
# The MIT and Apache-2.0 licenses of the bundled dependencies require their
# notices to ship with the app; ng build collects them beside browser/.
COPY --from=build /app/dist/mxl-multiviewer/3rdpartylicenses.txt /srv/
