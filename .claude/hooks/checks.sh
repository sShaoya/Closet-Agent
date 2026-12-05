#!/bin/bash
# Stop: before Claude finishes a turn, run the checks for the parts of the repo with uncommitted changes.
#   closet-agent/web changed      -> npm run lint && npm run typecheck && npm test
#   closet-agent/pipeline changed -> npm run test:py
# Exit 2 = a check failed; Claude sees the output and keeps working. A second failing stop in a row is let through
# (stop_hook_active), so a check Claude can't fix never traps the session in a loop.
[ "$(jq -r '.stop_hook_active // false')" = "true" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
A="$CLAUDE_PROJECT_DIR/closet-agent"
export PATH="$A/.tools/node/bin:$PATH"
changed() { [ -n "$(git status --porcelain -- "$1")" ]; }

out=$(mktemp)
run() { # run <label> <command…>: on failure print the label and the last 40 lines, return 1
  if ! (cd "$A/web" && "${@:2}") >"$out" 2>&1; then
    echo "Check failed: $1" >&2
    tail -40 "$out" >&2
    return 1
  fi
}
fail=0
if changed closet-agent/web; then
  run "npm run lint" npm run lint || fail=1
  run "npm run typecheck" npm run typecheck || fail=1
  run "npm test" npm test || fail=1
fi
if changed closet-agent/pipeline; then
  run "npm run test:py" npm run test:py || fail=1
fi
rm -f "$out"
[ "$fail" = 1 ] && exit 2
exit 0
