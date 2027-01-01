#!/usr/bin/env node
// A stand-in for the Claude API: the app's real server code runs, but no key, no cost and no real photos are needed.
// `verify.sh launch` starts it (fake-claude.mjs <port> <mode file>) and points the app at it. It answers POST /v1/messages in the shape the app
// asked for (output_config.format.schema), with fixed answers that fit the fake wardrobe in web/e2e/fixtures.mts.
// The mode file picks the behaviour, read on every request:
//   ok          (default) sensible answers
//   not-outfit  the photo is not an outfit
//   garbage     text that isn't the JSON the app asked for
//   forget      the outfit leaves out the pieces the user chose
//   error       HTTP 400
import fs from "node:fs";
import http from "node:http";

const [PORT, MODE_FILE] = process.argv.slice(2);
const mode = () =>
  (fs.existsSync(MODE_FILE) ? fs.readFileSync(MODE_FILE, "utf8").trim() : "") ||
  "ok";

const PIECES = [
  { type: "upper_body/coat", item_type: "grey coat", colors: ["grey"] },
  { type: "lower_body/jeans", item_type: "blue jeans", colors: ["blue"] },
  { type: "shoes", item_type: "white sneakers", colors: ["white"] },
];
const OUTFIT_TODAY = /midi dress|leather boots/; // never worn in the fake data, so always allowed

const textOf = (content) =>
  typeof content === "string"
    ? content
    : content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");

/** The JSON answer for each structured question the app asks, recognised by the schema it sends. */
function structuredAnswer(props, text) {
  if (props.is_outfit_photo) {
    if (mode() === "not-outfit") {
      return {
        is_outfit_photo: false,
        message_if_not: "Fake Claude: that isn't an outfit photo.",
        items: [],
      };
    }
    const { type, colors } = props.items.items.properties;
    const items = PIECES.filter((p) =>
      type.enum.some((t) => t === p.type || t.startsWith(`${p.type}/`)),
    ).map((p) => ({
      ...p,
      type: type.enum.find((t) => t === p.type || t.startsWith(`${p.type}/`)),
      colors: p.colors.filter((c) => colors.items.enum.includes(c)),
      description: "",
    }));
    return { is_outfit_photo: true, message_if_not: "", items };
  }
  if (props.match) {
    const isShoes = /sneakers/.test(text.split("Candidate ")[0]); // shoes: "not found", so the review card has both cases
    return {
      match: isShoes ? "none" : props.match.enum[0],
      confidence: "high",
      reason: "fake",
    };
  }
  if (props.candidate_ids)
    return { candidate_ids: props.candidate_ids.items.enum.slice(0, 16) };
  if (props.item_ids) {
    const ids = [...text.matchAll(/Candidate (\d+): (.*)/g)]
      .filter((m) => OUTFIT_TODAY.test(m[2]))
      .map((m) => m[1]);
    const chosen =
      /which the user chose: (.*?)\. Use every one/.exec(text)?.[1] ?? "";
    if (mode() !== "forget")
      ids.push(...[...chosen.matchAll(/(\d+) \(/g)].map((m) => m[1]));
    return {
      item_ids: [...new Set(ids)],
      reason: "Fake Claude: a dress and boots.",
    };
  }
  throw new Error(
    `fake-claude: no answer for a schema with ${Object.keys(props)}; add one`,
  );
}

const NO_TAG = ["leather", "stripes"];
const TYPES = ["jeans", "pants", "coat", "blazer", "dress"];
/** "my wool jeans and my boots" as must_have. After "[I chose: #5 …]", "No jeans" keeps that piece, like the real Claude. */
function want(text, messages) {
  const named = [...text.matchAll(/\bmy ([a-z -]+?)(?= and my|[,.?]|$)/gi)].map(
    (m) => {
      const words = m[1].toLowerCase().split(" ");
      return {
        name: m[1],
        types: words.filter((w) => TYPES.includes(w)),
        words: words.filter((w) => !TYPES.includes(w)),
      };
    },
  );
  if (named.length || !/^no /i.test(text)) return named;
  const note = messages
    .map((m) => textOf(m.content))
    .findLast((t) => t.startsWith("[I chose: "));
  return [...(note ?? "").matchAll(/#(\d+) ([^,\]]+)/g)].map((m) => ({
    name: m[2],
    item_id: Number(m[1]),
  }));
}

/** "No jeans, no black" as the recommend_outfit input. Reads only this message; not earlier ones like the real Claude. */
function dontWant(text) {
  const words = [...text.matchAll(/\bno (\w+)/gi)].map((m) =>
    m[1].toLowerCase(),
  );
  return {
    must_not: words
      .filter((w) => !NO_TAG.includes(w))
      .map((w) =>
        ["black", "blue", "grey", "white"].includes(w)
          ? { colors: [w] }
          : { types: [w] },
      ),
    no_tag: words.filter((w) => NO_TAG.includes(w)),
  };
}

function answer(body) {
  const last = textOf(body.messages.at(-1).content);
  const props = body.output_config?.format?.schema?.properties;
  if (props)
    return [
      {
        type: "text",
        text:
          mode() === "garbage"
            ? "not json"
            : JSON.stringify(structuredAnswer(props, last)),
      },
    ];
  if (/wear today|^no |wear my/i.test(last))
    return [
      {
        type: "tool_use",
        id: "toolu_fake",
        name: "recommend_outfit",
        input: { must_have: want(last, body.messages), ...dontWant(last) },
      },
    ];
  return [{ type: "text", text: `Fake Claude heard: ${last}` }];
}

http
  .createServer(async (req, res) => {
    const send = (status, json) => {
      console.log(`${req.method} ${req.url} mode=${mode()} -> ${status}`);
      res
        .writeHead(status, { "Content-Type": "application/json" })
        .end(JSON.stringify(json));
    };
    const fail = (status, message) =>
      send(status, { type: "error", error: { type: "api_error", message } });
    if (req.method === "GET") return send(200, { ok: true });
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      if (mode() === "error") return fail(400, "fake failure");
      const body = JSON.parse(raw);
      const content = answer(body);
      const stop_reason =
        content[0].type === "tool_use" ? "tool_use" : "end_turn";
      const usage = { input_tokens: 0, output_tokens: 0 };
      send(200, {
        id: "msg_fake",
        type: "message",
        role: "assistant",
        model: body.model,
        content,
        stop_reason,
        usage,
      });
    } catch (e) {
      console.error(e);
      fail(400, String(e));
    }
  })
  .listen(Number(PORT), "127.0.0.1");
