// GET /api/recommendations/:file -> a recommended outfit's collage (JPEG). Only names saveRecommendationCollage makes.
import { withAuth } from "@/lib/auth";
import { readRecommendation } from "@/lib/storage";

async function handleGET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const body = await readRecommendation((await params).file);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
  });
}

export const GET = withAuth(handleGET);
