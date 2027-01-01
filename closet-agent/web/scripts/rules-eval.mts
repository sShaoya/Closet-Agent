// Does Claude understand what the user wants and doesn't want to wear? Sends each message of rules-eval-messages.json to the real
// chat step (the app's own prompt and tool) and compares the tool input with the expected rules.
// Claude calls: 1 per message (33). It stops there: no recommendation is made, and no wardrobe or cloud data is read.
// Run from web/:
//   node --import ./scripts/app-imports.mts scripts/rules-eval.mts            # lists the messages: 0 calls
//   node --import ./scripts/app-imports.mts scripts/rules-eval.mts --run      # calls Claude
import fs from "node:fs";
import path from "node:path";
import { parseArgs, parseEnv } from "node:util";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { type Expected, isAsExpected } from "@/lib/rulesEval";
import type { ItemRule, WantedPiece } from "@/lib/types";

type Message = {
  // `chose` = the note the app adds after the user clicked a piece and got an outfit
  before?: { say: string; mustHave?: WantedPiece[]; chose?: string; mustNot: ItemRule[]; noTag?: string[]; reply?: string }[];
  say: string;
  expected: Expected;
};

const { values } = parseArgs({ options: { run: { type: "boolean", default: false } } });
const messages = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "rules-eval-messages.json"), "utf8")) as Message[];

/** The conversation as the app keeps it: earlier turns with their tool calls, then the new message. `reply` = what the
 * app answered, if it was not an outfit. */
function conversation({ before = [], say }: Message): BetaMessageParam[] {
  const earlier = before.flatMap((turn, i): BetaMessageParam[] => {
    const id = `toolu_before_${i}`;
    const outfit =
      turn.reply ?? "Today in Vancouver it feels like 3 to 9 °C.\n\nWarm layers.\n\n- grey sweater\n- wool pants\n- boots";
    const reply = turn.chose ? "Which one?" : outfit;
    const input = { must_have: turn.mustHave ?? [], must_not: turn.mustNot, no_tag: turn.noTag ?? [] };
    return [
      { role: "user", content: turn.say },
      { role: "assistant", content: [{ type: "tool_use", id, name: "recommend_outfit", input }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: reply }] },
      { role: "assistant", content: reply },
      ...(turn.chose
        ? [
            { role: "user" as const, content: turn.chose },
            { role: "assistant" as const, content: outfit },
          ]
        : []),
    ];
  });
  return [...earlier, { role: "user", content: say }];
}

const label = (m: Message) => [...(m.before ?? []).map((b) => b.say), m.say].join(" → ");

if (!values.run) {
  messages.forEach((m, i) => console.log(`${i + 1}. ${label(m)}`));
  console.log(`\n${messages.length} messages. Add --run to send them to Claude (1 call each).`);
} else {
  const envFile = path.resolve(import.meta.dirname, "..", "..", ".env");
  process.env.ANTHROPIC_API_KEY ??= parseEnv(fs.readFileSync(envFile, "utf8")).ANTHROPIC_API_KEY;
  const { askChat } = await import("@/lib/llm/chat");
  const { readRecommendInputs } = await import("@/lib/llm/recommendTool");

  const check = async (m: Message) => {
    const response = await askChat(conversation(m));
    const inputs = response.content.flatMap((b) => (b.type === "tool_use" ? [b.input] : []));
    const got = inputs.length ? readRecommendInputs(inputs) : "no tool";
    return { isOk: isAsExpected(got, m.expected), inputs };
  };

  let right = 0;
  for (let i = 0; i < messages.length; i += 5) {
    const group = messages.slice(i, i + 5); // 5 at a time
    const results = await Promise.all(group.map(check));
    results.forEach(({ isOk, inputs }, k) => {
      if (isOk) right++;
      console.log(`${isOk ? "ok   " : "WRONG"} ${i + k + 1}. ${label(group[k])}\n        got ${JSON.stringify(inputs)}`);
      if (!isOk) console.log(`        expected ${JSON.stringify(group[k].expected)}`);
    });
  }
  console.log(`\n${right} of ${messages.length} as expected`);
}
