"""Chat page: talk to Closet Agent. Links it returns are shown as buttons that open other pages of the app."""
import anthropic
import streamlit as st

import agent

ss = st.session_state
if "api_messages" not in ss:
    ss.api_messages = []  # full API conversation (incl. tool calls), sent to Claude each turn
    ss.display = []       # what the chat shows: {"role", "text", "links"}


def render(msg: dict):
    with st.chat_message(msg["role"]):
        if msg["text"]:
            st.markdown(msg["text"])
        for i, link in enumerate(msg.get("links", [])):
            st.page_link("wardrobe_page.py", label=link["label"], icon="👗",
                         query_params=link["query_params"] or None)


st.title("👗 Closet Agent")
if not ss.display:
    st.caption('Try: "show me my wardrobe" or "show me my shoes".')
for msg in ss.display:
    render(msg)

if prompt := st.chat_input("Ask about your wardrobe…"):
    user_msg = {"role": "user", "text": prompt}
    ss.display.append(user_msg)
    render(user_msg)
    before = len(ss.api_messages)
    ss.api_messages.append({"role": "user", "content": prompt})
    with st.spinner("Thinking…"):
        try:
            text, links = agent.chat(ss.api_messages)
        except (anthropic.APIConnectionError, anthropic.APIStatusError) as e:
            del ss.api_messages[before:]  # drop the failed turn so the conversation stays valid
            text = ("⚠️ Couldn't reach the Claude API. Check your internet connection."
                    if isinstance(e, anthropic.APIConnectionError)
                    else f"⚠️ Claude API error ({e.status_code}): {e.message}")
            links = []
    reply = {"role": "assistant", "text": text, "links": links}
    ss.display.append(reply)
    render(reply)
