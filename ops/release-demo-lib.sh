#!/usr/bin/env bash

# Shared by the release entrypoint and its rollback contract test. The caller
# owns CURRENT_LINK, previous, next_link, switched, and SERVICE.
last_ignition_release_rollback_on_exit() {
  local exit_code=$?
  if [[ "${switched:-0}" -eq 1 ]]; then
    local rollback_link="${CURRENT_LINK}.rollback.$$"
    ln -s "$previous" "$rollback_link"
    mv -Tf "$rollback_link" "$CURRENT_LINK"
    systemctl restart "$SERVICE" || true
    echo "last_ignition_release_rolled_back_to=$previous" >&2
  fi
  if [[ -n "${next_link:-}" ]]; then
    rm -f "$next_link"
  fi
  exit "$exit_code"
}
