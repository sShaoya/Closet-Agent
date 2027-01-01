// Scoring for the "what I want and don't want to wear" check (scripts/rules-eval.mts): is what Claude sent what we expected?
import type { ItemRule, WantedPiece } from "@/lib/types";

/** What the tool should get. `optionalTypes`: types that may also be named (a jacket may or may not include blazers).
 * "no tool" = Claude should answer without recommending. */
export type Expected =
  { mustHave?: WantedPiece[]; mustNot: ItemRule[]; optionalTypes?: string[]; hasNoTag?: boolean } | "no tool";

/** One rule as text that doesn't depend on order; types in `ignore` are left out. */
const key = (rule: ItemRule, ignore: string[]) =>
  JSON.stringify([
    (rule.types ?? []).filter((t) => !ignore.includes(t)).sort(),
    [...(rule.colors ?? [])].sort(),
    rule.pattern ?? "",
  ]);

/** One wanted piece as text. Its name is free text, so it isn't compared. */
const pieceKey = (piece: WantedPiece, ignore: string[]) =>
  JSON.stringify([key(piece, ignore), (piece.words ?? []).map((w) => w.toLowerCase()).sort(), piece.item_id ?? ""]);

/** `got` = the tool's input as the app reads it; null if the input can't be used; "no tool" if Claude didn't use it. */
export function isAsExpected(
  got: { mustHave?: WantedPiece[]; mustNot: ItemRule[]; noTag: string[] } | null | "no tool",
  expected: Expected,
): boolean {
  if (expected === "no tool" || got === "no tool") return got === expected;
  if (!got) return false;
  // At a word with no tag the app stops, whatever the rules are.
  if (expected.hasNoTag) return got.noTag.length > 0;
  const ignore = expected.optionalTypes ?? [];
  const rules = (list: ItemRule[]) => JSON.stringify(list.map((r) => key(r, ignore)).sort());
  const pieces = (list: WantedPiece[] = []) => JSON.stringify(list.map((p) => pieceKey(p, ignore)).sort());
  return (
    !got.noTag.length && rules(got.mustNot) === rules(expected.mustNot) && pieces(got.mustHave) === pieces(expected.mustHave)
  );
}
