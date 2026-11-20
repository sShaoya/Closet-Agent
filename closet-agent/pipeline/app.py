"""Closet Agent web app.

Run:  .venv/bin/streamlit run app.py
Pages: Chat (default) and Wardrobe (/wardrobe, optional ?category=...).
"""

import streamlit as st

st.set_page_config(page_title="Closet Agent", page_icon="👗", layout="wide")
page = st.navigation(
    [
        st.Page("chat_page.py", title="Chat", icon="💬", default=True),
        st.Page("wardrobe_page.py", title="Wardrobe", icon="👗", url_path="wardrobe"),
    ]
)
page.run()
