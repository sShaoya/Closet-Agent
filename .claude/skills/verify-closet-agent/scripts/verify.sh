#!/bin/bash
# Launch, check, drive and tear down an isolated Closet Agent instance for verification.
#   verify.sh launch            build + start the app on a COPY of database/, plus headless Chrome; prints the run dir
#   verify.sh doctor            read-only: is the current run's instance healthy and ours?
#   verify.sh browser <cmd...>  drive Chrome with Playwright (commands: top of browser.mjs)
#   verify.sh db "<sql>"        read-only SQL on the run's database copy
#   verify.sh env               print the current run's settings (APP_URL, RUN, DATA_DIR, …)
#   verify.sh cleanup           stop what this run started, delete its data copy; keeps evidence/
# The current run is .verify/latest (override with RUN=/path/to/run).
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$SKILL_DIR/../../../closet-agent" && pwd)" # Closet-Agent/closet-agent
WEB="$ROOT/web"
NODE_BIN="$ROOT/.tools/node/bin"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
VERIFY_DIR="$ROOT/.verify"

die() { echo "verify: $*" >&2; exit 1; }
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
# Items in a PGlite folder (reads a temporary copy, see web/scripts/db-query.mts).
item_count() { (cd "$WEB" && PATH="$NODE_BIN:$PATH" node scripts/db-query.mts "$1" 'SELECT COUNT(*)::int AS n FROM items') | jq -r .n; }
descendants() { local p; for p in $(pgrep -P "$1" 2>/dev/null); do echo "$p"; descendants "$p"; done; }
load_run() {
  RUN="${RUN:-$VERIFY_DIR/latest}"
  [ -f "$RUN/run.env" ] || die "no run at $RUN (run: verify.sh launch)"
  RUN="$(cd "$RUN" && pwd -P)"
  # shellcheck disable=SC1091
  . "$RUN/run.env"
}

cmd_launch() {
  local app_port="${APP_PORT:-3123}" cdp_port="${CDP_PORT:-9333}"
  [ -x "$NODE_BIN/node" ] || die "local Node missing at $NODE_BIN"
  [ -x "$CHROME" ] || die "Google Chrome not found at $CHROME"
  [ -d "$ROOT/database/pglite" ] || die "database/pglite missing: run 'node scripts/sqlite-to-pglite.mts' in web/ once (it copies database/closet.db)"
  for env in "$VERIFY_DIR"/*/run.env; do # one run at a time: `next build` writes the shared web/.next
    [ -f "$env" ] || continue
    if (. "$env"; alive "$APP_PID" || alive "$CHROME_PID"); then die "another run is still up: $(dirname "$env") (verify.sh cleanup)"; fi
  done
  for p in "$app_port" "$cdp_port"; do
    if lsof -nP -t -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; then die "port $p is taken (set APP_PORT / CDP_PORT)"; fi
  done

  local run_id; run_id="$(date +%Y%m%d-%H%M%S)"
  RUN="$VERIFY_DIR/$run_id"
  local data="$RUN/data"
  mkdir -p "$data" "$RUN/evidence" "$RUN/logs"
  # Seed = a copy of your real data. Photos are linked read-only (the app never writes to wardrobe/).
  cp -R "$ROOT/database/pglite" "$data/pglite"
  cp -R "$ROOT/database/outfits" "$data/outfits" 2>/dev/null || mkdir -p "$data/outfits"
  rm -rf "$data/outfits/drafts"
  local want; want="$(item_count "$data/pglite")" # before the server opens it (PGlite: one process per folder)
  ln -s "$ROOT/database/wardrobe" "$data/wardrobe"

  echo "verify: building web/ ($RUN/logs/build.log)"
  (cd "$WEB" && CLOSET_DATA_DIR="$data" PATH="$NODE_BIN:$PATH" ./node_modules/.bin/next build >"$RUN/logs/build.log" 2>&1) ||
    { tail -20 "$RUN/logs/build.log" >&2; die "build failed"; }

  # The server runs under $RUN/app.sh (it stays the parent), so doctor can tie the port to this run's data dir.
  cat >"$RUN/app.sh" <<APP
cd '$WEB'
export CLOSET_DATA_DIR='$data' PATH='$NODE_BIN':\$PATH
./node_modules/.bin/next start -H 127.0.0.1 -p $app_port
APP
  nohup /bin/sh "$RUN/app.sh" >"$RUN/logs/app.log" 2>&1 &
  echo $! >"$RUN/app.pid"
  "$CHROME" --headless=new --remote-debugging-port="$cdp_port" --user-data-dir="$RUN/chrome" --no-first-run \
    --no-default-browser-check --window-size=1280,900 about:blank >"$RUN/logs/chrome.log" 2>&1 &
  echo $! >"$RUN/chrome.pid"

  cat >"$RUN/run.env" <<ENV
RUN_ID='$run_id'
APP_URL='http://127.0.0.1:$app_port'
APP_PORT='$app_port'
CDP_PORT='$cdp_port'
APP_PID='$(cat "$RUN/app.pid")'
CHROME_PID='$(cat "$RUN/chrome.pid")'
DATA_DIR='$data'
EVIDENCE='$RUN/evidence'
BUILD_ID='$(cat "$WEB/.next/BUILD_ID")'
ITEM_COUNT='$want'
ENV
  ln -sfn "$RUN" "$VERIFY_DIR/latest"

  # Ready = the app answers with the copied wardrobe (not just "a port is open") and Chrome has a page.
  for _ in $(seq 1 120); do
    local got; got="$(curl -s "http://127.0.0.1:$app_port/api/items" 2>/dev/null | jq '.items | length' 2>/dev/null || true)"
    if [ "$got" = "$want" ] && curl -s "http://127.0.0.1:$cdp_port/json/list" 2>/dev/null | jq -e 'map(select(.type=="page")) | length > 0' >/dev/null; then
      echo "verify: ready — $want items at http://127.0.0.1:$app_port"
      echo "RUN=$RUN"
      return
    fi
    sleep 0.5
  done
  tail -20 "$RUN/logs/app.log" >&2
  die "not ready after 60 s (logs in $RUN/logs); run verify.sh cleanup"
}

cmd_doctor() {
  load_run
  local bad=0
  ok() { echo "  ok    $*"; }
  fail() { echo "  FAIL  $*"; bad=1; }
  echo "run $RUN_ID ($RUN)"
  alive "$APP_PID" && ok "app parent $APP_PID alive" || fail "app parent $APP_PID not running"
  ps -ww -o command= -p "$APP_PID" 2>/dev/null | grep -qF "$RUN/app.sh" && grep -qF "CLOSET_DATA_DIR='$DATA_DIR'" "$RUN/app.sh" &&
    ok "app runs $RUN/app.sh with CLOSET_DATA_DIR=$DATA_DIR" || fail "pid $APP_PID is not this run's app.sh (wrong data dir?)"
  local owner; owner="$(lsof -nP -t -iTCP:"$APP_PORT" -sTCP:LISTEN 2>/dev/null | head -1 || true)"
  if [ -n "$owner" ] && { [ "$owner" = "$APP_PID" ] || descendants "$APP_PID" | grep -qx "$owner"; }; then
    ok "port $APP_PORT owned by this run (pid $owner)"
  else fail "port $APP_PORT owner '${owner:-none}' is not this run's server"; fi
  [ "$(cat "$WEB/.next/BUILD_ID" 2>/dev/null)" = "$BUILD_ID" ] && ok "build $BUILD_ID is current" ||
    fail "web/.next was rebuilt since launch: relaunch so the server matches the code"
  local want got
  want="${ITEM_COUNT:-?}"
  got="$(curl -s --max-time 10 "$APP_URL/api/items" | jq '.items | length' 2>/dev/null || echo 'no answer')"
  [ "$want" = "$got" ] && ok "GET /api/items: $got items (= the copy)" || fail "GET /api/items: $got items, copy has $want"
  curl -s --max-time 5 "http://127.0.0.1:$CDP_PORT/json/version" | jq -e .Browser >/dev/null 2>&1 &&
    alive "$CHROME_PID" && ok "Chrome (pid $CHROME_PID) on CDP port $CDP_PORT" || fail "Chrome not reachable on $CDP_PORT"
  [ -f "$WEB/node_modules/@playwright/test/package.json" ] && ok "Playwright $(jq -r .version "$WEB/node_modules/@playwright/test/package.json") installed in web/" ||
    fail "Playwright missing: run npm install in web/"
  grep -qE '^ANTHROPIC_API_KEY=.+' "$ROOT/.env" 2>/dev/null && ok "ANTHROPIC_API_KEY set in .env (chat / outfit features)" ||
    fail "ANTHROPIC_API_KEY missing from $ROOT/.env: chat and outfit photo journeys will fail"
  return $bad
}

cmd_browser() {
  load_run
  RUN="$RUN" CDP_PORT="$CDP_PORT" APP_URL="$APP_URL" EVIDENCE="$EVIDENCE" WEB="$WEB" exec "$NODE_BIN/node" "$SKILL_DIR/scripts/browser.mjs" "$@"
}

cmd_db() {
  load_run
  [ $# -eq 1 ] || die 'usage: verify.sh db "<sql>"'
  (cd "$WEB" && PATH="$NODE_BIN:$PATH" node scripts/db-query.mts "$DATA_DIR/pglite" "$1")
}

cmd_cleanup() {
  load_run
  local pids p
  pids="$(for p in $APP_PID $CHROME_PID; do alive "$p" && { descendants "$p"; echo "$p"; }; done || true)"
  for p in $pids; do kill "$p" 2>/dev/null || true; done
  for _ in $(seq 1 20); do
    local left=""; for p in $pids; do alive "$p" && left="$left $p"; done
    [ -z "$left" ] && break; sleep 0.25
  done
  for p in $pids; do alive "$p" && kill -9 "$p" 2>/dev/null || true; done
  rm -rf "$DATA_DIR" "$RUN/chrome" "$RUN/app.pid" "$RUN/chrome.pid" "$RUN/browser.json"
  echo "verify: stopped run $RUN_ID; evidence kept in $EVIDENCE (logs in $RUN/logs)"
  ls -1 "$EVIDENCE" 2>/dev/null | sed 's/^/  /'
}

cmd_env() { load_run; cat "$RUN/run.env"; }

case "${1:-}" in
  launch | doctor | browser | db | cleanup | env) c="$1"; shift; "cmd_$c" "$@" ;;
  *) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
