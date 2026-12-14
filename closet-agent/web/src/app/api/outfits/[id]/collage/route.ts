// GET /api/outfits/:id/collage -> the outfit's collage (JPEG)
import { withAuth } from "@/lib/auth";
import { getOutfit } from "@/lib/db/outfits";
import { fileStore } from "@/lib/storage";

async function handleGET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const outfit = await getOutfit(Number(id));
  if (!outfit?.collagePath) return new Response("Not found", { status: 404 });
  const body = await fileStore().get(outfit.collagePath);
  if (!body) return new Response("Collage file missing", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
  });
}

export const GET = withAuth(handleGET);
