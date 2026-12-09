#!/bin/sh
# Starts the Plannotator Inbox, over Tailscale when the container is signed in
# to it and on loopback alone otherwise (claude-docs/docker.md). Always exits 0,
# so a missing or signed-out Tailscale cannot stop the container starting.
if tailscale status --json 2>/dev/null | grep -q '"BackendState"[[:space:]]*:[[:space:]]*"Running"'; then
  flags='--tailscale'
else
  flags=''
fi
# shellcheck disable=SC2086
plannotator inbox --background --no-open $flags ||
  echo 'The Plannotator Inbox did not start; run: plannotator inbox --background --no-open'
exit 0
