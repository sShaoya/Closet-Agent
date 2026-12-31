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
  alternatives: ItemSummary[]; // the look-alikes: own subcategory (up to 16), then the rest of the category up to 12 (shown first in the picker)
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

// ---------- chat ----------

/** What a message can carry besides its text: a picture, or a review card. */
export type Attachment =
  // yours: your photo (small data URL), plus `fullUrl` (its full-size draft) once the server replied;
  // Claude's: the outfit collage
  { type: "image"; url: string; fullUrl?: string } | { type: "review"; review: Review }; // Claude's: the outfit's pieces to confirm before the collage

/** One message as shown on screen: from you or from Claude, its text, and at most one attachment. */
export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  attachment?: Attachment;
  isError?: boolean; // Claude's side: a red error note (not sent to Claude)
};
