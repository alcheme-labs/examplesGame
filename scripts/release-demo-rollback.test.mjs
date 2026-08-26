import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

const rollbackLibrary = resolve("ops/release-demo-lib.sh");
const releaseEntrypoint = resolve("ops/release-demo.sh");

describe("Demo release rollback", () => {
  it("treats the Alcheme sidecar ingress as an external dependency", () => {
    const source = readFileSync(releaseEntrypoint, "utf8");
    expect(source).not.toContain("nginx -T 2>/dev/null");
    expect(source).not.toContain("command -v nginx");
    expect(source).not.toContain("systemctl reload nginx");
    expect(source).toContain(
      "canonical sidecar ingress 127.0.0.1:4320 is not listening",
    );
    expect(source).toContain(
      "scripts/verify-alcheme-demo-readiness.mjs --attest --skip-game-health",
    );
  });

  it("trusts only the validated candidate path for root Git readback", () => {
    const source = readFileSync(releaseEntrypoint, "utf8");
    expect(source).toContain(
      'git -c "safe.directory=$candidate" -C "$candidate" "$@"',
    );
    expect(source).toContain('release_sha="$(git_candidate rev-parse HEAD)"');
    expect(source).toContain(
      'git_candidate status --short --untracked-files=all',
    );
    expect(source).not.toContain('git config --global --add safe.directory');
  });

  it("restores the previous symlink and restarts the service on exit failure", () => {
    const root = mkdtempSync(join(tmpdir(), "last-ignition-rollback-"));
    const previous = join(root, "previous");
    const candidate = join(root, "candidate");
    const current = join(root, "current");
    const restartMarker = join(root, "restart-marker");
    execFileSync("mkdir", [previous, candidate]);
    execFileSync("ln", ["-s", candidate, current]);
    const harness = join(root, "rollback-harness.sh");
    writeFileSync(harness, `
set -euo pipefail
source ${shellQuote(rollbackLibrary)}
mv() {
  if [[ "$1" == "-Tf" ]]; then
    command rm -f "$3"
    command mv -f "$2" "$3"
    return
  fi
  command mv "$@"
}
systemctl() {
  printf '%s\\n' "$*" >${shellQuote(restartMarker)}
}
CURRENT_LINK=${shellQuote(current)}
previous=${shellQuote(previous)}
next_link="\${CURRENT_LINK}.next"
SERVICE=last-ignition-game.service
switched=1
trap last_ignition_release_rollback_on_exit EXIT
exit 97
`);

    const result = spawnSync("bash", [harness], { encoding: "utf8" });
    expect(result.status).toBe(97);
    expect(readlinkSync(current)).toBe(previous);
    expect(execFileSync("sh", ["-c", `cat ${shellQuote(restartMarker)}`], {
      encoding: "utf8",
    }).trim()).toBe("restart last-ignition-game.service");
    expect(result.stderr).toContain(
      `last_ignition_release_rolled_back_to=${previous}`,
    );
  });
});

function shellQuote(value) {
  return `'${String(value).replaceAll("'", `'\\''`)}'`;
}
