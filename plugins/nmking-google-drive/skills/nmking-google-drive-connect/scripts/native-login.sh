#!/bin/sh
# Use the same desktop's bundled runtime. Never invoke another user's CLI.
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ ! -x "${CODEX_MCP_NODE_PATH:-}" ]; then
  printf '%s\n' UNAVAILABLE; exit 0
fi
exec "$CODEX_MCP_NODE_PATH" "$(dirname "$0")/native-login.mjs" "$@"
