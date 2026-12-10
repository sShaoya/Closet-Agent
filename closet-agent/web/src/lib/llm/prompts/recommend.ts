// Prompts for the outfit recommendation (lib/llm/recommend.ts).
import type { Weather } from "@/lib/types";

const weatherText = (w: Weather) =>
  `${w.place.split(",")[0]}: feels like ${Math.round(w.feelsLikeLowC)} to ${Math.round(w.feelsLikeHighC)} °C`;

/** Call 2: choose up to 16 candidates from the closet as text (lib/closetSummary.ts). */
export function candidatesPrompt(weather: Weather, closet: string): string {
  return `Based on today's weather (${weatherText(weather)}), select up to 16 wardrobe items from this list that \
could be combined into a suitable outfit. Include enough alternatives for visual coordination. Make sure they can \
form at least one complete outfit: a top and a bottom, or a dress, plus shoes. Include outerwear and accessories \
only when appropriate for the weather. Do not select the final outfit yet.

Answer with the ids (the number after #) of the items you select.

${closet}`;
}

/** Call 3: pick the outfit from the candidates' photos (sent after this text). */
export function pickOutfitPrompt(weather: Weather): string {
  return `Today's weather: ${weatherText(weather)}. Below are photos of items from the user's wardrobe. Choose one \
outfit for today from them: a top and a bottom, or a dress, plus shoes, with outerwear and accessories only when \
they suit the weather. Pick colours and styles that go well together.

Answer with the ids of the items in the outfit, and reason = one or two short, friendly sentences to the user on \
why this outfit works today.`;
}
