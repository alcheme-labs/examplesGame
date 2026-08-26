#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=release-demo-lib.sh
source "$SCRIPT_DIR/release-demo-lib.sh"

# Canonical Last Ignition Demo release entrypoint. A candidate must already be
# staged as an immutable Git worktree under releases/<full-sha>. The script never
# deletes releases; a failed postflight atomically restores the previous symlink.

DEPLOY_ROOT="${LAST_IGNITION_DEPLOY_ROOT:-/opt/last-ignition-game}"
RELEASE_ROOT="${LAST_IGNITION_RELEASE_ROOT:-$DEPLOY_ROOT/releases}"
CURRENT_LINK="${LAST_IGNITION_CURRENT_LINK:-$DEPLOY_ROOT/current}"
STATE_ROOT="${LAST_IGNITION_STATE_ROOT:-$DEPLOY_ROOT/release-state}"
ENV_FILE="${LAST_IGNITION_ENV_FILE:-/etc/last-ignition-game/game.env}"
SERVICE="${LAST_IGNITION_SERVICE:-last-ignition-game.service}"
NODE_BIN="${LAST_IGNITION_NODE_BIN:-/opt/nodejs/node-v22.23.1-linux-x64/bin/node}"
NPM_BIN="${LAST_IGNITION_NPM_BIN:-$(dirname "$NODE_BIN")/npm}"

fail() { echo "last_ignition_release_failed: $*" >&2; exit 1; }

git_candidate() {
  git -c "safe.directory=$candidate" -C "$candidate" "$@"
}

[[ "$#" -eq 1 ]] || fail "usage: $0 /opt/last-ignition-game/releases/<full-git-sha>"
[[ "${EUID:-$(id -u)}" -eq 0 ]] || fail "run as root"
command -v git >/dev/null 2>&1 || fail "git unavailable"
command -v systemctl >/dev/null 2>&1 || fail "systemctl unavailable"
command -v ss >/dev/null 2>&1 || fail "ss unavailable"
command -v nginx >/dev/null 2>&1 || fail "nginx unavailable"
[[ -x "$NODE_BIN" ]] || fail "pinned Node runtime missing: $NODE_BIN"
[[ -x "$NPM_BIN" ]] || fail "pinned npm runtime missing: $NPM_BIN"
[[ -f "$ENV_FILE" ]] || fail "environment file missing: $ENV_FILE"

candidate="$(realpath "$1")" || fail "candidate path does not resolve"
release_root="$(realpath "$RELEASE_ROOT")" || fail "release root does not resolve"
case "$candidate" in
  "$release_root"/*) ;;
  *) fail "candidate must be inside $release_root" ;;
esac
[[ -d "$candidate/.git" || -f "$candidate/.git" ]] || fail "candidate is not a Git worktree"
release_sha="$(git_candidate rev-parse HEAD)" || fail "candidate Git SHA unavailable"
[[ "$release_sha" =~ ^[0-9a-f]{40}$ ]] || fail "candidate must resolve a full Git SHA"
[[ "$(basename "$candidate")" == "$release_sha" ]] \
  || fail "candidate directory name must equal its full Git SHA"
[[ -z "$(git_candidate status --short --untracked-files=all)" ]] \
  || fail "candidate worktree is dirty"
[[ -L "$CURRENT_LINK" ]] || fail "$CURRENT_LINK must be a symlink; complete the one-time migration first"

nginx_config="$(nginx -T 2>/dev/null)" \
  || fail "unable to read the effective Nginx configuration"
if grep -Eq 'proxy_pass[[:space:]]+http://172\.(1[6-9]|2[0-9]|3[01])\.' <<<"$nginx_config"; then
  fail "host Nginx still contains a Docker bridge proxy_pass"
fi
if grep -Eq 'listen[[:space:]]+127\.0\.0\.1:4320' <<<"$nginx_config"; then
  fail "127.0.0.1:4320 must be owned directly by Docker Compose, not host Nginx"
fi
ss -ltn | grep -Eq '127\.0\.0\.1:4320[[:space:]]' \
  || fail "canonical sidecar ingress 127.0.0.1:4320 is not listening"

previous="$(realpath "$CURRENT_LINK")" || fail "current release symlink is broken"
[[ "$previous" != "$candidate" ]] || fail "candidate is already current; run readiness directly"

cd "$candidate"
export PATH="$(dirname "$NODE_BIN"):/usr/bin:/bin"
"$NPM_BIN" ci
"$NPM_BIN" test
"$NPM_BIN" run test:release
"$NPM_BIN" exec tsc -- --noEmit
"$NPM_BIN" run build

# Preflight proves the candidate's deployed signer matches the canonical app key
# and performs one real signed Knowledge Context read before any symlink switch.
"$NODE_BIN" --env-file="$ENV_FILE" scripts/verify-alcheme-demo-readiness.mjs --attest --skip-game-health

mkdir -p "$STATE_ROOT"
next_link="${CURRENT_LINK}.next.$$"
switched=0
trap last_ignition_release_rollback_on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

ln -s "$candidate" "$next_link"
mv -Tf "$next_link" "$CURRENT_LINK"
switched=1
systemctl restart "$SERVICE"
systemctl is-active --quiet "$SERVICE"
[[ "$(realpath "$CURRENT_LINK")" == "$candidate" ]] \
  || fail "current symlink readback mismatch"
"$NODE_BIN" --env-file="$ENV_FILE" "$CURRENT_LINK/scripts/verify-alcheme-demo-readiness.mjs"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
manifest="$STATE_ROOT/$timestamp-$release_sha.env"
umask 077
printf '%s\n' \
  "release_sha=$release_sha" \
  "release_path=$candidate" \
  "previous_path=$previous" \
  "service=$SERVICE" \
  "released_at=$timestamp" \
  "readiness=passed" >"$manifest"

switched=0
echo "last_ignition_release_ok=$release_sha"
echo "last_ignition_release_manifest=$manifest"
echo "last_ignition_previous_release=$previous"
