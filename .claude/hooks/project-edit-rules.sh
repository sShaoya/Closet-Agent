#!/bin/bash
# PreToolUse (Edit|MultiEdit|Write|NotebookEdit): this project's rules about which files may change and how.
#   block: anything under docs/superpowers/ (AGENTS.md: OpenSpec owns the files)
#   ask:   pipeline/manual_labels.json (hand labels; never edit them to raise a score)
#   ask:   package.json, requirements*.txt, pyproject.toml (no new dependencies without asking)
#   ask:   the edit adds an eslint-disable, @ts-ignore, @ts-expect-error, @ts-nocheck, noqa or type: ignore
#          (don't turn off lint or type checks to make errors go away; sometimes it's right, so ask)
#   ask:   in a test file, the edit removes a test or adds .skip / .only / .todo / .fixme / pytest.mark.skip
in=$(cat)
f=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$in")
[ -z "$f" ] && exit 0
block() { echo "Blocked by project-edit-rules.sh: $1" >&2; exit 2; }
ask() {
  jq -n --arg r "project-edit-rules.sh: $1" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $r}}'
  exit 0
}

case "$f" in */docs/superpowers/* | docs/superpowers/*) block "AGENTS.md: never write to docs/superpowers/." ;; esac
case "$f" in */pipeline/manual_labels.json) ask "this edits the hand labels. Only on purpose, never to raise a score." ;; esac
case "${f##*/}" in
  package.json | requirements*.txt | pyproject.toml) ask "this edits a dependency file. No new dependencies without asking." ;;
esac

# Count disable comments before and after; ask only when the edit adds one.
DISABLE='eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|#[[:space:]]*noqa|type:[[:space:]]*ignore'
count() { grep -oE "$1" | wc -l | tr -d ' '; }
before=$(jq -r '(.tool_input.old_string // "") + ([.tool_input.edits[]?.old_string] | join("\n"))' <<<"$in")
after=$(jq -r '(.tool_input.new_string // .tool_input.content // .tool_input.new_source // "") + ([.tool_input.edits[]?.new_string] | join("\n"))' <<<"$in")
# Write replaces the whole file: compare with what is on disk now.
jq -e '.tool_input.content' <<<"$in" >/dev/null && before=$(cat "$f" 2>/dev/null || true)
[ "$(count "$DISABLE" <<<"$after")" -gt "$(count "$DISABLE" <<<"$before")" ] && ask "this adds a lint or type-check disable comment. Fix the error instead, unless there's a real reason."

# Tests (AGENTS.md Checks): removed or switched off. A weaker assertion needs judgment, so it isn't checked here.
case "$f" in
  */web/tests/* | */web/e2e/* | */pipeline/tests/*)
    SKIP='(it|test|describe)(\.[a-z]+)*\.(skip|only|todo|fixme|skipIf|runIf)|(^|[^[:alnum:]_])x(it|describe)\(|pytest\.(mark\.)?(skip|xfail)'
    TEST='(^|[^[:alnum:]_.])(it|test)(\.[a-z]+)*[(`]|def test_'
    [ "$(count "$SKIP" <<<"$after")" -gt "$(count "$SKIP" <<<"$before")" ] && ask "this switches tests off (.skip, .only, …)."
    [ "$(count "$TEST" <<<"$after")" -lt "$(count "$TEST" <<<"$before")" ] && ask "this removes a test. Don't delete tests to make them pass."
    ;;
esac
exit 0
