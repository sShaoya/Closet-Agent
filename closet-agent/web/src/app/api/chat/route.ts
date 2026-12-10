// POST /api/chat  { messages } -> { text, messages, image? }  (image = a recommended outfit's collage URL)
// The browser keeps the conversation and sends it back each turn (no server-side session to lose).
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { chat } from "@/lib/llm/chat";
import { describeLlmError } from "@/lib/llm/client";

export async function POST(request: Request) {
  const { messages } = (await request.json()) as { messages: BetaMessageParam[] };
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "messages required" }, { status: 400 });
  }
  try {
    return Response.json(await chat(messages));
  } catch (e) {
    const message = describeLlmError(e);
    if (message) return Response.json({ error: message }, { status: 502 });
    throw e;
  }
}
