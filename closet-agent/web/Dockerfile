# syntax=docker/dockerfile:1.7
# Closet Agent web app for Azure Container Apps. Built by .github/workflows/deploy.yml (no Docker needed on the Mac).
# The image is public (GitHub Container Registry): it holds code only. No data, no secrets: those are Container App
# secrets (DEPLOY.md). Build context: closet-agent/web/.

# ---- build: install, then `next build` with output: "standalone" ----
FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PUPPETEER_SKIP_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The layout decides at build time whether the menu shows "Sign out" (lib/cloudConfig.ts).
ENV CLOSET_CLOUD=1
RUN npm run build

# ---- run ----
FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 \
    CLOSET_CLOUD=1 \
    TZ=America/Vancouver \
    PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Person cut-out model (U²-Net human segmentation, Apache-2.0, rembg project): not in git, so fetched here and checked.
ADD --checksum=sha256:01eb6a29a5c4d8edb30b56adad9bb3a2a0535338e480724a213e0acfd2d1c73c \
    https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx ./.models/u2net_human_seg.onnx
# The resized-photo cache (lib/photos.ts) is written here; it starts empty on every container start.
RUN mkdir -p .cache/photos && chown -R node:node .cache && chmod 644 .models/u2net_human_seg.onnx
# Fail the build, not the phone: native modules must load in this image (file tracing once left out libonnxruntime),
# and the cut-out model must open.
RUN node -e "require('sharp'); require('onnxruntime-node').InferenceSession.create('.models/u2net_human_seg.onnx').then(() => console.log('native modules + model OK'))"
USER node
EXPOSE 3000
CMD ["node", "server.js"]
