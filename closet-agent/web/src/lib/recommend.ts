// Today's outfit recommendation (openspec/specs/outfit-recommendation/spec.md), run by the chat's recommend_outfit
// tool, or by POST /api/recommendations after the user chose the pieces they want to wear.
// Weather → drop recently worn items → drop what the user doesn't want → Claude call 2 (candidates from text) →
// Claude call 3 (outfit from photos) → items-only collage. Each step can stop with a message; a complete outfit is
// checked in code before call 2, after call 2 and after call 3. Nothing is saved as worn.
// Chosen pieces skip both drops. The prompt asks Claude to use them, but only the check after call 3 guarantees it: if one
// is missing, Claude is asked once more (call 4).
import { closetSummary } from "@/lib/closetSummary";
import { makeItemsCollage } from "@/lib/collage";
import { localDate, ymd } from "@/lib/dates";
import { listItems } from "@/lib/db/items";
import { wearStats } from "@/lib/db/stats";
import { andList, removeMatching, rulesText } from "@/lib/itemRules";
import { chooseCandidates, pickOutfit } from "@/lib/llm/recommend";
import { missingForOutfit } from "@/lib/outfitRules";
import { saveRecommendationCollage } from "@/lib/storage";
import type { Item, ItemRule } from "@/lib/types";
import { taxonomy } from "@/lib/vocab";
import { todayWeather } from "@/lib/weather";

const NO_WEATHER = "I couldn't get today's weather, so I can't suggest an outfit. Please try again later.";
const INCOMPLETE = "I couldn't put together a complete outfit. Please try again.";

/** The first day that counts as "recently worn": two days before `now`'s date (so today and the two days before). */
export function recentSince(now: Date): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 2);
  return ymd(d);
}

/** One outfit for today as chat text, plus the collage URL when an outfit was chosen. Items that match a `mustNot`
 * rule are removed before Claude chooses. An outfit always has every `mustHave` item, also if it was worn yesterday or
 * matches a rule. */
export async function recommendOutfit(
  opts: { now?: Date; fetchFn?: typeof fetch; mustHave?: Item[]; mustNot?: ItemRule[] } = {},
): Promise<{ text: string; image?: string }> {
  const { mustHave = [], mustNot = [] } = opts;
  const isChosen = (item: Item) => mustHave.some((m) => m.id === item.id);
  const now = opts.now ?? new Date();
  const weather = await todayWeather(opts.fetchFn);
  if (!weather) return { text: NO_WEATHER };

  const stats = await wearStats(); // all time: the closet text shows each item's wear history
  const since = recentSince(now);
  const unworn = (await listItems()).filter((i) => isChosen(i) || (stats.get(i.id)?.lastWorn ?? "") < since);
  const missing = missingForOutfit(unworn);
  if (missing.length) {
    return {
      text: `I can't make a complete outfit from what you haven't worn in the last 3 days: ${missing.map((m) => `no ${m}`).join("; ")}.`,
    };
  }

  const kept = new Set(removeMatching(unworn, mustNot));
  const allowed = unworn.filter((i) => isChosen(i) || kept.has(i));
  const missingWithRules = missingForOutfit(allowed);
  if (missingWithRules.length) {
    const rules = rulesText(mustNot).replace(/^N/, "n");
    return {
      text: `From what you haven't worn in the last 3 days, I can't make a complete outfit with your rules: ${rules} Missing: ${missingWithRules.join("; ")}.`,
    };
  }

  const names = `your ${andList(mustHave.map((i) => i.tags.item_type))}`;
  const used = [mustHave.length ? `With ${names}.` : "", rulesText(mustNot)].filter(Boolean).join(" ");
  const usedLine = used && `${used}\n\n`;
  const candidates = await chooseCandidates(weather, closetSummary(allowed, stats, await taxonomy()), allowed, mustHave);
  if (missingForOutfit(candidates).length) return { text: usedLine + INCOMPLETE };

  let outfit = await pickOutfit(weather, candidates, mustHave);
  const forgotten = () => mustHave.filter((m) => !outfit.items.some((i) => i.id === m.id));
  if (forgotten().length) outfit = await pickOutfit(weather, candidates, mustHave, forgotten());
  if (forgotten().length) return { text: `I couldn't make an outfit with ${names}. Please try again.` };
  const { items, reason } = outfit;
  if (missingForOutfit(items).length) return { text: usedLine + INCOMPLETE };

  const file = await saveRecommendationCollage(await makeItemsCollage(items), localDate(now));
  const place = weather.place.split(",")[0];
  const text =
    usedLine +
    `Today in ${place} it feels like ${Math.round(weather.feelsLikeLowC)} to ${Math.round(weather.feelsLikeHighC)} °C.` +
    `\n\n${reason}\n\n` +
    items.map((i) => `- ${i.tags.item_type}`).join("\n");
  return { text, image: `/api/recommendations/${file}` };
}
