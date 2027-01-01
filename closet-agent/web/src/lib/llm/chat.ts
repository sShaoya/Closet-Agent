// The chat agent: Claude, with tools over the wardrobe.
// Add a feature = add a tool definition to TOOLS and a case in runTool(); the loop below already handles tool calls.
import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { CHAT_MODEL, claude, FALLBACK_BETA, replyText } from "@/lib/llm/client";
import { CHAT_SYSTEM_PROMPT } from "@/lib/llm/prompts/chat";
import { listItems } from "@/lib/db/items";
import { offerPieces } from "@/lib/findPieces";
import { orList } from "@/lib/itemRules";
import { namesPieces, readRecommendInputs, RECOMMEND_TOOL } from "@/lib/llm/recommendTool";
import { recommendOutfit } from "@/lib/recommend";
import type { PieceChoice } from "@/lib/types";

const MAX_TOOL_ROUNDS = 5;

const TOOLS: BetaTool[] = [RECOMMEND_TOOL];

/** A tool's answer. `endsTurn` = show `text` as the reply as is, without another Claude call. */
type ToolResult = { text: string; image?: string; choice?: PieceChoice; endsTurn?: boolean; isError?: boolean };

const UNCLEAR_RULES = "I couldn't work out what you don't want to wear. Please say it again in other words.";
const UNCLEAR_PIECES = "I couldn't work out which clothes you mean. Please say it again in other words.";

/** Run one tool with the inputs of all its calls in one reply. */
async function runTool(name: string, inputs: unknown[]): Promise<ToolResult> {
  if (name === RECOMMEND_TOOL.name) return { ...(await recommend(inputs)), endsTurn: true };
  return { text: `unknown tool ${name}`, isError: true };
}

/** The outfit without what the user doesn't want. A rule the code can't apply stops here: it is never ignored quietly.
 * If the user named pieces they want to wear, the answer is the matching clothes to choose from, and no outfit yet: the
 * browser asks for it once the pieces are chosen (POST /api/recommendations). */
async function recommend(inputs: unknown[]): Promise<ToolResult> {
  const read = readRecommendInputs(inputs);
  if (!read) return { text: namesPieces(inputs) ? UNCLEAR_PIECES : UNCLEAR_RULES };
  if (read.noTag.length) {
    const words = orList(read.noTag.map((w) => `"${w}"`));
    return {
      text: `I have no tag for ${words}, so I can't leave ${read.noTag.length > 1 ? "them" : "it"} out. I can leave out a type, a color or a pattern.`,
    };
  }
  if (read.mustHave.length) return offerPieces(read.mustHave, await listItems(), read.mustNot);
  return recommendOutfit({ mustNot: read.mustNot });
}

/** One Claude call of the chat, with the app's tools. (Also used by scripts/rules-eval.mts.) */
export const askChat = (messages: BetaMessageParam[]) =>
  claude().beta.messages.create({
    model: CHAT_MODEL,
    max_tokens: 16000,
    system: CHAT_SYSTEM_PROMPT,
    tools: TOOLS,
    messages,
    output_config: { effort: "low" }, // simple chat: fast and cheap
    betas: [FALLBACK_BETA],
    fallbacks: "default",
  });

/** Run one user turn. `messages` is the full API conversation ending with the user's message.
 * Returns the reply text, the updated conversation (to send back next turn) and, for a recommended outfit, the
 * collage URL, or the clothes to choose from when the user named pieces they want to wear. */
export async function chat(
  messages: BetaMessageParam[],
): Promise<{ text: string; messages: BetaMessageParam[]; image?: string; choice?: PieceChoice }> {
  const convo = [...messages];
  let text = "";

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await askChat(convo);
    convo.push({ role: "assistant", content: response.content }); // keep every block, incl. thinking
    text = replyText(response).trim();

    if (response.stop_reason === "refusal") return { text: "Sorry, I can't help with that one.", messages: convo };
    if (response.stop_reason !== "tool_use") break;

    const results: BetaToolResultBlockParam[] = [];
    let final: ToolResult | undefined;
    const ran = new Map<string, ToolResult>(); // a tool asked for twice in one reply runs once (bounds Claude calls)
    const calls = response.content.filter((block) => block.type === "tool_use");
    for (const block of calls) {
      const inputs = calls.filter((c) => c.name === block.name).map((c) => c.input);
      const result = ran.get(block.name) ?? (await runTool(block.name, inputs));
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
      return {
        text: final.text,
        messages: convo,
        ...(final.image ? { image: final.image } : {}),
        ...(final.choice ? { choice: final.choice } : {}),
      };
    }
  }
  return { text, messages: convo };
}
