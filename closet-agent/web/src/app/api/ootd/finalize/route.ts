// POST /api/ootd/finalize  { draftId, itemIds: number[], date: "YYYY-MM-DD" } -> FinalizeResponse
//   { isSaved: true, text, outfitId, collageUrl }  collage of the confirmed items; outfit saved
//   { isSaved: false, text }                       draft expired / nothing picked
import { withAuth } from "@/lib/auth";
import { localDate } from "@/lib/dates";
import { collageUrl } from "@/lib/links";
import { finalizeOotd } from "@/lib/ootd";
import type { FinalizeResponse } from "@/lib/types";

async function handlePOST(request: Request) {
  const { draftId, itemIds, date } = (await request.json()) as { draftId?: string; itemIds?: unknown; date?: string };
  if (typeof draftId !== "string" || !Array.isArray(itemIds) || !itemIds.every((x) => Number.isInteger(x))) {
    return Response.json({ error: "draftId and itemIds required" }, { status: 400 });
  }
  const wornOn = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : localDate();
  const r = await finalizeOotd(draftId, itemIds as number[], wornOn);
  if (!r.isSaved) return Response.json({ isSaved: false, text: r.message } satisfies FinalizeResponse);
  const n = r.items.length;
  const text = [
    `Saved your outfit for ${wornOn} with **${n}** piece${n > 1 ? "s" : ""}:`,
    ...r.items.map((i) => `- ${i.tags.item_type}`),
  ].join("\n");
  return Response.json({
    isSaved: true,
    text,
    outfitId: r.outfitId,
    collageUrl: collageUrl(r.outfitId),
  } satisfies FinalizeResponse);
}

export const POST = withAuth(handlePOST);
