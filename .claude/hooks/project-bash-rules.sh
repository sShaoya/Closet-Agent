#!/bin/bash
# PreToolUse (Bash): this project's rules from AGENTS.md that a shell command can break.
#   block: reading or writing closet-agent/.env or .env.cloud (.env*.example is fine; the app reads keys in code)
#   ask:   DROP, TRUNCATE, or DELETE FROM without WHERE
#   block: npm run test:e2e / playwright test while a verify run is up (both build into web/.next)
#   ask:   npm run eval:outfit without --score, rules-eval.mts with --run (they call Claude)
#   ask:   installing a package (npm/pnpm/yarn add or install <pkg>, pip/uv install, brew install)
#   block: git worktree add
#   ask:   deleting a test file (rm, git rm)
#   block: archiving an OpenSpec change (openspec archive, or mv into changes/archive/) while tasks.md has an open box
#   reviewer agent only (agent_type from the hook input): block git changes, file writes and paid Claude calls
# Writes into closet-agent/database/ are protect-database.sh's job. It reads only the command text: a program that
# does these things by itself is not caught.
in=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$in")
agent=$(jq -r '.agent_type // empty' <<<"$in")
[ -z "$cmd" ] && exit 0
cmd=${cmd//$'\\\n'/ } # a command continued with \ on the next line counts as one line
lower=$(tr '[:upper:]' '[:lower:]' <<<"$cmd")
has() { grep -Eq -- "$1" <<<"$cmd"; }
block() { echo "Blocked by project-bash-rules.sh: $1" >&2; exit 2; }
ask() {
  jq -n --arg r "project-bash-rules.sh: $1" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $r}}'
  exit 0
}
PAID='eval:outfit|rules-eval\.mts[^;&|]*--run|import_wardrobe\.py|tagger\.py|evaluate\.py[^;&|]*--refresh|npm run eval[^;&|]*--refresh|/api/chat'

# reviewer: read-only and no paid calls (reviewer.md)
if [ "$agent" = "reviewer" ]; then
  has 'git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+(commit|push|merge|add|rm|mv|reset|checkout|switch|restore|stash|rebase|cherry-pick|tag|apply|am|clean)([[:space:]]|$)' &&
    block "the reviewer is read-only: no git changes"
  has '(^|[;&|[:space:]])(rm|mv|cp|touch|mkdir|tee|truncate|ln|chmod)[[:space:]]|sed[[:space:]]+-[a-z]*i' &&
    block "the reviewer is read-only: no file writes"
  # Redirects into a file. Drop the ones to /dev/null first, so they can't hide a real one; => -> >= are not redirects.
  sed -E 's#[0-9&]?>>?[[:space:]]*/dev/null##g' <<<"$cmd" | grep -Eq '(^|[^=-])>[[:space:]]*[^&=[:space:]]' &&
    block "the reviewer is read-only: no redirects into files"
  # Formatters and lint fixes rewrite files.
  has '[[:space:]]--(write|fix)([[:space:]]|$)|npm run format|ruff[[:space:]]+format([[:space:]]+[^-]|[[:space:]]*$)' &&
    block "the reviewer is read-only: no formatting or --fix"
  # Python or Node code that writes files. Only when an interpreter runs, so searching for these names still works.
  has '(^|[;&|/[:space:]])(python3?|node)([[:space:]]|$)' &&
    has 'open\([^)]*,[[:space:]]*(mode=)?["'"'"'](w|a|x|r\+)|write_(text|bytes)|(write|append)File|createWriteStream|os\.(remove|unlink|rename|replace)|shutil\.|(unlink|rm|rename)(Sync)?\(' &&
    block "the reviewer is read-only: no file writes from Python or Node"
  grep -Eq -- "$PAID" <<<"$cmd" && ! has '[-]-score' && block "the reviewer makes no paid Claude calls"
fi

# .env (AGENTS.md Safety: don't touch .env files)
has '(^|[[:space:]/"'"'"'=<])\.env(\.cloud|\.local)?($|[[:space:]"'"'"'>;|&)])' &&
  block "commands may not name closet-agent/.env or .env.cloud (secrets). The app reads them in code."

# destructive SQL (AGENTS.md Safety)
grep -Eq '(^|[^a-z_])(drop[[:space:]]+(table|database|schema|index|view|column)|truncate[[:space:]]+(table[[:space:]]+)?[a-z_"])' <<<"$lower" &&
  ask "this runs DROP or TRUNCATE. Confirm it's intended."
grep -Eq 'delete[[:space:]]+from[[:space:]]+[a-z0-9_."]+[[:space:]]*($|;|["'"'"'`)])' <<<"$lower" &&
  ask "this runs DELETE without WHERE (deletes every row). Confirm it's intended."

# e2e during a verify run (web/AGENTS.md Testing)
if has 'test:e2e|playwright[[:space:]]+test'; then
  # A run is up only if its app or Chrome process is alive AND started from that run's folder: old run.env files
  # keep their PIDs, and macOS reuses PID numbers for unrelated processes.
  for env in "$CLAUDE_PROJECT_DIR"/closet-agent/.verify/*/run.env; do
    [ -f "$env" ] || continue
    run=$(dirname "$env")
    if (. "$env"; for p in "${APP_PID:-}" "${CHROME_PID:-}"; do
      [ -n "$p" ] && ps -ww -o command= -p "$p" 2>/dev/null | grep -qF "$run/" && exit 0
    done; exit 1); then
      block "a verify run is up ($run); e2e would rebuild web/.next under it. Run verify.sh cleanup first."
    fi
  done
fi

# paid eval (AGENTS.md Safety: say how many Claude calls first). --score re-scores a saved run for free.
has 'eval:outfit' && ! has '[-]-score' &&
  ask "eval:outfit calls Claude: about 85 calls (~\$2.30 on Opus 5.6) per set. The agent should have said so first."
has 'rules-eval\.mts[^;&|]*--run' &&
  ask "rules-eval.mts --run calls Claude once per message (21 calls). The agent should have said so first."

# new dependencies (AGENTS.md Workflow)
has '(npm|pnpm|yarn)[[:space:]]+(install|i|add)([[:space:]]+-[^[:space:]]+)*[[:space:]]+[^-[:space:]]|(pip3?|uv[[:space:]]+pip)[[:space:]]+install|uv[[:space:]]+add|brew[[:space:]]+install' &&
  ask "this installs a package. AGENTS.md: no new dependencies without asking."

# deleting tests (AGENTS.md Checks). The .e2e/ run folder is not tests.
has '(^|[;&|[:space:]])rm[[:space:]]([^;&|]*[[:space:]/"'"'"'])?((tests|e2e)([/[:space:]"'"'"']|$)|[^/[:space:]]+\.(test|spec)\.[a-z]+|test_[^/[:space:]]*\.py)' &&
  ask "this deletes tests. AGENTS.md: don't delete or weaken tests to make them pass."

# archiving with open tasks (openspec/WORKFLOW.md step 6)
changes="$CLAUDE_PROJECT_DIR/openspec/changes"
while IFS= read -r seg; do
  is_cli=0
  if grep -Eq '(^|[[:space:]/])openspec[[:space:]]+archive([[:space:]]|$)' <<<"$seg"; then is_cli=1
  elif ! grep -Eq '^[[:space:]]*(git[[:space:]]+)?mv[[:space:]].*[[:space:]/"'"'"']archive([/[:space:]"'"'"']|$)' <<<"$seg"; then continue; fi
  read -ra w <<<"${seg//[\"\']/}"
  for t in "${w[@]}"; do
    t=${t%/}
    [ $is_cli = 0 ] && case "$t" in */archive/* | archive/*) continue ;; esac
    tasks="$changes/${t##*/}/tasks.md"
    [ -f "$tasks" ] || continue
    open=$(grep -cE '^[[:space:]]*- \[ \]' "$tasks")
    [ "$open" -gt 0 ] && block "${t##*/} has $open open task(s) in tasks.md. WORKFLOW.md step 6: every box must be [x] before archiving."
  done
done < <(printf '%s\n' "$cmd" | sed -E 's/(\&\&|\|\||;|\|)/\n/g')

# worktrees (AGENTS.md Workflow)
has 'git[[:space:]]+worktree[[:space:]]+add' && block "AGENTS.md: no git worktrees."
exit 0
