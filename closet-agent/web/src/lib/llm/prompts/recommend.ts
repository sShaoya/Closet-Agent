// Prompts for the outfit recommendation (lib/llm/recommend.ts).
import type { Item, Weather } from "@/lib/types";

const weatherText = (w: Weather) =>
  `${w.place.split(",")[0]}: feels like ${Math.round(w.feelsLikeLowC)} to ${Math.round(w.feelsLikeHighC)} °C`;

/** "3 (rain jacket), 8 (brown boots)": the ids as the photos are labelled, with the names. */
const named = (items: Item[]) => items.map((i) => `${i.id} (${i.tags.item_type})`).join(", ");

/** Call 2: choose up to `max` candidates from the closet as text (lib/closetSummary.ts). `mustHave`: pieces the user
 * chose; code adds them to the candidates itself. */
export function candidatesPrompt(weather: Weather, closet: string, max: number, mustHave: Item[] = []): string {
  const chosen = mustHave.length
    ? `\n\nThe user chose these items, so the outfit will have them: ${mustHave.map((i) => `#${i.id} ${i.tags.item_type}`).join(", ")}. \
They are added for you: select items that go well with them, not these.`
    : "";
  return `Based on today's weather (${weatherText(weather)}), select up to ${max} wardrobe items from this list that \
could be combined into a suitable outfit. Include enough alternatives for visual coordination. Make sure they can \
form at least one complete outfit: a top and a bottom, or a dress, plus shoes. Include outerwear and accessories \
only when appropriate for the weather. Do not select the final outfit yet.${chosen}

Answer with the ids (the number after #) of the items you select.

${closet}`;
}

/** Call 3: pick the outfit from the candidates' photos (sent after this text). `mustHave`: pieces the user chose;
 * `forgotten`: the ones Claude's last answer left out, when it is asked again. */
export function pickOutfitPrompt(weather: Weather, mustHave: Item[] = [], forgotten: Item[] = []): string {
  const chosen = mustHave.length
    ? `\n\nThe outfit MUST contain all of these items, which the user chose: ${named(mustHave)}. Use every one, even if the \
combination is unusual, and build the rest around them. If one of them doesn't suit today's weather, say so in reason.`
    : "";
  const again = forgotten.length ? ` Your last answer left out ${named(forgotten)}. Include it this time.` : "";
  return `Today's weather: ${weatherText(weather)}. Below are photos of items from the user's wardrobe. Choose one \
outfit for today from them: a top and a bottom, or a dress, plus shoes, with outerwear and accessories only when \
they suit the weather. Pick colours and styles that go well together.${chosen}${again}

Answer with the ids of the items in the outfit, and reason = one or two short, friendly sentences to the user on \
why this outfit works today.`;
}
