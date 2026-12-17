// POST /api/ootd  { image: <base64> } -> AnalyzeResponse — step 1 of an outfit: analyze the photo
//   { isOutfit: false, text, draftId }         not an outfit photo (kind message); kept 24 h so it opens
//   { isOutfit: true, text, draftId, pieces }  worn pieces with suggested wardrobe matches, for the user to review
// Step 2 (after the user confirms) is POST /api/ootd/finalize.
import { withAuth } from "@/lib/auth";
import { describeLlmError } from "@/lib/llm/client";
import { analyzeOotd } from "@/lib/ootd";
import type { AnalyzeResponse } from "@/lib/types";

const MAX_BYTES = 12 * 1024 * 1024;

async function handlePOST(request: Request) {
  const { image } = (await request.json()) as { image?: string };
  if (!image) return Response.json({ error: "image required" }, { status: 400 });
  const upload = Buffer.from(image, "base64");
  if (upload.length > MAX_BYTES) return Response.json({ error: "Photo is too large (max 12 MB)." }, { status: 413 });

  try {
    const r = await analyzeOotd(upload);
    if (!r.isOutfit) return Response.json({ isOutfit: false, text: r.message, draftId: r.draftId } satisfies AnalyzeResponse);
    const n = r.pieces.length;
    const found = r.pieces.filter((x) => x.suggestion).length;
    const text = n
      ? `I spotted **${n}** piece${n > 1 ? "s" : ""} and found ${found} in your wardrobe. ` +
        `Please check each one: confirm, change, remove, or add anything I missed. Then I'll make the collage.`
      : "I couldn't make out any pieces. Add the items you're wearing below, then I'll make the collage.";
    return Response.json({ isOutfit: true, text, draftId: r.draftId, pieces: r.pieces } satisfies AnalyzeResponse);
  } catch (e) {
    const message = describeLlmError(e);
    if (message) return Response.json({ error: message }, { status: 502 });
    if (e instanceof Error && /unsupported image|Input buffer/i.test(e.message)) {
      return Response.json({ error: "I couldn't open that image. Try a JPEG or PNG photo." }, { status: 400 });
    }
    throw e;
  }
}

export const POST = withAuth(handlePOST);
