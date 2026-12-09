#!/bin/bash
# PostToolUse (Edit|MultiEdit|Write): format + lint-fix the edited file. Only files inside this project.
# Markdown with ```mermaid blocks: each diagram is drawn with mermaid-cli (in the installed Chrome) to catch syntax errors.
# Exit 2 = lint or diagram errors it can't fix; Claude sees them and must fix them.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in "$CLAUDE_PROJECT_DIR"/*) ;; *) exit 0 ;; esac
A="$CLAUDE_PROJECT_DIR/closet-agent"
export PATH="$A/.tools/node/bin:$A/.venv/bin:$PATH"
case "$f" in
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.mts | *.cts)
    cd "$A/web" && npx --no-install prettier --write "$f" >/dev/null && npx --no-install eslint --fix "$f" 1>&2 || exit 2 ;;
  *.css | *.json)
    cd "$A/web" && npx --no-install prettier --write "$f" >/dev/null ;;
  *.md)
    cd "$A/web" && npx --no-install prettier --write "$f" >/dev/null
    if grep -q '^```mermaid' "$f"; then
      out=$(mktemp -d)
      if ! err=$(npx --no-install mmdc -q -p "$CLAUDE_PROJECT_DIR/.claude/hooks/mermaid-puppeteer.json" -i "$f" -o "$out/out.md" 2>&1); then
        echo "Mermaid diagram error in $f (fix the diagram syntax):" 1>&2
        echo "$err" | grep -vE '^(Expecting|Parser\.|[[:space:]]+at )' | head -6 1>&2
        rm -rf "$out"; exit 2
      fi
      rm -rf "$out"
    fi ;;
  *.py)
    ruff format "$f" >/dev/null && ruff check --fix "$f" 1>&2 || exit 2 ;;
esac
exit 0
