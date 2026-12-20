// GET /api/photos/:id?w=480&v=<version> -> the item's photo, resized and cached (see lib/photos.ts).
import { withAuth } from "@/lib/auth";
import { getItem } from "@/lib/db/items";
import { parseId } from "@/lib/ids";
import { resizedPhoto } from "@/lib/photos";
import { photoVersion } from "@/lib/wardrobe";

// A URL with the current version (?v=) always means this exact photo: a replaced photo gets another URL, so the
// browser may keep this one for a year. Without it (or with an old version), 1 day, as before.
const YEAR = "private, max-age=31536000, immutable";
const DAY = "private, max-age=86400";

async function handleGET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const dbId = parseId(id);
  const item = dbId === null ? undefined : await getItem(dbId);
  if (!item) return new Response("Not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const width = Number(query.get("w")) || 480;
  const version = photoVersion(item);
  const cacheControl = version && query.get("v") === version ? YEAR : DAY;
  try {
    const body = await resizedPhoto(item, width);
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/webp", "Cache-Control": cacheControl },
    });
  } catch {
    return new Response("Photo file missing", { status: 404 });
  }
}

export const GET = withAuth(handleGET);
