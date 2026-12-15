// GET /api/photos/:id?w=480 -> the item's photo, resized and cached (see lib/photos.ts).
import { withAuth } from "@/lib/auth";
import { getItem } from "@/lib/db/items";
import { parseId } from "@/lib/ids";
import { resizedPhoto } from "@/lib/photos";

async function handleGET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dbId = parseId(id);
  const item = dbId === null ? undefined : await getItem(dbId);
  if (!item) return new Response("Not found", { status: 404 });
  const width = Number(new URL(request.url).searchParams.get("w")) || 480;
  try {
    const body = await resizedPhoto(item, width);
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Photo file missing", { status: 404 });
  }
}

export const GET = withAuth(handleGET);
