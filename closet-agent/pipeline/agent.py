"""The chat agent: Claude with tools over your wardrobe.

Each tool returns (result for Claude, optional link for the chat page to show as a button).
Add new features by adding a tool to TOOLS and a branch in run_tool().
"""

import os
from collections import Counter

import anthropic
import db
from dotenv import load_dotenv
from vocab import CATEGORIES, TAXONOMY

load_dotenv()

CHAT_MODEL = os.getenv("CHAT_MODEL", "claude-opus-5-5")
MAX_TOOL_ROUNDS = 5

client = anthropic.Anthropic()

SYSTEM = """You are Closet Agent, the user's personal wardrobe assistant. Their clothes are photographed and \
tagged in a database, grouped into categories and subcategories.

When the user wants to see or browse their wardrobe (all of it, or one category), call show_wardrobe. The app \
shows the link as a button right under your reply, so don't write a URL yourself; just say in a sentence or two \
what the page shows, using the counts the tool returns.

Features available right now: showing the wardrobe. If the user asks for something else, say briefly that it \
isn't available yet and what you can do."""

TOOLS = [
    {
        "name": "show_wardrobe",
        "description": "Make a link to a page that shows the user's wardrobe photos grouped by category and "
        "subcategory, optionally limited to one category. Returns item counts per subcategory.",
        "strict": True,
        "input_schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "category": {
                    "type": "string",
                    "enum": ["all"] + CATEGORIES,
                    "description": "'all' for the whole wardrobe, or one category. Categories -> subcategories: "
                    + "; ".join(f"{c}: {', '.join(s)}" for c, s in TAXONOMY.items()),
                },
            },
            "required": ["category"],
        },
    }
]


def run_tool(name: str, args: dict) -> tuple[dict, dict | None]:
    if name == "show_wardrobe":
        conn = db.connect()
        items = db.list_items(conn)
        conn.close()
        cat = args["category"]
        if cat != "all":
            items = [i for i in items if i["category"] == cat]
        counts = Counter(f"{i['category']}/{i['subcategory']}" for i in items)
        link = {
            "label": f"Open your wardrobe ({len(items)} items)" if cat == "all" else f"Open {cat} ({len(items)} items)",
            "query_params": {} if cat == "all" else {"category": cat},
        }
        return {"total_items": len(items), "items_per_subcategory": dict(sorted(counts.items()))}, link
    return {"error": f"unknown tool {name}"}, None


def chat(messages: list) -> tuple[str, list[dict]]:
    """Run one user turn. `messages` is the API conversation so far, ending with the user's message;
    it is extended in place with Claude's replies and tool results. Returns (reply text, links)."""
    links = []
    for _ in range(MAX_TOOL_ROUNDS):
        response = client.beta.messages.create(
            model=CHAT_MODEL,
            max_tokens=16000,
            system=SYSTEM,
            tools=TOOLS,
            messages=messages,
            output_config={"effort": "low"},  # simple chat: low effort is fast and cheap
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # if this model declines a request, the API retries on a fallback model
        )
        messages.append({"role": "assistant", "content": response.content})  # keep all blocks, incl. thinking
        if response.stop_reason == "refusal":
            return "Sorry, I can't help with that one.", links
        if response.stop_reason != "tool_use":
            break
        results = []
        for block in response.content:
            if block.type == "tool_use":
                output, link = run_tool(block.name, block.input)
                if link:
                    links.append(link)
                results.append(
                    {"type": "tool_result", "tool_use_id": block.id, "content": str(output), "is_error": "error" in output}
                )
        messages.append({"role": "user", "content": results})
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    return text, links
