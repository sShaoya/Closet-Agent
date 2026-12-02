// Prompt for step 2 of the outfit recommendation (lib/llm/outfitPlan.ts): plan today's outfit as slots + shortlists.
import type { Weather } from "@/lib/types";
import { WARMTH } from "@/lib/vocab";

export type PlanPromptInput = {
  request: string; // what the user asked, in their words
  today: string; // YYYY-MM-DD
  weather: Weather | null;
  closet: string; // lib/closetSummary.ts
};

function weatherText(w: Weather | null): string {
  if (!w) return "Unknown (the weather service is down): plan for typical weather for the date in Vancouver, BC.";
  return `${w.place}: feels like ${w.feelsLikeLowC.toFixed(0)}°C at the coldest and ${w.feelsLikeHighC.toFixed(0)}°C at the warmest.`;
}

export function outfitPlanPrompt({ request, today, weather, closet }: PlanPromptInput): string {
  const warmth = Object.entries(WARMTH)
    .map(([level, text]) => `${level} = ${text}`)
    .join("\n");
  return `You plan an outfit for today from the user's own wardrobe. The app then checks your shortlist against \
the weather and what they wore recently, shows the best candidates to a stylist, and makes a collage.

The user asked: "${request}"

Today is ${today}. Weather: ${weatherText(weather)}

Warmth scale of the items (how warm each one is worn on its own, not layered):
${warmth}

Their wardrobe, one item per line: #id item type | colours | pattern | warmth | wear history | description
${closet}

Plan the outfit:
- occasion: the occasion if the user named one (office, brunch, date…), else "".
- style: one short line describing the look you're going for, fitting the request, occasion and weather.
- slots: the pieces this outfit needs, from: outer (coat or jacket over the top), top, bottom, dress, shoes, bag, \
scarf, hat. Use either dress, or top + bottom, never both. Add outer when it's too cold for the top alone. Add \
scarf or hat only when the cold or the look calls for it. Use each slot at most once.
- For each slot: category and subcategories = which of the wardrobe groups above (## category / subcategory) \
the piece may come from. warmth = the range of warmth levels that suits the weather for this slot: judge the \
outermost layer and shoes by the weather. When there is an outer layer, the top and the bottom can be lighter: \
let the top's and bottom's range start at 2 (most trousers and jeans are tagged 2), and only set the bottom \
higher if the user asks for something extra warm. Bags, scarves and hats that have no warmth role are 0. \
colors = colour families you'd prefer, [] if any. pattern = solid, patterned or any.
- candidate_ids: 3 to 8 items for the slot, best fit for the request and style first, taken only from the \
groups you listed for that slot and within its warmth range. Rank by look, not by wear history (the app \
handles that), unless the user asks for something they haven't worn in a while.
- notes: short practical notes for the reply (e.g. "it warms up in the afternoon: layers you can take off"), \
or [] if none. Base them only on the temperatures above: you don't know whether it will rain or snow, so don't \
mention rain, snow, umbrellas or wet streets, and don't pick or rank items for wet weather.`;
}
