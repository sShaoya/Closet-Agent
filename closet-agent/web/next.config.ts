import path from "node:path";
import type { NextConfig } from "next";

// Share one .env (ANTHROPIC_API_KEY) with the Python pipeline: closet-agent/.env
try {
  process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch {
  // no ../.env (e.g. when deployed): use the platform's environment variables instead
}

const nextConfig: NextConfig = {
  /* config options here */
  // Cloud build only (the Dockerfile sets CLOSET_CLOUD=1): a self-contained server for the image. Local runs keep
  // `next start` (e2e, verify), which doesn't work with standalone output.
  output: process.env.CLOSET_CLOUD === "1" ? "standalone" : undefined,
  // Never copy local data or dev files into the standalone server (the image is public): resized wardrobe photos,
  // the cut-out model (the Dockerfile downloads it), tests. File tracing otherwise picks them up from process.cwd().
  // onnxruntime-node's add-on loads libonnxruntime (.so/.dylib) at runtime, which file tracing can't see: copy the
  // library for the platform being built (linux/x64 in the Docker image), or photo routes fail to load.
  outputFileTracingIncludes: {
    "/api/**": [`./node_modules/onnxruntime-node/bin/napi-v6/${process.platform}/${process.arch}/*`],
  },
  outputFileTracingExcludes: {
    "**": [".cache/**", ".models/**", "tests/**", "e2e/**", "scripts/**", "*.md", "tsconfig.tsbuildinfo", "dev.sh"],
  },
  cacheComponents: true,
  // PGlite finds its WebAssembly files next to its own module; bundling it breaks those paths.
  serverExternalPackages: ["@electric-sql/pglite"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
