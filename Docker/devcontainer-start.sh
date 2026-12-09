#!/bin/sh
# The devcontainer service's command, run by ensure-deps.sh. Starts the
# forwarder that lets the host reach the Plannotator Inbox, then idles as the
# container's main process; the editor runs `npm run dev` itself.
#
# The forwarder starts here, not from devcontainer.json's `postStartCommand`,
# because a process a lifecycle hook leaves behind does not reliably survive the
# Dev Containers CLI. The loop restarts it if it ever exits.
(
  while :; do
    node /app/Docker/tcp-forward.cjs 43502 43501
    sleep 1
  done
) &

# Tailscale, so the Inbox can be served over the owner's tailnet. Userspace
# networking needs no capability or TUN device; root runs the daemon and `node`
# is made its operator, so `tailscale` needs no sudo. State is kept in the
# mounted Docker/tailscale-home, so a rebuild keeps the same device.
(
  while :; do
    sudo -n tailscaled --tun=userspace-networking --statedir=/var/lib/tailscale
    sleep 1
  done
) &
# Once the daemon has loaded its state: with TS_AUTHKEY set and the node signed
# out, sign in, otherwise make node the operator. `up` runs as root and names
# the operator itself, since `up` refuses to drop a setting it is not given.
# Nothing here stops the container starting; /tmp/tailscale-start.log says why
# a sign-in failed.
(
  for _ in $(seq 60); do
    tailscale status --json 2>/dev/null | grep -q '"BackendState"[[:space:]]*:[[:space:]]*"\(NeedsLogin\|NeedsMachineAuth\|Stopped\|Starting\|Running\)"' && break
    sleep 1
  done
  if [ -n "${TS_AUTHKEY:-}" ] && ! tailscale status --json 2>/dev/null | grep -q '"BackendState"[[:space:]]*:[[:space:]]*"Running"'; then
    sudo -n tailscale up --operator=node --auth-key="$TS_AUTHKEY" --hostname=sorrel-devcontainer || true
  else
    sudo -n tailscale set --operator=node || true
  fi
  # Once signed in (now, or from saved state), publish the Inbox: this starts
  # it published, or asks the running one to publish. Gives up after a minute.
  for _ in $(seq 60); do
    if tailscale status --json 2>/dev/null | grep -q '"BackendState"[[:space:]]*:[[:space:]]*"Running"'; then
      sh /app/Docker/inbox-start.sh || true
      break
    fi
    sleep 1
  done
) >/tmp/tailscale-start.log 2>&1 &

# Git without an editor: VS Code would copy the host's ~/.gitconfig and forward
# its SSH agent, so with VS Code closed these do it (claude-docs/docker.md). An
# existing ~/.gitconfig, VS Code's copy included, is left alone.
[ -e ~/.gitconfig ] || [ ! -f ~/.host-gitconfig ] || cp ~/.host-gitconfig ~/.gitconfig
# Docker Desktop's forwarded agent socket arrives owned by root.
[ ! -S /run/host-services/ssh-auth.sock ] || sudo -n chmod a+rw /run/host-services/ssh-auth.sock || true

exec sleep infinity
