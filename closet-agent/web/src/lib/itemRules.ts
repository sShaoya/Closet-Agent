// What the user doesn't want to wear: Claude turns their words into rules (lib/llm/recommendTool.ts), and this code
// removes the matching items before Claude chooses an outfit, so a rule can't be forgotten.
import type { Item, ItemRule } from "@/lib/types";

/** Every part of the rule matches. A colour matches any of the item's colours, not only the main one. */
export function matches(item: Item, rule: ItemRule): boolean {
  if (rule.types?.length && !rule.types.includes(item.subcategory)) return false;
  if (rule.colors?.length && !rule.colors.some((c) => item.tags.colors.includes(c))) return false;
  if (rule.pattern && rule.pattern !== item.tags.pattern) return false;
  return !isEmptyRule(rule);
}

/** A rule with no parts: it says nothing about which items are meant. */
export const isEmptyRule = (rule: ItemRule): boolean => !rule.types?.length && !rule.colors?.length && !rule.pattern;

/** The items that no rule matches. */
export const removeMatching = (items: Item[], rules: ItemRule[]): Item[] =>
  items.filter((item) => !rules.some((rule) => matches(item, rule)));

const list = (words: string[], last: string) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}`;
/** "jacket, down or fleece" */
export const orList = (words: string[]): string => list(words, "or");
/** "white shirt, blue jeans and brown boots" */
export const andList = (words: string[]): string => list(words, "and");

/** The rules as the reply shows them, from the tags the code really used: "No jeans, no black." ("" without rules). */
export function rulesText(rules: ItemRule[]): string {
  if (!rules.length) return "";
  const text = rules
    .map(({ types = [], colors = [], pattern }) => {
      const noun = types.length ? orList(types.map((t) => t.replaceAll("_", " "))) : pattern ? "clothes" : "";
      return ["no", orList(colors), pattern, noun].filter(Boolean).join(" ");
    })
    .join(", ");
  return `N${text.slice(1)}.`;
}
