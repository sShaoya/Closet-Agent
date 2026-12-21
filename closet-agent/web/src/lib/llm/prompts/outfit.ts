// Prompts for the outfit photo flow (lib/llm/outfit.ts).

// The user's subcategory rules, the same text the wardrobe tagger (pipeline/tagger.py) uses, so a worn piece gets the
// subcategory its wardrobe item has and matching looks in the right place.
import { COLOR_RULE, COLOR_SHADES, SUBCATEGORY_RULES } from "@/lib/vocab";

// The tagger's colour standard, in the tagger's words (pipeline/tagger.py), so a worn piece gets the colours its
// wardrobe item was tagged with: "blue = navy, blue, light blue, denim; ...".
const COLOR_TEXT = `${COLOR_RULE} Families: ${Object.entries(COLOR_SHADES)
  .map(([family, covers]) => `${family} = ${covers}`)
  .join("; ")}`;

/** Step 1: is this an outfit photo, and which pieces are worn? `types` = the wardrobe's "category/subcategory" names. */
export function analyzeOutfitPrompt(types: string[]): string {
  return `This photo was sent to a wardrobe app to log an outfit of the day (OOTD).

First decide is_outfit_photo: is a person wearing an outfit the main subject of the photo? Mirror selfies and \
photos taken by someone else count, even if the face is hidden or cropped. These do NOT count: clothes laid flat \
or on a hanger, a single product photo, a collage or screenshot of products, a landscape, food, a pet, or a crowd \
where no single person is the subject.

If it is not an outfit photo: items = [], and message_if_not = one or two short, warm sentences to the user that \
say what you see instead and ask for a photo of them wearing their outfit. No blame, no technical words.

If it is: message_if_not = "", and list every clothing item and accessory the person is wearing that is clearly \
visible. For each: type = the closest of the user's wardrobe types (${types.join(", ")}); item_type = a few words \
(e.g. "wide-leg denim bermuda shorts"); colors = 1-2 colour families. ${COLOR_TEXT}; description = one \
sentence with distinguishing details (cut, length, collar, closures, logos, texture) to recognise the exact item. \
Skip jewellery, glasses, and anything that fits none of the types.

Each type is "category/subcategory". ${SUBCATEGORY_RULES}`;
}

/** Step 2, per worn piece: which of the candidate wardrobe photos (sent after this text) is it? */
export function matchItemPrompt(worn: { item_type: string; colors: string[]; description: string }): string {
  return (
    `The person is wearing this item: ${worn.item_type} (${worn.colors.join(", ")}). ${worn.description}\n\n` +
    `Below are photos of items from their wardrobe. Which one is the item they are wearing? Compare shape, ` +
    `length, details and colour; lighting in the outfit photo can shift colours a little. Answer "none" if ` +
    `none of them is clearly the same item.`
  );
}

/** Shown when the photo isn't an outfit photo and Claude gave no message of its own. */
export const NOT_AN_OUTFIT_FALLBACK = "That doesn't look like an outfit photo. Could you send one of you wearing your outfit?";
