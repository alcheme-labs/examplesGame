import { describe, expect, it } from "vitest";

import { createCompletionReceipt } from "../web3/completionReceipt";
import { createRunResultMemo, decodeRunResultMemo, encodeRunResultMemo, isRunResultMemo } from "./solanaMatch";

describe("Solana match adapter boundary", () => {
  it("creates a stable sorted result memo for on-chain receipts", () => {
    const memo = createRunResultMemo({
      cluster: "devnet",
      matchId: "match-alpha",
      result: {
        stageId: "stabilize-gates",
        outcome: "cleared",
        durationSeconds: 92.4,
        scrap: 306.8,
        completedAt: 180.2,
        participants: ["guest-wallet", "host-wallet", "guest-wallet"]
      }
    });

    expect(memo).toEqual({
      app: "last-ignition",
      protocol: "coop-result",
      version: 1,
      matchId: "match-alpha",
      cluster: "devnet",
      stageId: "stabilize-gates",
      outcome: "cleared",
      durationSeconds: 92,
      scrap: 306,
      participants: ["guest-wallet", "host-wallet"],
      completedAt: 180
    });
  });

  it("roundtrips encoded result memos", () => {
    const memo = createRunResultMemo({
      cluster: "localnet",
      matchId: "match-beta",
      result: {
        stageId: "restore-ring",
        outcome: "failed",
        durationSeconds: 12,
        scrap: 3,
        completedAt: 500,
        participants: ["host-wallet"]
      }
    });

    expect(decodeRunResultMemo(encodeRunResultMemo(memo))).toEqual(memo);
  });

  it("converts completion receipt into a run result memo", () => {
    const receipt = createCompletionReceipt({
      game: "last-ignition",
      matchId: "match-alpha",
      roomId: "room-alpha",
      stageId: "ignite-tower",
      outcome: "cleared",
      hostPeerId: "host",
      snapshotTick: 7,
      participants: [
        { peerId: "host", slotIndex: 0 },
        { peerId: "guest", slotIndex: 1 }
      ],
      completedAt: 200,
      durationSeconds: 120,
      scrap: 44,
      screenshotHash: "sha256:abc"
    });

    const memo = createRunResultMemo({
      cluster: "devnet",
      matchId: receipt.matchId,
      result: receipt
    });

    expect(memo).toMatchObject({
      app: "last-ignition",
      protocol: "coop-result",
      cluster: "devnet",
      matchId: "match-alpha",
      stageId: "ignite-tower",
      participants: ["guest", "host"]
    });
  });

  it("rejects unknown clusters and malformed memo payloads", () => {
    expect(
      isRunResultMemo({
        app: "last-ignition",
        protocol: "coop-result",
        version: 1,
        matchId: "match-alpha",
        cluster: "mainnet",
        stageId: "restore-ring",
        outcome: "cleared",
        durationSeconds: 10,
        scrap: 1,
        participants: ["host-wallet"],
        completedAt: 20
      })
    ).toBe(false);

    expect(decodeRunResultMemo("{")).toBeNull();
  });

  it("rejects negative or fractional on-chain counters", () => {
    expect(
      isRunResultMemo({
        app: "last-ignition",
        protocol: "coop-result",
        version: 1,
        matchId: "match-alpha",
        cluster: "devnet",
        stageId: "restore-ring",
        outcome: "cleared",
        durationSeconds: -1,
        scrap: 1,
        participants: ["host-wallet"],
        completedAt: 20
      })
    ).toBe(false);

    expect(
      isRunResultMemo({
        app: "last-ignition",
        protocol: "coop-result",
        version: 1,
        matchId: "match-alpha",
        cluster: "devnet",
        stageId: "restore-ring",
        outcome: "cleared",
        durationSeconds: 10,
        scrap: 1.5,
        participants: ["host-wallet"],
        completedAt: 20
      })
    ).toBe(false);
  });
});
