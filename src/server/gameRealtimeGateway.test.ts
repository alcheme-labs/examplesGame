import { describe, expect, it } from "vitest";

import { createGameRealtimeGateway } from "./gameRealtimeGateway";

describe("game realtime gateway tickets", () => {
  it("binds a ticket to canonical room membership and consumes it once", () => {
    const gateway = createGameRealtimeGateway({
      publicOrigin: "https://game.test",
      now: () => 1_000,
      randomToken: () => "a".repeat(24)
    });

    const issued = gateway.issueTicket({
      roomId: "room-1",
      member: {
        walletPubkey: "wallet-1",
        displayName: "Host",
        role: "host"
      }
    });

    expect(issued).toMatchObject({ roomId: "room-1", peerId: "host", role: "host" });
    expect(gateway.consumeTicket(issued.ticket)).toMatchObject({
      roomId: "room-1",
      walletPubkey: "wallet-1",
      peerId: "host",
      role: "host"
    });
    expect(() => gateway.consumeTicket(issued.ticket)).toThrow("invalid, expired, or already used");
    gateway.close();
  });

  it("rejects expired tickets and derives a stable non-wallet guest peer id", () => {
    let current = 1_000;
    const gateway = createGameRealtimeGateway({
      publicOrigin: "https://game.test",
      now: () => current,
      ticketTtlMs: 50,
      randomToken: () => "b".repeat(24)
    });
    const issued = gateway.issueTicket({
      roomId: "room-1",
      member: {
        walletPubkey: "wallet-guest",
        displayName: "Morrow",
        role: "member"
      }
    });

    expect(issued.peerId).toMatch(/^player-[a-f0-9]{12}$/);
    expect(JSON.stringify(issued)).not.toContain("wallet-guest");
    current = 1_051;
    expect(() => gateway.consumeTicket(issued.ticket)).toThrow("invalid, expired, or already used");
    gateway.close();
  });
});
