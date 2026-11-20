#!/bin/sh
# Start the web app at http://localhost:3000 using the Node.js bundled in ../.tools
cd "$(dirname "$0")"
export PATH="$PWD/../.tools/node/bin:$PATH"
exec npx next dev -p 3000 "$@"
