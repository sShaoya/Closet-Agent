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
  imagePath: string; // relative to DATA_DIR, e.g. "wardrobe/shoes/x.png"
  category: string;
  subcategory: string;
  tags: Tags;
};

/** Categories -> subcategories, from the folder tree. A category without subfolders has itself as its only subcategory. */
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
export type Period = "week" | "month" | "year";
export type WearRow = { item: Item; count: number; lastWorn: string | null };

// ---------- outfit recommendation ----------

/** Today's forecast where the user lives (lib/weather.ts). Feels-like temperatures, °C. */
export type Weather = { place: string; date: string; feelsLikeLowC: number; feelsLikeHighC: number };

export type OutfitSlot = "outer" | "top" | "bottom" | "dress" | "shoes" | "bag" | "scarf" | "hat";

/** One piece of the planned outfit: what kind of item, how warm, preferred look, and Claude's shortlist (best first). */
export type PlanSlot = {
  slot: OutfitSlot;
  category: string;
  subcategories: string[];
  warmth: { min: number; max: number };
  colors: string[]; // preferred colour families; [] = any
  pattern: "solid" | "patterned" | "any";
  candidate_ids: number[];
};

/** Step 2 of the recommendation (lib/llm/outfitPlan.ts): Claude's plan, before the app picks real items. */
export type OutfitPlan = { occasion: string; style: string; slots: PlanSlot[]; notes: string[] };

// ---------- OOTD (outfit photo) flow ----------

/** One worn piece as the server suggests it: what Claude saw, its suggested match, close alternatives. */
export type SuggestedPiece = {
  detected: { type: string; itemType: string };
  suggestion: ItemSummary | null;
  confidence: string | null;
  alternatives: ItemSummary[]; // same-subcategory items, most similar first (shown first in the picker)
};

/** POST /api/ootd response. */
export type AnalyzeResponse =
  { isOutfit: false; text: string } | { isOutfit: true; text: string; draftId: string; pieces: SuggestedPiece[] };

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
  | { type: "image"; url: string } // yours: your outfit photo (small data URL); Claude's: the outfit collage
  | { type: "review"; review: Review }; // Claude's: the outfit's pieces to confirm before the collage

/** One message as shown on screen: from you or from Claude, its text, and at most one attachment. */
export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  attachment?: Attachment;
  isError?: boolean; // Claude's side: a red error note (not sent to Claude)
};
