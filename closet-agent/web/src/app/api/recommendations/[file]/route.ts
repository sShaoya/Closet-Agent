// GET /api/recommendations/:file -> a recommended outfit's collage (JPEG). Only names saveRecommendationCollage makes.
import fs from "node:fs/promises";
import { recommendationFile } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const file = recommendationFile((await params).file);
  if (!file) return new Response("Not found", { status: 404 });
  try {
    const body = await fs.readFile(file);
    return new Response(new Uint8Array(body), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Collage file missing", { status: 404 });
  }
}
