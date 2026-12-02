// lib/vocab.ts is a copy of pipeline/vocab.py (the tagger's vocabulary): fail if they drift apart.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COLOR_FAMILIES, COLORS, PATTERNS, WARMTH, WARMTH_LEVELS } from "@/lib/vocab";

const VOCAB_PY = fs.readFileSync(path.join(__dirname, "..", "..", "pipeline", "vocab.py"), "utf8");

/** The `"key": "value"` (or `0: "value"`) pairs of a Python dict literal `NAME = { ... }` in vocab.py. */
function pyDict(name: string): Record<string, string> {
  const body = VOCAB_PY.match(new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, "m"))?.[1];
  if (!body) throw new Error(`${name} not found in pipeline/vocab.py`);
  return Object.fromEntries([...body.matchAll(/^\s*"?(\w+)"?:\s*"([^"]*)",?$/gm)].map((m) => [m[1], m[2]]));
}

/** The strings of a one-line Python list literal `NAME = [...]` in vocab.py. */
function pyList(name: string): string[] {
  const body = VOCAB_PY.match(new RegExp(`^${name} = \\[(.*)\\]$`, "m"))?.[1];
  if (!body) throw new Error(`${name} not found in pipeline/vocab.py`);
  return [...body.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

describe("vocab matches pipeline/vocab.py", () => {
  it("colour families, in the same order", () => {
    expect(COLOR_FAMILIES).toEqual(pyDict("COLOR_FAMILIES"));
    expect(COLORS).toEqual(Object.keys(pyDict("COLOR_FAMILIES")));
  });

  it("patterns", () => {
    expect([...PATTERNS]).toEqual(pyList("PATTERNS"));
  });

  it("warmth levels and their meanings", () => {
    const py = pyDict("WARMTH");
    expect(Object.fromEntries(Object.entries(WARMTH))).toEqual(py);
    expect(WARMTH_LEVELS.map(String)).toEqual(Object.keys(py));
  });
});
