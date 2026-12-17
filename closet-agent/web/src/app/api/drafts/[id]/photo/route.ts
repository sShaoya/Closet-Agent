// GET /api/drafts/:id/photo -> a photo you sent in the chat, at full size (up to 1568 px), for 24 hours after
// sending; then a small "This photo has expired" page (410). The chat's photo bubble links here (new tab).
import { withAuth } from "@/lib/auth";
import { loadDraft } from "@/lib/storage";

const EXPIRED_PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Photo expired</title></head>
<body style="font-family: system-ui, sans-serif; margin: 2rem; line-height: 1.6">
<p>This photo has expired. Photos you send can be opened for 24 hours.</p>
</body>
</html>`;

async function handleGET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const draft = await loadDraft(id); // undefined when unknown, older than 24 h, or not a draft id
  if (!draft) return new Response(EXPIRED_PAGE, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } });
  return new Response(new Uint8Array(draft.photo), {
    // no-store: a cached copy would keep opening after the 24 hours
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  });
}

export const GET = withAuth(handleGET);
