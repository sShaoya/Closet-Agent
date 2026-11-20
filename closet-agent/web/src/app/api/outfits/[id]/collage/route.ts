// GET /api/outfits/:id/collage -> the outfit's collage (JPEG)
import fs from "node:fs/promises";
import { getOutfit } from "@/lib/db/outfits";
import { dataFile } from "@/lib/paths";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const outfit = getOutfit(Number(id));
  if (!outfit?.collagePath) return new Response("Not found", { status: 404 });
  try {
    const body = await fs.readFile(dataFile(outfit.collagePath));
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Collage file missing", { status: 404 });
  }
}
