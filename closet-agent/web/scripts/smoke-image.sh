#!/usr/bin/env bash
# Smoke test of a running app built for the cloud (the Docker image, or `node .next/standalone/server.js`), run in
# local mode (no CLOSET_CLOUD): every API route that uses native modules (sharp, onnxruntime) must load. Each request
# is harmless and returns early (400/404) after the route's code has loaded; a 500 means a module or file is missing
# from the image. No Claude calls, no database, no cloud. Used by .github/workflows/deploy.yml before pushing.
#   scripts/smoke-image.sh http://127.0.0.1:3000
set -u
BASE="${1:?usage: smoke-image.sh <base url>}"
fail=0

check() { # <expected status> <method> <path> [json body]
  local want="$1" method="$2" path="$3" body="${4:-}" got
  if [ -n "$body" ]; then
    got="$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 -X "$method" -H 'Content-Type: application/json' -d "$body" "$BASE$path")"
  else
    got="$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 -X "$method" "$BASE$path")"
  fi
  if [ "$got" = "$want" ]; then echo "ok    $method $path -> $got"; else echo "FAIL  $method $path -> $got (want $want)"; fail=1; fi
}

for _ in $(seq 1 60); do # wait until the server answers
  curl -s -o /dev/null --max-time 2 "$BASE/login" && break
  sleep 1
done

check 200 GET /login
check 400 POST /api/ootd '{"image":"aGVsbG8="}'                       # not an image: sharp says so (route loaded)
check 400 POST /api/ootd/finalize '{"draftId":"x","itemIds":"no"}'     # collage route (cut-out model) loaded
check 400 POST /api/chat '{"messages":[]}'                             # chat route loaded
check 404 GET /api/recommendations/not-a-collage.jpg                   # recommendation route loaded

exit $fail
