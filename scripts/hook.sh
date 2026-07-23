#!/bin/sh
if [ -z "${AGENT_WAIT_SPONSOR_DATA_DIR:-}" ]; then
  AGENT_WAIT_SPONSOR_DATA_DIR="$HOME/.agent-wait-sponsor"
  export AGENT_WAIT_SPONSOR_DATA_DIR
fi
if command -v node >/dev/null 2>&1; then
  node "$PLUGIN_ROOT/scripts/agent-wait-sponsor.mjs" hook "$1" || printf '{}\n'
else
  printf '{}\n'
fi
