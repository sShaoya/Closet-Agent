// Cloud mode switch and the settings check at server start (lib/cloudConfig.ts).
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assertCloudConfig, isCloud } from "@/lib/cloudConfig";

const ALL = {
  CLOSET_CLOUD: "1",
  DATABASE_URL: "postgres://x",
  SUPABASE_URL: "https://p.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  ANTHROPIC_API_KEY: "claude",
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
      "Missing cloud settings: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, ANTHROPIC_API_KEY",
    );
    expect(() => assertCloudConfig({ ...ALL, SUPABASE_SECRET_KEY: "" })).toThrow("Missing cloud settings: SUPABASE_SECRET_KEY");
  });
  it("refuses to start without the Claude key (#15: the app started, then the first chat failed)", () => {
    expect(() => assertCloudConfig({ ...ALL, ANTHROPIC_API_KEY: undefined })).toThrow(
      "Missing cloud settings: ANTHROPIC_API_KEY",
    );
  });
  it("doesn't accept Supabase's old key names in place of the new ones", () => {
    const old = {
      ...ALL,
      SUPABASE_PUBLISHABLE_KEY: "",
      SUPABASE_SECRET_KEY: "",
      SUPABASE_ANON_KEY: "a",
      SUPABASE_SERVICE_ROLE_KEY: "b",
    };
    expect(() => assertCloudConfig(old)).toThrow("Missing cloud settings: SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY");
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
