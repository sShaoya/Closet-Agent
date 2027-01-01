// Types shared across the app (server, browser, or both). Types used by one file only stay in that file.

// ---------- wardrobe ----------

/** Claude's tags for one wardrobe item (written by pipeline/tagger.py). */
export type Tags = {
  category: string;
  subcategory: string;
  item_type: string;
  colors: string[];
  pattern: string;
  warmth: number;
  description: string;
};

export type Item = {
  id: number;
  name: string; // the photo's file name, e.g. "9A1AF35C….png"; its stored photo is wardrobeKey(item)
  checksum: string | null; // SHA-256 of the photo last uploaded by the import; null before its first upload with one
  category: string;
  subcategory: string;
  tags: Tags;
};

/** Clothes the user doesn't want: every part given must match ("no black jeans" = types + colors). */
export type ItemRule = { types?: string[]; colors?: string[]; pattern?: string };

/** One piece the user wants to wear. `name`: in their words ("brown chore jacket"); `words`: what no tag can say
 * ("chore"), looked for in the clothes' names; `item_id`: a piece they already chose in this conversation (then it may have no `name`). */
export type WantedPiece = ItemRule & { name?: string; words?: string[]; item_id?: number };

/** Categories -> subcategories, from taxonomy.json. A category with no subcategories has itself as its only subcategory. */
export type Taxonomy = { category: string; subcategories: string[] }[];

export type SubcategoryGroup = { subcategory: string; items: Item[] };
export type CategoryGroup = { category: string; count: number; subcategories: SubcategoryGroup[] };

/** What the browser needs to show an item (no file paths). */
export type ItemSummary = { id: number; itemType: string; category: string; subcategory: string; photoUrl: string };

/** Everything the item picker shows: GET /api/items. */
export type Catalog = { categories: Taxonomy; items: ItemSummary[] };

// ---------- outfits and wear stats ----------

export type Outfit = { id: number; photoPath: string; collagePath: string | null; wornOn: string; tags: unknown };
/** An outfit with the ids of the wardrobe items worn (in collage order). */
export type OutfitWithItems = Outfit & { itemIds: number[] };

/** One cell of the month grid (lib/calendar.ts). */
export type CalendarDay = { date: string; day: number; isInMonth: boolean };

export type WearStat = { count: number; lastWorn: string | null }; // count = distinct days worn

/** Today's forecast for the outfit recommendation (lib/weather.ts). Feels-like temperatures, °C. */
export type Weather = { place: string; date: string; feelsLikeLowC: number; feelsLikeHighC: number };
export type Period = "week" | "month" | "year";
export type WearRow = { item: Item; count: number; lastWorn: string | null };

// ---------- OOTD (outfit photo) flow ----------

/** One worn piece as the server suggests it: what Claude saw, its suggested match, close alternatives. */
export type SuggestedPiece = {
  detected: { type: string; itemType: string };
  suggestion: ItemSummary | null;
  confidence: string | null;
  alternatives: ItemSummary[]; // the look-alikes: own subcategory first, then the rest of the category, up to 16 (shown first in the picker)
};

/** POST /api/ootd response. */
export type AnalyzeResponse =
  | { isOutfit: false; text: string; draftId: string }
  | { isOutfit: true; text: string; draftId: string; pieces: SuggestedPiece[] };

/** POST /api/ootd/finalize response. */
export type FinalizeResponse =
  { isSaved: false; text: string } | { isSaved: true; text: string; outfitId: number; collageUrl: string };

/** One row of the review card in the chat, as the user edits it. */
export type ReviewRow = {
  key: string;
  detected: { type: string; itemType: string } | null; // null = added by the user
  item: ItemSummary | null;
  isConfirmed: boolean;
  alternatives: ItemSummary[];
};
export type Review = { draftId: string; rows: ReviewRow[]; status: "reviewing" | "saving" | "done" };

// ---------- pieces the user wants to wear ----------

/** One wanted piece: the clothes that match the user's words, and the one they chose. `isFromBefore`: chosen for an
 * earlier outfit in this conversation. */
export type PieceRow = { name: string; options: ItemSummary[]; pickedId: number | null; isFromBefore?: boolean };
/** The pictures to choose from in the chat. `mustNot` goes along to the outfit that starts after the choice. */
export type PieceChoice = { rows: PieceRow[]; mustNot: ItemRule[]; status: "choosing" | "working" | "done" };

// ---------- chat ----------

/** What a message can carry besides its text: a picture, a review card, or clothes to choose from. */
export type Attachment =
  // yours: your photo (small data URL), plus `fullUrl` (its full-size draft) once the server replied;
  // Claude's: the outfit collage
  | { type: "image"; url: string; fullUrl?: string }
  | { type: "review"; review: Review } // Claude's: the outfit's pieces to confirm before the collage
  | { type: "choice"; choice: PieceChoice }; // Claude's: which of your clothes do you want to wear?

/** One message as shown on screen: from you or from Claude, its text, and at most one attachment. */
export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  attachment?: Attachment;
  isError?: boolean; // Claude's side: a red error note (not sent to Claude)
};
