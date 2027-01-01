#!/usr/bin/env bash
# Runs every test against a local copy of the site.
#
#   ./tests/run.sh
#
# Starts a static server on a free port, runs the suite against it, and shuts
# the server down again. Exit code 0 means every check passed.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-8299}"

# A page that loads a changed stylesheet or script under its old ?v= stamp
# gets the cached old copy in visitors' browsers. Caught here, before a push.
node tools-version.js --check

export NODE_PATH="${NODE_PATH:-/opt/node22/lib/node_modules}"
# Browsers started by the tests reach nothing but localhost (tests/no-outside.js).
export NODE_OPTIONS="${NODE_OPTIONS:-} --require $PWD/tests/no-outside.js"

node tests/server.js "$PORT" >/dev/null 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

# Wait for the server rather than guessing at a sleep.
for _ in $(seq 1 40); do
  if curl -sf "http://localhost:$PORT/" >/dev/null; then break; fi
  sleep 0.25
done

BASE="http://localhost:$PORT" node tests/join.spec.js
BASE="http://localhost:$PORT" node tests/analytics.spec.js
BASE="http://localhost:$PORT" node tests/seo.spec.js
BASE="http://localhost:$PORT" node tests/navigation.spec.js
BASE="http://localhost:$PORT" node tests/provera.spec.js
node tests/videos.spec.js
node tests/jutro.spec.js
node tests/cuvar.spec.js
