// The chat agent (lib/llm/chat.ts) with its recommend_outfit tool. Claude and the recommendation are faked: no API
// calls, no cost.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "./helpers/tempData";

const create = vi.fn();
vi.mock("@/lib/llm/client", async (original) => ({
  ...(await original<object>()),
  claude: () => ({ beta: { messages: { create } } }),
}));
vi.mock("@/lib/recommend", () => ({ recommendOutfit: vi.fn() }));
vi.mock("@/lib/db/items", () => ({ listItems: vi.fn() }));

const { chat } = await import("@/lib/llm/chat");
const { CHAT_SYSTEM_PROMPT } = await import("@/lib/llm/prompts/chat");
const { recommendOutfit } = await import("@/lib/recommend");
const { listItems } = await import("@/lib/db/items");
const recommend = vi.mocked(recommendOutfit);

const ASK = [{ role: "user" as const, content: "what should I wear today?" }];
const OUTFIT_TEXT = "Today in Vancouver it feels like 3 to 9 °C.\n\nCosy.\n\n- grey sweater";

beforeEach(() => {
  create.mockReset();
  recommend.mockReset();
  vi.mocked(listItems).mockReset();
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
    const toolUse = {
      type: "tool_use",
      id: "tu_1",
      name: "recommend_outfit",
      input: { must_have: [], must_not: [], no_tag: [] },
    };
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
      { type: "tool_use", id: "tu_a", name: "recommend_outfit", input: { must_have: [], must_not: [], no_tag: [] } },
      { type: "tool_use", id: "tu_b", name: "recommend_outfit", input: { must_have: [], must_not: [], no_tag: [] } },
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
      content: [{ type: "tool_use", id: "tu_2", name: "recommend_outfit", input: { must_have: [], must_not: [], no_tag: [] } }],
      stop_reason: "tool_use",
    });
    recommend.mockResolvedValueOnce({ text: "I couldn't get today's weather." });
    const result = await chat(ASK);
    expect(result.text).toBe("I couldn't get today's weather.");
    expect(result).not.toHaveProperty("image");
  });
});

describe("what the user doesn't want", () => {
  const TRY_AGAIN = "I couldn't work out what you don't want to wear. Please say it again in other words.";
  /** One chat turn in which Claude calls recommend_outfit once per input. */
  async function turn(...inputs: unknown[]) {
    const content = inputs.map((input, i) => ({ type: "tool_use", id: `tu_${i}`, name: "recommend_outfit", input }));
    create.mockResolvedValueOnce({ content, stop_reason: "tool_use" });
    recommend.mockResolvedValue({ text: OUTFIT_TEXT });
    return chat(ASK);
  }

  it("passes the rules on", async () => {
    const mustNot = [{ types: ["jeans"], colors: ["black"] }, { pattern: "patterned" }];
    await turn({ must_have: [], must_not: mustNot, no_tag: [] });
    expect(recommend).toHaveBeenCalledWith({ mustNot });
  });

  it("joins the rules when Claude calls the tool twice in one reply", async () => {
    const jeans = { types: ["jeans"] };
    const result = await turn(
      { must_have: [], must_not: [jeans], no_tag: [] },
      { must_have: [], must_not: [{ colors: ["black"] }, jeans], no_tag: [] },
    );
    expect(recommend).toHaveBeenCalledTimes(1);
    expect(recommend).toHaveBeenCalledWith({ mustNot: [jeans, { colors: ["black"] }] });
    expect(result.messages[2].content).toHaveLength(2); // every tool_use gets its tool_result
  });

  it("stops at a word that has no tag, even next to a rule that works", async () => {
    const result = await turn({ must_have: [], must_not: [{ types: ["jeans"] }], no_tag: ["leather"] });
    expect(result.text).toBe(
      'I have no tag for "leather", so I can\'t leave it out. I can leave out a type, a color or a pattern.',
    );
    expect(result).not.toHaveProperty("image");
    expect(recommend).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["no fields at all", {}],
    ["no must_not", { must_have: [], no_tag: [] }],
    ["no must_have", { must_not: [{ types: ["jeans"] }], no_tag: [] }],
    ["no no_tag", { must_have: [], must_not: [{ types: ["jeans"] }] }],
    ["an empty rule", { must_have: [], must_not: [{}], no_tag: [] }],
    ["a rule with only empty lists", { must_have: [], must_not: [{ types: [], colors: [] }], no_tag: [] }],
    ["a type that doesn't exist", { must_have: [], must_not: [{ types: ["spacesuit"] }], no_tag: [] }],
    ["an unknown field", { must_have: [], must_not: [], no_tag: [], rules: [{ types: ["jeans"] }] }],
    ["the wrong shape", { must_have: [], must_not: "jeans", no_tag: [] }],
  ])("asks the user to say it again for %s", async (_, input) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await turn(input);
    expect(result.text).toBe(TRY_AGAIN);
    expect(recommend).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("what the user wants to wear", () => {
  const chore = makeItem(1, "upper_body", "jacket", { colors: ["brown"], item_type: "chore jacket" });
  const field = makeItem(2, "upper_body", "jacket", { colors: ["brown"], item_type: "field jacket" });
  const brownJacket = { name: "brown jacket", types: ["jacket"], colors: ["brown"] };
  async function turn(...inputs: unknown[]) {
    const content = inputs.map((input, i) => ({ type: "tool_use", id: `tu_${i}`, name: "recommend_outfit", input }));
    create.mockResolvedValueOnce({ content, stop_reason: "tool_use" });
    vi.mocked(listItems).mockResolvedValue([chore, field]);
    return chat(ASK);
  }

  it("answers with the matching clothes and the rules, and starts no outfit yet", async () => {
    const mustNot = [{ colors: ["black"] }];
    const result = await turn({ must_have: [brownJacket], must_not: mustNot, no_tag: [] });
    expect(result.text).toBe("Which one?");
    expect(result.choice?.rows[0].options.map((o) => o.id)).toEqual([1, 2]);
    expect(result.choice?.mustNot).toEqual(mustNot);
    expect(result.messages.at(-1)).toEqual({ role: "assistant", content: "Which one?" });
    expect(recommend).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("has already chosen a piece that Claude names by its number from the conversation", async () => {
    const result = await turn({ must_have: [{ name: "chore jacket", item_id: 1 }], must_not: [], no_tag: [] });
    expect(result.choice?.rows[0].pickedId).toBe(1);
  });

  it("accepts the number without a name (Haiku 5.5 sent this), and shows the piece's own name", async () => {
    const result = await turn({ must_have: [{ item_id: 1 }], must_not: [], no_tag: [] });
    expect(result.text).toBe("I found your chore jacket.");
    expect(result.choice?.rows[0]).toMatchObject({ name: "chore jacket", pickedId: 1 });
    const gone = await turn({ must_have: [{ item_id: 99 }], must_not: [], no_tag: [] });
    expect(gone.text).toBe("I couldn't find that piece. Can you describe it in other words?");
  });

  it("says what it couldn't find, with no pictures: no such piece, or a number that doesn't exist", async () => {
    const boots = { name: "purple boots", types: ["boots"], colors: ["purple"] };
    for (const missing of [boots, { name: "purple boots", item_id: 99 }]) {
      const result = await turn({ must_have: [brownJacket, missing], must_not: [], no_tag: [] });
      expect(result.text).toBe("I couldn't find purple boots. Can you describe it in other words?");
      expect(result).not.toHaveProperty("choice");
    }
  });

  it("joins the pieces of two calls in one reply, each once", async () => {
    const input = { must_have: [brownJacket], must_not: [], no_tag: [] };
    const result = await turn(input, { ...input, must_have: [brownJacket, { name: "chore jacket", item_id: 1 }] });
    expect(result.choice?.rows.map((r) => r.name)).toEqual(["brown jacket", "chore jacket"]);
  });

  it("stops at a word with no tag that the user doesn't want, before it offers pieces", async () => {
    const result = await turn({ must_have: [brownJacket], must_not: [], no_tag: ["leather"] });
    expect(result.text).toContain('I have no tag for "leather"');
    expect(result).not.toHaveProperty("choice");
  });

  it.each([
    ["only a name", { name: "jacket" }],
    ["only empty lists", { name: "jacket", types: [], words: [] }],
    ["tags but no name", { types: ["jacket"] }],
    ["only blank words", { name: "jacket", words: [" "] }],
    ["a type that doesn't exist", { name: "suit", types: ["spacesuit"] }],
  ])("asks the user to say it again for a piece with %s", async (_, piece) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await turn({ must_have: [piece], must_not: [], no_tag: [] });
    expect(result.text).toBe("I couldn't work out which clothes you mean. Please say it again in other words.");
    expect(result).not.toHaveProperty("choice");
  });
});

describe("CHAT_SYSTEM_PROMPT", () => {
  it("puts outfit suggestions for today in scope, through the tool, and only for today", () => {
    expect(CHAT_SYSTEM_PROMPT).toContain("recommend_outfit");
    expect(CHAT_SYSTEM_PROMPT).toContain("only suggest an outfit for today");
  });

  it("explains the rules: the whole group, the full list each time, when they end, and words with no tag", () => {
    for (const part of [
      "must_not",
      "whole group",
      "all rules that still count",
      "new question",
      "no_tag",
      "only for the message",
    ])
      expect(CHAT_SYSTEM_PROMPT).toContain(part);
  });

  it("explains wanted pieces: one entry each, extra words, a chosen piece's number, and when they end", () => {
    for (const part of [
      "must_have",
      "one entry for each piece",
      "words",
      "item_id",
      "[I chose: #",
      "only from such a note",
      "style my brown jacket",
    ])
      expect(CHAT_SYSTEM_PROMPT).toContain(part);
  });
});
