// GET /api/outfits/:id/photo?w=320 -> the outfit's original photo, resized and cached (calendar thumbnails).
import { withAuth } from "@/lib/auth";
import { getOutfit } from "@/lib/db/outfits";
import { parseId } from "@/lib/ids";
import { resizedOutfitPhoto } from "@/lib/photos";

async function handleGET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dbId = parseId(id);
  const outfit = dbId === null ? undefined : await getOutfit(dbId);
  if (!outfit) return new Response("Not found", { status: 404 });
  const width = Number(new URL(request.url).searchParams.get("w")) || 320;
  try {
    const body = await resizedOutfitPhoto(outfit, width);
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Photo file missing", { status: 404 });
  }
}

export const GET = withAuth(handleGET);
