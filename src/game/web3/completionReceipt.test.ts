import { describe, expect, it } from "vitest";

import { createCompletionReceipt, isCompletionReceipt } from "./completionReceipt";

describe("completion receipt", () => {
  it("creates a local v2 receipt from a cleared three-player co-op run", () => {
    const receipt = createCompletionReceipt({
      game: "last-ignition",
      matchId: "match-alpha",
      roomId: "room-alpha",
      stageId: "ignite-tower",
      outcome: "cleared",
      hostPeerId: "host",
      snapshotTick: 42,
      participants: [
        { peerId: "player-b", slotIndex: 2, walletAddress: "WalletB" },
        { peerId: "host", slotIndex: 0, walletAddress: "WalletHost", contribution: { damage: 10, objectiveSeconds: 4, revives: 1, scrap: 8 } },
        { peerId: "player-a", slotIndex: 1 },
        { peerId: "host", slotIndex: 0 }
      ],
      completedAt: 200,
      durationSeconds: 120,
      scrap: 44,
      screenshotHash: "sha256:abc"
    });

    expect(receipt.schemaVersion).toBe(2);
    expect(receipt.status).toBe("preview");
    expect(receipt.participants.map((participant) => participant.peerId)).toEqual(["host", "player-a", "player-b"]);
    expect(receipt.participants[0]).toMatchObject({
      peerId: "host",
      slotIndex: 0,
      walletAddress: "WalletHost",
      contribution: { damage: 10, objectiveSeconds: 4, revives: 1, scrap: 8 }
    });
    expect(receipt.participantIds).toEqual(["host", "player-a", "player-b"]);
    expect(receipt.claimPayload).toMatchObject({
      matchId: "match-alpha",
      roomId: "room-alpha",
      stageId: "ignite-tower",
      participantIds: ["host", "player-a", "player-b"],
      totalScrap: 44
    });
    expect(receipt.memoHash).toContain("match-alpha");
    expect(isCompletionReceipt(receipt)).toBe(true);
  });

  it("rejects empty participants, four participants, and fake finalized receipts", () => {
    expect(
      isCompletionReceipt({
        schemaVersion: 2,
        game: "last-ignition",
        matchId: "match-alpha",
        roomId: "room-alpha",
        stageId: "ignite-tower",
        outcome: "cleared",
        participants: [],
        participantIds: [],
        hostPeerId: "host",
        snapshotTick: 0,
        status: "preview",
        completedAt: 200,
        durationSeconds: 120,
        scrap: 44,
        screenshotHash: "sha256:abc",
        memoHash: "sha256:abc",
        claimPayload: {
          matchId: "match-alpha",
          roomId: "room-alpha",
          stageId: "ignite-tower",
          outcome: "cleared",
          participantIds: [],
          totalScrap: 44,
          memoHash: "sha256:abc"
        }
      })
    ).toBe(false);

    expect(() =>
      createCompletionReceipt({
        game: "last-ignition",
        matchId: "match-alpha",
        roomId: "room-alpha",
        stageId: "ignite-tower",
        outcome: "cleared",
        hostPeerId: "host",
        snapshotTick: 1,
        participants: ["a", "b", "c", "d"],
        completedAt: 200,
        durationSeconds: 120,
        scrap: 44,
        screenshotHash: "sha256:abc"
      })
    ).toThrow(/1-3 participants/);

    expect(
      isCompletionReceipt({
        ...createCompletionReceipt({
          game: "last-ignition",
          matchId: "match-alpha",
          roomId: "room-alpha",
          stageId: "ignite-tower",
          outcome: "cleared",
          hostPeerId: "host",
          snapshotTick: 1,
          participants: ["host"],
          completedAt: 200,
          durationSeconds: 120,
          scrap: 44,
          screenshotHash: "sha256:abc"
        }),
        status: "finalized"
      })
    ).toBe(false);
  });

  it("rejects non-canonical or internally inconsistent receipt claims", () => {
    const receipt = createCompletionReceipt({
      game: "last-ignition",
      matchId: "match-alpha",
      roomId: "room-alpha",
      stageId: "ignite-tower",
      outcome: "cleared",
      hostPeerId: "host",
      snapshotTick: 1,
      participants: ["host", "player-a"],
      completedAt: 200,
      durationSeconds: 120,
      scrap: 44,
      screenshotHash: "sha256:abc"
    });

    expect(
      isCompletionReceipt({
        ...receipt,
        hostPeerId: "outsider"
      })
    ).toBe(false);

    expect(
      isCompletionReceipt({
        ...receipt,
        participants: [...receipt.participants].reverse(),
        participantIds: [...receipt.participantIds].reverse(),
        claimPayload: {
          ...receipt.claimPayload,
          participantIds: [...receipt.participantIds].reverse()
        }
      })
    ).toBe(false);

    expect(
      isCompletionReceipt({
        ...receipt,
        claimPayload: {
          ...receipt.claimPayload,
          stageId: "other-stage"
        }
      })
    ).toBe(false);

    expect(
      isCompletionReceipt({
        ...receipt,
        claimPayload: {
          ...receipt.claimPayload,
          memoHash: "sha256:tampered"
        }
      })
    ).toBe(false);
  });
});
