// Runs once when the server starts (Next.js instrumentation). In the cloud, stop at once if a setting is missing,
// so the app never serves pages without sign-in.
import { assertCloudConfig } from "@/lib/cloudConfig";

export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    assertCloudConfig();
  } catch (e) {
    console.error(String(e));
    process.exit(1);
  }
}
