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
# Person cut-out model (U²-Netp, 4.6 MB, Apache-2.0, rembg project): not in git, so fetched here and checked.
ADD --checksum=sha256:309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8 \
    https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx ./.models/u2netp.onnx
# The resized-photo cache (lib/photos.ts) is written here; it starts empty on every container start.
RUN mkdir -p .cache/photos && chown -R node:node .cache && chmod 644 .models/u2netp.onnx
# Fail the build, not the phone: native modules must load in this image (file tracing once left out libonnxruntime),
# and running the cut-out model once must stay under 900 MB, so it fits the 1 GB container with the app around it
# (a bigger model once got the container killed while making a collage).
RUN node -e "require('sharp'); const ort = require('onnxruntime-node'); \
    ort.InferenceSession.create('.models/u2netp.onnx').then(async (s) => { \
      await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', new Float32Array(3 * 320 * 320), [1, 3, 320, 320]) }); \
      const mb = Math.round(process.resourceUsage().maxRSS / 1024); \
      if (mb > 900) { console.error('model run used ' + mb + ' MB, over 900 MB'); process.exit(1); } \
      console.log('native modules + model OK, peak ' + mb + ' MB'); })"
USER node
EXPOSE 3000
CMD ["node", "server.js"]
