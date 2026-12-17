import { describe, expect, it } from "vitest";
import { wardrobeHref } from "@/lib/links";

describe("wardrobeHref", () => {
  it("links to a category or a subcategory", () => {
    expect(wardrobeHref("shoes")).toBe("/wardrobe?category=shoes");
    expect(wardrobeHref("upper_body", "t-shirt")).toBe("/wardrobe?category=upper_body&subcategory=t-shirt");
  });
  it("encodes special characters", () => {
    expect(wardrobeHref("a&b", "c d")).toBe("/wardrobe?category=a%26b&subcategory=c+d");
  });
});

describe("calendar and outfit links", async () => {
  const { calendarHref, collageUrl, outfitPhotoUrl } = await import("@/lib/links");
  it("builds calendar, outfit photo and collage URLs", () => {
    expect(calendarHref("2026-11")).toBe("/calendar?month=2026-11");
    expect(calendarHref("2026-11", "2026-11-14")).toBe("/calendar?month=2026-11&day=2026-11-14");
    expect(outfitPhotoUrl(3)).toBe("/api/outfits/3/photo?w=320");
    expect(outfitPhotoUrl(3, 160)).toBe("/api/outfits/3/photo?w=160");
    expect(collageUrl(3)).toBe("/api/outfits/3/collage");
  });
});

describe("draftPhotoUrl", async () => {
  const { draftPhotoUrl } = await import("@/lib/links");
  it("links to a sent photo's draft", () => {
    expect(draftPhotoUrl("abc12345-0f")).toBe("/api/drafts/abc12345-0f/photo");
  });
});
