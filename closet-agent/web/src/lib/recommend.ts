// Today's outfit recommendation (openspec/specs/outfit-recommendation/spec.md), run by the chat's recommend_outfit
// tool. Weather → drop recently worn items → Claude call 2 (candidates from text) → Claude call 3 (outfit from
// photos) → items-only collage. Each step can stop with a message; a complete outfit is checked in code before
// call 2, after call 2 and after call 3. Nothing is saved as worn.
import { closetSummary } from "@/lib/closetSummary";
import { makeItemsCollage } from "@/lib/collage";
import { localDate, ymd } from "@/lib/dates";
import { listItems } from "@/lib/db/items";
import { wearStats } from "@/lib/db/stats";
import { chooseCandidates, pickOutfit } from "@/lib/llm/recommend";
import { missingForOutfit } from "@/lib/outfitRules";
import { saveRecommendationCollage } from "@/lib/storage";
import { taxonomy } from "@/lib/wardrobe";
import { todayWeather } from "@/lib/weather";

const NO_WEATHER = "I couldn't get today's weather, so I can't suggest an outfit. Please try again later.";
const INCOMPLETE = "I couldn't put together a complete outfit. Please try again.";

/** The first day that counts as "recently worn": two days before `now`'s date (so today and the two days before). */
export function recentSince(now: Date): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 2);
  return ymd(d);
}

/** One outfit for today as chat text, plus the collage URL when an outfit was chosen. */
export async function recommendOutfit(opts: { now?: Date; fetchFn?: typeof fetch } = {}): Promise<{
  text: string;
  image?: string;
}> {
  const now = opts.now ?? new Date();
  const weather = await todayWeather(opts.fetchFn);
  if (!weather) return { text: NO_WEATHER };

  const stats = await wearStats(); // all time: the closet text shows each item's wear history
  const since = recentSince(now);
  const unworn = (await listItems()).filter((i) => (stats.get(i.id)?.lastWorn ?? "") < since);
  const missing = missingForOutfit(unworn);
  if (missing.length) {
    return {
      text: `I can't make a complete outfit from what you haven't worn in the last 3 days: ${missing.map((m) => `no ${m}`).join("; ")}.`,
    };
  }

  const candidates = await chooseCandidates(weather, closetSummary(unworn, stats, await taxonomy()), unworn);
  if (missingForOutfit(candidates).length) return { text: INCOMPLETE };

  const { items, reason } = await pickOutfit(weather, candidates);
  if (missingForOutfit(items).length) return { text: INCOMPLETE };

  const file = await saveRecommendationCollage(await makeItemsCollage(items), localDate(now));
  const place = weather.place.split(",")[0];
  const text =
    `Today in ${place} it feels like ${Math.round(weather.feelsLikeLowC)} to ${Math.round(weather.feelsLikeHighC)} °C.` +
    `\n\n${reason}\n\n` +
    items.map((i) => `- ${i.tags.item_type}`).join("\n");
  return { text, image: `/api/recommendations/${file}` };
}
