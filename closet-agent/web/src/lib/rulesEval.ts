// Scoring for the "what I don't want to wear" check (scripts/rules-eval.mts): is what Claude sent what we expected?
import type { ItemRule } from "@/lib/types";

/** What the tool should get. `optionalTypes`: types that may also be named (a jacket may or may not include blazers).
 * "no tool" = Claude should answer without recommending. */
export type Expected = { mustNot: ItemRule[]; optionalTypes?: string[]; hasNoTag?: boolean } | "no tool";

/** One rule as text that doesn't depend on order; types in `ignore` are left out. */
const key = (rule: ItemRule, ignore: string[]) =>
  JSON.stringify([
    (rule.types ?? []).filter((t) => !ignore.includes(t)).sort(),
    [...(rule.colors ?? [])].sort(),
    rule.pattern ?? "",
  ]);

/** `got` = the tool's input as the app reads it; null if the input can't be used; "no tool" if Claude didn't use it. */
export function isAsExpected(got: { mustNot: ItemRule[]; noTag: string[] } | null | "no tool", expected: Expected): boolean {
  if (expected === "no tool" || got === "no tool") return got === expected;
  if (!got) return false;
  // At a word with no tag the app stops, whatever the rules are.
  if (expected.hasNoTag) return got.noTag.length > 0;
  const keys = (rules: ItemRule[]) => rules.map((r) => key(r, expected.optionalTypes ?? [])).sort();
  return !got.noTag.length && JSON.stringify(keys(got.mustNot)) === JSON.stringify(keys(expected.mustNot));
}
