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
  cacheComponents: true,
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
