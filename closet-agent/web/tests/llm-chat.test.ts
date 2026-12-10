// The chat agent (lib/llm/chat.ts) with its recommend_outfit tool. Claude and the recommendation are faked: no API
// calls, no cost.
import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@/lib/llm/client", async (original) => ({
  ...(await original<object>()),
  claude: () => ({ beta: { messages: { create } } }),
}));
vi.mock("@/lib/recommend", () => ({ recommendOutfit: vi.fn() }));

const { chat } = await import("@/lib/llm/chat");
const { CHAT_SYSTEM_PROMPT } = await import("@/lib/llm/prompts/chat");
const { recommendOutfit } = await import("@/lib/recommend");
const recommend = vi.mocked(recommendOutfit);

const ASK = [{ role: "user" as const, content: "what should I wear today?" }];
const OUTFIT_TEXT = "Today in Vancouver it feels like 3 to 9 °C.\n\nCosy.\n\n- grey sweater";

beforeEach(() => {
  create.mockReset();
  recommend.mockReset();
});

describe("chat", () => {
  it("answers a plain message with one Claude call and no image", async () => {
    create.mockResolvedValueOnce({ content: [{ type: "text", text: "Open Stats." }], stop_reason: "end_turn" });
    const result = await chat([{ role: "user", content: "where are my stats?" }]);
    expect(result.text).toBe("Open Stats.");
    expect(result).not.toHaveProperty("image");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("offers the recommend_outfit tool to Claude", async () => {
    create.mockResolvedValueOnce({ content: [{ type: "text", text: "Hi!" }], stop_reason: "end_turn" });
    await chat([{ role: "user", content: "hi" }]);
    expect(create.mock.calls[0][0].tools.map((t: { name: string }) => t.name)).toEqual(["recommend_outfit"]);
  });

  it("runs recommend_outfit and ends the turn with its text, without another Claude call", async () => {
    const toolUse = { type: "tool_use", id: "tu_1", name: "recommend_outfit", input: {} };
    create.mockResolvedValueOnce({ content: [toolUse], stop_reason: "tool_use" });
    recommend.mockResolvedValueOnce({ text: OUTFIT_TEXT, image: "/api/recommendations/2026-12-09-0123abcd.jpg" });

    const result = await chat(ASK);

    expect(create).toHaveBeenCalledTimes(1);
    expect(recommend).toHaveBeenCalledTimes(1);
    expect(result.text).toBe(OUTFIT_TEXT);
    expect(result.image).toBe("/api/recommendations/2026-12-09-0123abcd.jpg");
    // A valid conversation for next turn: user → assistant tool_use → user tool_result → assistant text.
    expect(result.messages.slice(1)).toEqual([
      { role: "assistant", content: [toolUse] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "tu_1", content: OUTFIT_TEXT }] },
      { role: "assistant", content: OUTFIT_TEXT },
    ]);
  });

  it("recommends only once when Claude asks for the tool twice in one reply (at most 3 Claude calls)", async () => {
    const twice = [
      { type: "tool_use", id: "tu_a", name: "recommend_outfit", input: {} },
      { type: "tool_use", id: "tu_b", name: "recommend_outfit", input: {} },
    ];
    create.mockResolvedValueOnce({ content: twice, stop_reason: "tool_use" });
    recommend.mockResolvedValue({ text: OUTFIT_TEXT });

    const result = await chat(ASK);

    expect(recommend).toHaveBeenCalledTimes(1);
    // Every tool_use still gets its tool_result, or the API rejects the conversation next turn.
    expect(result.messages[2]).toEqual({
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "tu_a", content: OUTFIT_TEXT },
        { type: "tool_result", tool_use_id: "tu_b", content: OUTFIT_TEXT },
      ],
    });
  });

  it("returns the tool's text with no image when no outfit was chosen", async () => {
    create.mockResolvedValueOnce({
      content: [{ type: "tool_use", id: "tu_2", name: "recommend_outfit", input: {} }],
      stop_reason: "tool_use",
    });
    recommend.mockResolvedValueOnce({ text: "I couldn't get today's weather." });
    const result = await chat(ASK);
    expect(result.text).toBe("I couldn't get today's weather.");
    expect(result).not.toHaveProperty("image");
  });
});

describe("CHAT_SYSTEM_PROMPT", () => {
  it("puts outfit suggestions for today in scope, through the tool, and only for today", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("recommend_outfit");
    expect(CHAT_SYSTEM_PROMPT).toContain("only suggest an outfit for today");
  });
});
