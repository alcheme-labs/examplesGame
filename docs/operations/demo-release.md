# Last Ignition Demo release

This is the only supported release path for the Demo Game. Its durable exit gate
is one signed `last-ignition -> Circle 247 -> PRIVATE_SIDECAR -> Knowledge
Context` readback using the same private key loaded by the Game service.

## Runtime ownership

- The Alcheme deployment owns the implementation and routing behind
  `127.0.0.1:4320`; the Game release does not choose that topology.
- The Game service consumes `http://127.0.0.1:4320/api/v1`.
- The Game release never inspects, reloads, or rewrites host Nginx and never
  restarts or recreates Alcheme containers.
- `external_apps.server_public_key` remains the canonical registered runtime key.
- `config.serverKeyVerification` records proof-of-possession metadata; it never
  stores a private key or proof signature.

The loopback endpoint is an external dependency of the Game. A listening socket
is only the first check; the signed readiness probe proves that it reaches the
expected private sidecar with the expected registration and Circle binding.

## Registration

The Owner wallet assertion and server-key proof are separate authorities:

1. Prepare the exact sandbox manifest, including the Owner wallet and public key.
2. On the Game server, run:

   ```bash
   npm run alcheme:proof -- --manifest /path/to/registration-manifest.json
   ```

3. Paste only `serverKeyProof` into the Developer Portal.
4. The Portal signs the same manifest hash with the Owner wallet.
5. Bind the Primary Circle through the existing Circle flow.
6. Run `npm run alcheme:readiness`; registration is not complete until it passes.

The API rejects a missing proof, an unrelated key, a different manifest, an
expired proof, and reuse that would overwrite an existing app ID.

For a legacy row whose registered public key is already correct, run
`npm run alcheme:attest`. This only verifies possession of the current key; it
does not rotate the key or alter Circle bindings.

## External dependency preflight

Before a Game release, verify the existing endpoint without changing its owner:

```bash
ss -ltn | grep '127.0.0.1:4320'
curl -fsS http://127.0.0.1:4320/api/v1/external-apps/last-ignition/integration-status
npm run alcheme:readiness
```

If this dependency fails, stop the Game release and repair Alcheme in its own
separate operational workflow. Do not change Nginx, Docker, Alcheme images, or
Alcheme data from the Game release procedure.

The Game release script requires `current` to be a symlink. If it is currently a
directory, stop and migrate it to an immutable release directory only after a
backup and exact `git rev-parse HEAD` readback.

## Every Game release

Stage a clean detached worktree named by its full commit SHA under
`/opt/last-ignition-game/releases/`. Then run exactly:

```bash
sudo /opt/last-ignition-game/releases/<full-40-character-sha>/ops/release-demo.sh \
  /opt/last-ignition-game/releases/<full-40-character-sha>
```

The script performs `npm ci`, tests, release-specific negative tests, typecheck,
build, signer fingerprint comparison, optional legacy attestation, a real signed
Knowledge Context preflight, atomic symlink switch, systemd restart, public Game
health readback, and a second signed postflight. A failed postflight restores the
previous symlink and restarts the previous release. Releases are retained; the
script does not delete them. It does not deploy or reconfigure Alcheme.

Release evidence is written under `/opt/last-ignition-game/release-state/` with
mode `0600` and records the target SHA, previous path, service, time, and result.

## Monitoring

Install the checked-in oneshot and timer, then enable the timer:

```bash
sudo install -m 0644 ops/last-ignition-alcheme-readiness.service /etc/systemd/system/
sudo install -m 0644 ops/last-ignition-alcheme-readiness.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now last-ignition-alcheme-readiness.timer
sudo systemctl start last-ignition-alcheme-readiness.service
sudo journalctl -u last-ignition-alcheme-readiness.service -n 20 --no-pager
```

The probe runs every five minutes and emits one JSON record. Failures have stable
codes including `registered_server_key_fingerprint_mismatch`,
`registered_server_key_unverified`, `knowledge_context_smoke_failed`,
`knowledge_context_wrong_node_role`, and `game_health_readback_failed`.

## Non-goals

- No private Sidecar URL or key enters browser configuration.
- No alternate admin or database writer is introduced for Circle binding.
- The attestation path cannot change the registered public key.
- A Game release never deploys or reconfigures Alcheme.
- A healthy container or HTTP 200 alone is not release acceptance.
