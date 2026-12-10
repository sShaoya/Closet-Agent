// The chat agent: Claude, with tools over the wardrobe.
// Add a feature = add a tool definition to tools() and a case in runTool(); the loop below already handles tool calls.
import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { CHAT_MODEL, claude, FALLBACK_BETA, replyText } from "@/lib/llm/client";
import { CHAT_SYSTEM_PROMPT } from "@/lib/llm/prompts/chat";
import { recommendOutfit } from "@/lib/recommend";

const MAX_TOOL_ROUNDS = 5;

function tools(): BetaTool[] {
  return [
    {
      name: "recommend_outfit",
      description:
        "Suggest one complete outfit for today from the user's wardrobe, for today's weather in Vancouver, leaving out " +
        "what they wore in the last 3 days. Use it when they ask what to wear today. Takes no input.",
      input_schema: { type: "object", properties: {} },
    },
  ];
}

/** A tool's answer. `endsTurn` = show `text` as the reply as is, without another Claude call. */
type ToolResult = { text: string; image?: string; endsTurn?: boolean; isError?: boolean };

async function runTool(name: string): Promise<ToolResult> {
  if (name === "recommend_outfit") return { ...(await recommendOutfit()), endsTurn: true };
  return { text: `unknown tool ${name}`, isError: true };
}

/** Run one user turn. `messages` is the full API conversation ending with the user's message.
 * Returns the reply text, the updated conversation (to send back next turn) and, for a recommended outfit, the
 * collage URL. */
export async function chat(
  messages: BetaMessageParam[],
): Promise<{ text: string; messages: BetaMessageParam[]; image?: string }> {
  const convo = [...messages];
  const toolDefs = tools();
  let text = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await claude().beta.messages.create({
      model: CHAT_MODEL,
      max_tokens: 16000,
      system: CHAT_SYSTEM_PROMPT,
      tools: toolDefs,
      messages: convo,
      output_config: { effort: "low" }, // simple chat: fast and cheap
      betas: [FALLBACK_BETA],
      fallbacks: "default",
    });
    convo.push({ role: "assistant", content: response.content }); // keep every block, incl. thinking
    text = replyText(response).trim();

    if (response.stop_reason === "refusal") return { text: "Sorry, I can't help with that one.", messages: convo };
    if (response.stop_reason !== "tool_use") break;

    const results: BetaToolResultBlockParam[] = [];
    let final: ToolResult | undefined;
    const ran = new Map<string, ToolResult>(); // a tool asked for twice in one reply runs once (bounds Claude calls)
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const result = ran.get(block.name) ?? (await runTool(block.name));
      ran.set(block.name, result);
      if (result.endsTurn) final = result;
      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: result.text,
        ...(result.isError ? { is_error: true } : {}),
      });
    }
    convo.push({ role: "user", content: results });
    if (final) {
      // The tool's text is the reply: close the turn with it, so the conversation stays valid for next turn.
      convo.push({ role: "assistant", content: final.text });
      return { text: final.text, messages: convo, ...(final.image ? { image: final.image } : {}) };
    }
  }
  return { text, messages: convo };
}
