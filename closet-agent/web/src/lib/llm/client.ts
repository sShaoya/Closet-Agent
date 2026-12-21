// The one place that talks to the Claude API. Everything else calls the functions in lib/llm/.
import Anthropic from "@anthropic-ai/sdk";
import type { BetaContentBlockParam, BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { schemaErrors, type JsonSchema } from "@/lib/llm/validate";

export const CHAT_MODEL = process.env.CHAT_MODEL ?? "claude-opus-5-5";
export const OOTD_MODEL = process.env.OOTD_MODEL ?? CHAT_MODEL;
export const FALLBACK_BETA = "server-side-fallback-2026-07-01"; // if the model declines, the API retries on a fallback model

let client: Anthropic | null = null;
/** The API client, created on first use (reads ANTHROPIC_API_KEY from the environment). */
export const claude = () => (client ??= new Anthropic());

/** Thrown when Claude's reply can't be used (refused, not JSON, or the wrong shape). */
export class LlmReplyError extends Error {}

/** All text blocks of a reply, joined. */
export function replyText(response: Pick<BetaMessage, "content">): string {
  return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

/** Turn a structured-output reply into checked data, or throw LlmReplyError with a message fit to show. */
export function parseJsonReply<T>(response: Pick<BetaMessage, "content" | "stop_reason">, schema: JsonSchema): T {
  if (response.stop_reason === "refusal") throw new LlmReplyError("Claude declined to process this photo.");
  if (response.stop_reason === "max_tokens") throw new LlmReplyError("Claude's answer was cut off. Please try again.");
  let data: unknown;
  try {
    data = JSON.parse(replyText(response));
  } catch {
    throw new LlmReplyError("Claude sent an answer I couldn't read. Please try again.");
  }
  const errors = schemaErrors(data, schema);
  if (errors.length) {
    console.error("LLM reply failed schema check:", errors.slice(0, 5));
    throw new LlmReplyError("Claude sent an answer in an unexpected shape. Please try again.");
  }
  return data as T;
}

/** Tokens used by all askJson calls since the process started. Read by the outfit eval for the cost per photo. */
export const tokensUsed = { input: 0, output: 0 };

/** Ask for JSON matching `schema` (structured outputs), checked against the same schema before it's returned. */
export async function askJson<T>(
  content: BetaContentBlockParam[],
  schema: JsonSchema,
  effort: "low" | "medium" | "high",
): Promise<T> {
  const response = await claude().beta.messages.create({
    model: OOTD_MODEL,
    max_tokens: 16000,
    messages: [{ role: "user", content }],
    output_config: { effort, format: { type: "json_schema", schema: schema as Record<string, unknown> } },
    betas: [FALLBACK_BETA],
    fallbacks: "default",
  });
  tokensUsed.input += response.usage?.input_tokens ?? 0;
  tokensUsed.output += response.usage?.output_tokens ?? 0;
  return parseJsonReply<T>(response, schema);
}

/** An image content block from an encoded photo. */
export function imageBlock(buf: Buffer, mediaType: "image/jpeg" | "image/webp"): BetaContentBlockParam {
  return { type: "image", source: { type: "base64", media_type: mediaType, data: buf.toString("base64") } };
}

/** A message for the user if `e` is a Claude API problem; undefined for any other error. */
export function describeLlmError(e: unknown): string | undefined {
  if (e instanceof LlmReplyError) return e.message;
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the Claude API. Check your internet connection.";
  if (e instanceof Anthropic.APIError) return `Claude API error (${e.status ?? "network"}): ${e.message}`;
  return undefined;
}
