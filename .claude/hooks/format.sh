#!/bin/bash
# PostToolUse (Edit|MultiEdit|Write): format + lint-fix the edited file. Only files inside this project.
# Exit 2 = lint errors it can't fix; Claude sees them and must fix them.
f=$(jq -r '.tool_input.file_path // empty')
case "$f" in "$CLAUDE_PROJECT_DIR"/*) ;; *) exit 0 ;; esac
A="$CLAUDE_PROJECT_DIR/closet-agent"
export PATH="$A/.tools/node/bin:$A/.venv/bin:$PATH"
case "$f" in
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.mts | *.cts)
    cd "$A/web" && npx --no-install prettier --write "$f" >/dev/null && npx --no-install eslint --fix "$f" 1>&2 || exit 2 ;;
  *.css | *.json | *.md)
    cd "$A/web" && npx --no-install prettier --write "$f" >/dev/null ;;
  *.py)
    ruff format "$f" >/dev/null && ruff check --fix "$f" 1>&2 || exit 2 ;;
esac
exit 0
