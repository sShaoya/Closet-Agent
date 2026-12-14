// Cloud or local? The container sets CLOSET_CLOUD=1 (Dockerfile); everything else (dev, tests, e2e, verify) is local:
// PGlite + local files, no sign-in. NODE_ENV can't tell them apart: e2e and verify run `next start` too.

type Env = Record<string, string | undefined>;

const CLOUD_SETTINGS = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] as const;

export function isCloud(env: Env = process.env): boolean {
  return env.CLOSET_CLOUD === "1";
}

/** In the cloud, every setting must be present: never run without sign-in or on the wrong data. */
export function assertCloudConfig(env: Env = process.env): void {
  if (!isCloud(env)) return;
  const missing = CLOUD_SETTINGS.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing cloud settings: ${missing.join(", ")}`);
}
