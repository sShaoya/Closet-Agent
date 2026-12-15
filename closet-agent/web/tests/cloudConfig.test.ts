// Cloud mode switch and the settings check at server start (lib/cloudConfig.ts).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assertCloudConfig, isCloud } from "@/lib/cloudConfig";

const ALL = {
  CLOSET_CLOUD: "1",
  DATABASE_URL: "postgres://x",
  SUPABASE_URL: "https://p.supabase.co",
  SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
};

describe("isCloud", () => {
  it("is true only when CLOSET_CLOUD is exactly 1", () => {
    expect(isCloud({ CLOSET_CLOUD: "1" })).toBe(true);
    expect(isCloud({})).toBe(false);
    expect(isCloud({ CLOSET_CLOUD: "0" })).toBe(false);
    expect(isCloud({ CLOSET_CLOUD: "" })).toBe(false);
  });
});

describe("assertCloudConfig", () => {
  it("names every missing setting when the cloud flag is on", () => {
    expect(() => assertCloudConfig({ CLOSET_CLOUD: "1", DATABASE_URL: "postgres://x" })).toThrow(
      "Missing cloud settings: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY",
    );
    expect(() => assertCloudConfig({ ...ALL, SUPABASE_ANON_KEY: "" })).toThrow("Missing cloud settings: SUPABASE_ANON_KEY");
  });
  it("passes in the cloud with every setting", () => {
    expect(() => assertCloudConfig(ALL)).not.toThrow();
  });
  it("does nothing on local runs (no flag), even with no settings", () => {
    expect(() => assertCloudConfig({})).not.toThrow();
  });
});

describe("local runs never use cloud data", () => {
  it("the web app loads only closet-agent/.env, never .env.cloud", () => {
    const config = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    expect(config).toContain('path.join(__dirname, "..", ".env")');
    expect(config).not.toContain(".env.cloud");
  });
});
