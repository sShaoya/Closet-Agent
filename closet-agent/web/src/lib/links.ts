// URLs of the app's pages.

/** /wardrobe?category=…[&subcategory=…] */
export function wardrobeHref(category: string, subcategory?: string): string {
  const q = new URLSearchParams({ category, ...(subcategory ? { subcategory } : {}) });
  return `/wardrobe?${q}`;
}

/** /calendar?month=YYYY-MM[&day=YYYY-MM-DD] */
export function calendarHref(month: string, day?: string): string {
  const q = new URLSearchParams({ month, ...(day ? { day } : {}) });
  return `/calendar?${q}`;
}

/** An outfit's photo, resized to `width` px (served by /api/outfits/:id/photo). */
export function outfitPhotoUrl(outfitId: number, width = 320): string {
  return `/api/outfits/${outfitId}/photo?w=${width}`;
}

/** An outfit's collage (served by /api/outfits/:id/collage). */
export function collageUrl(outfitId: number): string {
  return `/api/outfits/${outfitId}/collage`;
}

/** A photo you sent in the chat, at full size, while its draft is kept (served by /api/drafts/:id/photo). */
export function draftPhotoUrl(draftId: string): string {
  return `/api/drafts/${encodeURIComponent(draftId)}/photo`;
}
