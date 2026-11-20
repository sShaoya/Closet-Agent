// The chat agent: Claude, with room for tools over the wardrobe.
// Add a feature = add a tool definition to tools() and a case in runTool(); the loop below already handles tool calls.
import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { CHAT_MODEL, claude, FALLBACK_BETA, replyText } from "@/lib/llm/client";
import { CHAT_SYSTEM_PROMPT } from "@/lib/llm/prompts/chat";

const MAX_TOOL_ROUNDS = 5;

function tools(): BetaTool[] {
  return []; // no tools yet
}

function runTool(name: string, input: Record<string, unknown>): unknown {
  void input;
  return { error: `unknown tool ${name}` };
}

/** Run one user turn. `messages` is the full API conversation ending with the user's message.
 * Returns the reply text and the updated conversation (to send back next turn). */
export async function chat(messages: BetaMessageParam[]) {
  const convo = [...messages];
  const toolDefs = tools();
  let text = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await claude().beta.messages.create({
      model: CHAT_MODEL,
      max_tokens: 16000,
      system: CHAT_SYSTEM_PROMPT,
      ...(toolDefs.length ? { tools: toolDefs } : {}),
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
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const result = runTool(block.name, block.input as Record<string, unknown>);
      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(result),
        is_error: typeof result === "object" && result !== null && "error" in result,
      });
    }
    convo.push({ role: "user", content: results });
  }
  return { text, messages: convo };
}
