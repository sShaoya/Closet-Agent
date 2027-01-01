// POST /api/recommendations  { itemIds, mustNot } -> { text, image? }
// The outfit for today around the pieces the user chose in the chat (image = its collage URL). No image = no outfit, and
// `text` says why. The pieces were found by POST /api/chat; the chat Claude isn't called again.
import { withAuth } from "@/lib/auth";
import { listItems } from "@/lib/db/items";
import { describeLlmError } from "@/lib/llm/client";
import { isRuleList } from "@/lib/llm/recommendTool";
import { recommendOutfit } from "@/lib/recommend";

const MAX_PIECES = 8; // half of the 16 clothes Claude chooses the outfit from

const isIdList = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length > 0 && value.every((id) => Number.isInteger(id));

async function handlePOST(request: Request) {
  const body = (await request.json().catch(() => null)) as { itemIds?: unknown; mustNot?: unknown } | null;
  if (!isIdList(body?.itemIds) || !isRuleList(body.mustNot)) {
    return Response.json({ error: "itemIds and mustNot required" }, { status: 400 });
  }
  const { itemIds, mustNot } = body;
  if (new Set(itemIds).size > MAX_PIECES) {
    return Response.json({ error: `Please choose at most ${MAX_PIECES} pieces.` }, { status: 400 });
  }
  const items = await listItems();
  const mustHave = [...new Set(itemIds)].flatMap((id) => items.find((i) => i.id === id) ?? []);
  if (mustHave.length < new Set(itemIds).size) {
    return Response.json({ error: "That piece isn't in your wardrobe any more." }, { status: 400 });
  }
  try {
    return Response.json(await recommendOutfit({ mustHave, mustNot }));
  } catch (e) {
    const message = describeLlmError(e);
    if (message) return Response.json({ error: message }, { status: 502 });
    throw e;
  }
}

export const POST = withAuth(handlePOST);
