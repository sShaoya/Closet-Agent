import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { askJson, claude, describeLlmError, imageBlock, LlmReplyError, parseJsonReply, replyText, tokensUsed } from "@/lib/llm/client";
import type { JsonSchema } from "@/lib/llm/validate";

const schema: JsonSchema = { type: "object", required: ["x"], properties: { x: { type: "integer" } } };
const reply = (text: string, stop_reason: "end_turn" | "refusal" | "max_tokens" = "end_turn") =>
  ({ content: [{ type: "text", text, citations: null }], stop_reason }) as Parameters<typeof parseJsonReply>[0];

describe("replyText", () => {
  it("joins text blocks and skips others", () => {
    const r = {
      content: [
        { type: "thinking", thinking: "hm", signature: "" },
        { type: "text", text: "a", citations: null },
        { type: "text", text: "b", citations: null },
      ],
    };
    expect(replyText(r as Parameters<typeof replyText>[0])).toBe("ab");
  });
});

describe("parseJsonReply", () => {
  it("returns checked data", () => {
    expect(parseJsonReply(reply('{"x": 3}'), schema)).toEqual({ x: 3 });
  });
  it("throws a readable error for a refusal, a cut-off reply, bad JSON, or the wrong shape", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => parseJsonReply(reply("", "refusal"), schema)).toThrow(/declined/);
    expect(() => parseJsonReply(reply('{"x":', "max_tokens"), schema)).toThrow(/cut off/);
    expect(() => parseJsonReply(reply("not json"), schema)).toThrow(LlmReplyError);
    expect(() => parseJsonReply(reply('{"x": "3"}'), schema)).toThrow(/unexpected shape/);
  });
});

describe("imageBlock", () => {
  it("base64-encodes the photo", () => {
    expect(imageBlock(Buffer.from("hi"), "image/jpeg")).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "aGk=" },
    });
  });
});

describe("describeLlmError", () => {
  it("explains reply and connection errors, ignores others", () => {
    expect(describeLlmError(new LlmReplyError("bad reply"))).toBe("bad reply");
    expect(describeLlmError(new Anthropic.APIConnectionError({ message: "x" }))).toMatch(/internet connection/);
    expect(describeLlmError(new Error("other"))).toBeUndefined();
  });
});

describe("tokensUsed", () => {
  it("adds up the input and output tokens of every askJson call (the outfit eval's cost per photo)", async () => {
    process.env.ANTHROPIC_API_KEY ??= "test-key"; // no request is sent: create() is faked below
    const usage = (input_tokens: number, output_tokens: number) =>
      ({ content: [{ type: "text", text: '{"x": 1}', citations: null }], stop_reason: "end_turn", usage: { input_tokens, output_tokens } });
    const create = vi.spyOn(claude().beta.messages, "create");
    create.mockResolvedValueOnce(usage(100, 10) as never).mockResolvedValueOnce(usage(50, 5) as never);
    const before = { ...tokensUsed };
    await askJson([], schema, "low");
    await askJson([], schema, "low");
    expect([tokensUsed.input - before.input, tokensUsed.output - before.output]).toEqual([150, 15]);
    create.mockRestore();
  });
});
