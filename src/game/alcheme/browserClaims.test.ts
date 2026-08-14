import { afterEach, describe, expect, it, vi } from "vitest";

import { createBrowserAlchemeRoomClaimProvider } from "./browserClaims";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  } as Response;
}

describe("browser Alcheme room claim provider", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("posts the room tuple to the configured external-program server endpoint", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      return jsonResponse({ payload: "claim-payload", signature: "claim-signature" });
    }) as unknown as typeof fetch;
    const provider = createBrowserAlchemeRoomClaimProvider("/api/alcheme-room-claim", fetchImpl);

    await expect(
      provider({
        externalAppId: "last-ignition",
        roomType: "party",
        externalRoomId: "room-alpha",
        walletPubkey: "wallet-111"
      })
    ).resolves.toEqual({
      payload: "claim-payload",
      signature: "claim-signature"
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/alcheme-room-claim");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-alpha",
      walletPubkey: "wallet-111"
    });
  });

  it("attaches the wallet-bound player session to same-origin claim requests", async () => {
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: vi.fn(() => "player-session-token")
      }
    });
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit = {}) => {
      expect(new Headers(init.headers).get("Authorization")).toBe("Bearer player-session-token");
      return jsonResponse({ payload: "claim-payload", signature: "claim-signature" });
    }) as unknown as typeof fetch;

    await createBrowserAlchemeRoomClaimProvider("/api/alcheme-room-claim", fetchImpl)({
      externalAppId: "last-ignition",
      roomType: "party",
      externalRoomId: "room-alpha",
      walletPubkey: "wallet-111"
    });
  });

  it("rejects failed or malformed claim responses", async () => {
    await expect(
      createBrowserAlchemeRoomClaimProvider(
        "/api/alcheme-room-claim",
        vi.fn(async () => jsonResponse({ error: "claim_denied" }, 403)) as unknown as typeof fetch
      )({
        externalAppId: "last-ignition",
        roomType: "party",
        externalRoomId: "room-alpha",
        walletPubkey: "wallet-111"
      })
    ).rejects.toThrow("Alcheme room claim request failed: 403");

    await expect(
      createBrowserAlchemeRoomClaimProvider(
        "/api/alcheme-room-claim",
        vi.fn(async () => jsonResponse({ payload: "claim-payload" })) as unknown as typeof fetch
      )({
        externalAppId: "last-ignition",
        roomType: "party",
        externalRoomId: "room-alpha",
        walletPubkey: "wallet-111"
      })
    ).rejects.toThrow("Alcheme room claim response is invalid");
  });
});
