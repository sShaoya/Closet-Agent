#!/bin/bash
# Launch, check, drive and tear down an isolated Closet Agent for verification. Never opens the live (cloud) data.
#   verify.sh launch            fake data, a fake Claude and fixed weather: free, no key, works in any clone
#   verify.sh launch --real     a COPY of database/ and the real, paid Claude API: only where the user's data is
#   verify.sh doctor            read-only: is the current run healthy and ours?
#   verify.sh browser <cmd...>  drive the browser with Playwright (commands: top of browser.mjs)
#   verify.sh db "<sql>"        read-only SQL on the run's database
#   verify.sh env               print the current run's settings (APP_URL, DATA_DIR, …)
#   verify.sh cleanup           stop what this run started, delete its data; keeps evidence/ and logs/
# The current run is .verify/latest (override with RUN=/path/to/run).
# Other ports: APP_PORT=… CDP_PORT=… CLAUDE_PORT=…   Another browser: CHROME=/path/to/chrome
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd -P)"
ROOT="$(cd "$HERE/../../../../closet-agent" && pwd -P)" # Closet-Agent/closet-agent
WEB="$ROOT/web"
VERIFY_DIR="$ROOT/.verify"
export PATH="$ROOT/.tools/node/bin:$PATH" NEXT_TELEMETRY_DISABLED=1

die() { echo "verify: $*" >&2; exit 1; }
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
# Is process $1 one that run folder $2 started? Old run.env files keep their PIDs, and PID numbers get reused.
ours() { [ -n "${1:-}" ] && ps -ww -o command= -p "$1" 2>/dev/null | grep -qF "$2/"; }
# Is run folder $1 in use: still launching, or are any of its processes alive?
launching() { [ -n "${LAUNCH_PID:-}" ] && ps -ww -o command= -p "$LAUNCH_PID" 2>/dev/null | grep -q 'verify\.sh launch'; }
in_use() (
  # shellcheck disable=SC1091
  . "$1/run.env"
  launching || ours "${APP_PID:-}" "$1" || ours "${CHROME_PID:-}" "$1" || ours "${CLAUDE_PID:-}" "$1"
)
descendants() { local p; for p in $(pgrep -P "$1" 2>/dev/null); do echo "$p"; descendants "$p"; done; }
# Print a JS expression of the JSON on stdin (as `j`); fails if it isn't JSON.
json() { node -e 'const j = JSON.parse(require("fs").readFileSync(0, "utf8")); console.log(eval(process.argv[1]))' "$1" 2>/dev/null; }
get() { curl -s --max-time 10 "$1"; }
port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

load_run() {
  RUN="${RUN:-$VERIFY_DIR/latest}"
  [ -f "$RUN/run.env" ] || die "no run at $RUN (run: verify.sh launch)"
  RUN="$(cd "$RUN" && pwd -P)"
  # shellcheck disable=SC1091
  . "$RUN/run.env"
}

find_chrome() {
  local c
  for c in "${CHROME:-}" "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    "$(cd "$WEB" && node -p 'require("@playwright/test").chromium.executablePath()')" \
    "$(command -v google-chrome || command -v chromium || true)"; do
    if [ -n "$c" ] && [ -x "$c" ]; then echo "$c"; return; fi
    [ -z "${CHROME:-}" ] || break # a wrong CHROME is an error, not a reason to pick another browser
  done
  return 1
}

# Stop the processes of the loaded run, and only those.
stop_run() {
  local pids="" p left
  for p in "${APP_PID:-}" "${CHROME_PID:-}" "${CLAUDE_PID:-}"; do
    if ours "$p" "$RUN"; then pids="$pids $(descendants "$p" | tr '\n' ' ') $p"; fi
  done
  for p in $pids; do kill "$p" 2>/dev/null || true; done
  for _ in $(seq 20); do
    left=""; for p in $pids; do if alive "$p"; then left="$left $p"; fi; done
    [ -n "$left" ] || return 0
    sleep 0.25
  done
  for p in $left; do kill -9 "$p" 2>/dev/null || true; done
}

seed_fake() {
  (cd "$WEB" && CLOSET_DATA_DIR="$1" node e2e/seed.mts)
  (cd "$WEB" && node --input-type=module -e '
    import sharp from "sharp"; // a grey "outfit photo" to upload
    await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#999999" } }).jpeg().toFile(process.argv[1]);
  ' "$1/outfit.jpg")
}

# A copy of the user's data. Photos are linked, not copied (the app never writes to wardrobe/).
seed_real() {
  mkdir -p "$1"
  cp -R "$ROOT/database/pglite" "$1/pglite"
  cp -R "$ROOT/database/outfits" "$1/outfits" 2>/dev/null || mkdir -p "$1/outfits"
  rm -rf "$1/outfits/drafts"
  ln -s "$ROOT/database/wardrobe" "$1/wardrobe"
}

cmd_launch() {
  local mode=fake app="${APP_PORT:-3123}" cdp="${CDP_PORT:-9333}" fake="${CLAUDE_PORT:-3125}" p env chrome
  case "${1:-}" in
    "") ;;
    --real) mode=real ;;
    *) die "launch takes only --real, not '$1'" ;;
  esac
  for p in node ps pgrep curl; do command -v "$p" >/dev/null || die "no $p: see setup.md"; done
  [ -d "$WEB/node_modules" ] || die "no node_modules: see setup.md"
  chrome="$(find_chrome)" || die "no browser${CHROME:+ at $CHROME}: see setup.md, or set CHROME=/path/to/chrome"
  if [ "$mode" = real ] && [ ! -d "$ROOT/database/pglite" ]; then
    die "database/pglite missing, so there is no real data here. Launch without --real, or (on the user's Mac) see setup.md"
  fi

  # One run at a time: `next build` writes the shared web/.next, and the run may belong to another session.
  for env in "$VERIFY_DIR"/*/run.env; do
    [ -f "$env" ] || continue
    [ "$(dirname "$env")" != "$VERIFY_DIR/latest" ] || continue
    if in_use "$(dirname "$env")"; then
      die "a run is up: $(dirname "$env"). If it is yours, run verify.sh cleanup, then launch again"
    fi
  done
  local ports="$app $cdp"
  [ "$mode" = real ] || ports="$ports $fake"
  for p in $ports; do
    if port_open "$p"; then die "port $p is taken (set APP_PORT / CDP_PORT / CLAUDE_PORT)"; fi
  done

  local id=fake
  [ "$mode" = fake ] || id="$(date +%Y%m%d-%H%M%S)"
  RUN="$VERIFY_DIR/$id"
  local data="$RUN/data" want
  rm -rf "$data" "$RUN/cache" "$RUN/chrome" "$RUN/browser.json" "$RUN/claude-mode" "$RUN/run.env" "$RUN/evidence/console.log"
  mkdir -p "$RUN/evidence" "$RUN/logs"
  # Written first, so other sessions see this launch and cleanup can remove what a failed one leaves. PIDs are added
  # as soon as each process starts.
  cat >"$RUN/run.env" <<ENV
RUN_ID='$id'
MODE='$mode'
APP_URL='http://127.0.0.1:$app'
APP_PORT='$app'
CDP_PORT='$cdp'
CLAUDE_PORT='$fake'
DATA_DIR='$data'
EVIDENCE='$RUN/evidence'
LAUNCH_PID='$$'
APP_PID=''
CHROME_PID=''
CLAUDE_PID=''
BUILD_ID=''
ITEM_COUNT=''
ENV
  ln -sfn "$RUN" "$VERIFY_DIR/latest"
  "seed_$mode" "$data"
  # Counted before the server opens the database (PGlite: one process per folder).
  want="$(cd "$WEB" && node scripts/db-query.mts "$data/pglite" 'SELECT COUNT(*)::int AS n FROM items' | json j.n)"
  echo "ITEM_COUNT='$want'" >>"$RUN/run.env"

  # The server runs under this file's shell, so its command line names the run. What is set here wins over
  # closet-agent/'s env file: always local mode, and in a fake run never the real key.
  {
    echo "cd '$WEB'"
    echo "export CLOSET_CLOUD=0 CLOSET_DATA_DIR='$data' CLOSET_CACHE_DIR='$RUN/cache'"
    if [ "$mode" = real ]; then
      echo "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p $app"
    else
      echo "export ANTHROPIC_BASE_URL='http://127.0.0.1:$fake' ANTHROPIC_API_KEY=fake"
      echo "node --import='$HERE/fake-weather.mjs' node_modules/next/dist/bin/next start -H 127.0.0.1 -p $app"
    fi
    echo 'exit $?' # keeps the shell as the parent: some shells replace themselves with the last command
  } >"$RUN/app.sh"

  echo "verify: building web/ ($RUN/logs/build.log)"
  (cd "$WEB" && CLOSET_CLOUD=0 CLOSET_DATA_DIR="$data" CLOSET_CACHE_DIR="$RUN/cache" \
    ./node_modules/.bin/next build >"$RUN/logs/build.log" 2>&1) || { tail -30 "$RUN/logs/build.log" >&2; die "build failed; run verify.sh cleanup"; }
  echo "BUILD_ID='$(cat "$WEB/.next/BUILD_ID")'" >>"$RUN/run.env"

  local claude_pid=""
  if [ "$mode" = fake ]; then
    nohup node "$HERE/fake-claude.mjs" "$fake" "$RUN/claude-mode" >"$RUN/logs/claude.log" 2>&1 &
    claude_pid=$!
    echo "CLAUDE_PID='$claude_pid'" >>"$RUN/run.env"
  fi
  nohup /bin/sh "$RUN/app.sh" >"$RUN/logs/app.log" 2>&1 &
  local app_pid=$!
  echo "APP_PID='$app_pid'" >>"$RUN/run.env"
  local flags=(--headless=new --remote-debugging-port="$cdp" --user-data-dir="$RUN/chrome" --no-first-run
    --no-default-browser-check --window-size=1280,900)
  # Without these, a new profile waits for the system's password store (macOS keychain) and the first page never loads.
  flags+=(--use-mock-keychain --password-store=basic)
  [ "$(uname -s)" != Linux ] || flags+=(--disable-dev-shm-usage)
  [ "$(id -u)" != 0 ] || flags+=(--no-sandbox)
  nohup "$chrome" "${flags[@]}" about:blank >"$RUN/logs/chrome.log" 2>&1 &
  local chrome_pid=$!
  echo "CHROME_PID='$chrome_pid'" >>"$RUN/run.env"

  # Ready = the app answers with this run's wardrobe (not just "a port is open") and the browser has a page.
  for _ in $(seq 120); do
    if [ "$(get "http://127.0.0.1:$app/api/items" | json j.items.length)" = "$want" ] &&
      [ "$(get "http://127.0.0.1:$cdp/json/list" | json 'j.some((t) => t.type === "page")')" = true ] &&
      { [ "$mode" = real ] || get "http://127.0.0.1:$fake/" >/dev/null; }; then
      echo "verify: ready ($mode data) — $want items at http://127.0.0.1:$app"
      echo "RUN=$RUN"
      return
    fi
    for p in $app_pid $chrome_pid $claude_pid; do alive "$p" || break 2; done # one died: it won't get ready
    sleep 0.5
  done
  for p in "$RUN"/logs/{app,chrome,claude}.log; do
    [ ! -s "$p" ] || { echo "== $p"; tail -n 20 "$p"; } >&2
  done
  die "not ready: a process stopped, or 60 s passed (logs in $RUN/logs); run verify.sh cleanup"
}

cmd_doctor() {
  load_run
  local bad=0
  ok() { echo "  ok    $*"; }
  fail() { echo "  FAIL  $*"; bad=1; }
  echo "run $RUN_ID, ${MODE:-real} data ($RUN)"
  ours "$APP_PID" "$RUN" && grep -qF "CLOSET_DATA_DIR='$DATA_DIR'" "$RUN/app.sh" &&
    ok "app (pid $APP_PID) runs on $DATA_DIR" || fail "app (pid $APP_PID) is not running, or not this run's"
  if command -v lsof >/dev/null; then
    local owner; owner="$(lsof -nP -t -iTCP:"$APP_PORT" -sTCP:LISTEN 2>/dev/null | head -1 || true)"
    [ -n "$owner" ] && descendants "$APP_PID" | grep -qx "$owner" && ok "port $APP_PORT owned by this run (pid $owner)" ||
      fail "port $APP_PORT owner '${owner:-none}' is not this run's server"
  else echo "  skip  port owner: no lsof here"; fi
  [ "$(cat "$WEB/.next/BUILD_ID" 2>/dev/null)" = "$BUILD_ID" ] && ok "build $BUILD_ID is current" ||
    fail "web/.next was rebuilt since launch: relaunch so the server matches the code"
  local got; got="$(get "$APP_URL/api/items" | json j.items.length || echo 'no answer')"
  [ "${ITEM_COUNT:-?}" = "$got" ] && ok "GET /api/items: $got items (= this run's database)" ||
    fail "GET /api/items: $got items, this run's database has ${ITEM_COUNT:-?}"
  ours "$CHROME_PID" "$RUN" && get "http://127.0.0.1:$CDP_PORT/json/version" | json j.Browser >/dev/null &&
    ok "browser (pid $CHROME_PID) on port $CDP_PORT" || fail "browser not reachable on port $CDP_PORT"
  if [ "${MODE:-real}" = fake ]; then
    ours "$CLAUDE_PID" "$RUN" && get "http://127.0.0.1:$CLAUDE_PORT/" >/dev/null &&
      ok "fake Claude (pid $CLAUDE_PID) on port $CLAUDE_PORT" || fail "fake Claude not reachable on port $CLAUDE_PORT"
  else
    grep -qE '^ANTHROPIC_API_KEY=.+' "$ROOT/.env" 2>/dev/null && ok "ANTHROPIC_API_KEY is set (chat and photos cost money)" ||
      fail "no ANTHROPIC_API_KEY: chat and outfit photos will fail"
  fi
  return $bad
}

cmd_browser() {
  load_run
  RUN="$RUN" CDP_PORT="$CDP_PORT" APP_URL="$APP_URL" EVIDENCE="$EVIDENCE" WEB="$WEB" exec node "$HERE/browser.mjs" "$@"
}

cmd_db() {
  load_run
  [ $# -eq 1 ] || die 'usage: verify.sh db "<sql>"'
  (cd "$WEB" && node scripts/db-query.mts "$DATA_DIR/pglite" "$1")
}

cmd_cleanup() {
  load_run
  if launching; then die "$RUN is still launching (pid $LAUNCH_PID): wait for it"; fi
  stop_run
  rm -rf "$DATA_DIR" "$RUN/cache" "$RUN/chrome" "$RUN/browser.json" "$RUN/claude-mode"
  echo "verify: stopped run $RUN_ID; evidence kept in $EVIDENCE (logs in $RUN/logs)"
  ls -1 "$EVIDENCE" 2>/dev/null | sed 's/^/  /'
}

cmd_env() { load_run; cat "$RUN/run.env"; }

case "${1:-}" in
  launch | doctor | browser | db | cleanup | env) c="$1"; shift; "cmd_$c" "$@" ;;
  *) sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
