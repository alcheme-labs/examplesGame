import { generateKeyPairSync, sign } from "node:crypto";
import { Buffer as NodeBuffer } from "node:buffer";

import bs58 from "bs58";
import { describe, expect, it } from "vitest";

import { createPlayerSessionStore } from "./playerSessions";

function createWallet() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  return {
    privateKey,
    publicKey: bs58.encode(spki.subarray(spki.length - 32))
  };
}

function createStore() {
  let current = 1_000_000;
  let tokenIndex = 0;
  const store = createPlayerSessionStore({
    audience: "http://game.test",
    now: () => current,
    randomToken: () => `token-${++tokenIndex}`,
    challengeTtlMs: 1_000,
    sessionTtlMs: 10_000
  });
  return {
    store,
    advance(ms: number) {
      current += ms;
    }
  };
}

describe("player session store", () => {
  it("issues a wallet-bound challenge and authorizes its signed bearer session", () => {
    const wallet = createWallet();
    const { store } = createStore();
    const challenge = store.issueChallenge(wallet.publicKey);
    const signature = sign(null, NodeBuffer.from(challenge.message), wallet.privateKey).toString("base64");

    const verified = store.verifyChallenge({
      challengeId: challenge.challengeId,
      walletPubkey: wallet.publicKey,
      signature
    });
    const requestSession = store.getRequestSession(new Request("http://game.test/api/player-session", {
      headers: { Authorization: `Bearer ${verified.token}` }
    }));

    expect(challenge.message).toContain(`wallet=${wallet.publicKey}`);
    expect(requestSession.walletPubkey).toBe(wallet.publicKey);
    expect(requestSession.expiresAt).toBeGreaterThan(requestSession.issuedAt);
  });

  it("consumes challenges once and rejects replay", () => {
    const wallet = createWallet();
    const { store } = createStore();
    const challenge = store.issueChallenge(wallet.publicKey);
    const signature = sign(null, NodeBuffer.from(challenge.message), wallet.privateKey).toString("base64");
    const input = { challengeId: challenge.challengeId, walletPubkey: wallet.publicKey, signature };

    store.verifyChallenge(input);

    expect(() => store.verifyChallenge(input)).toThrowError("Player session challenge expired.");
  });

  it("rejects forged signatures and wallet substitution", () => {
    const wallet = createWallet();
    const attacker = createWallet();
    const { store } = createStore();
    const challenge = store.issueChallenge(wallet.publicKey);
    const forgedSignature = sign(null, NodeBuffer.from(challenge.message), attacker.privateKey).toString("base64");

    expect(() => store.verifyChallenge({
      challengeId: challenge.challengeId,
      walletPubkey: wallet.publicKey,
      signature: forgedSignature
    })).toThrowError("Player session signature is invalid.");

    const secondChallenge = store.issueChallenge(wallet.publicKey);
    const secondSignature = sign(null, NodeBuffer.from(secondChallenge.message), wallet.privateKey).toString("base64");
    expect(() => store.verifyChallenge({
      challengeId: secondChallenge.challengeId,
      walletPubkey: attacker.publicKey,
      signature: secondSignature
    })).toThrowError("Challenge wallet does not match.");
  });

  it("expires challenges and sessions", () => {
    const wallet = createWallet();
    const { store, advance } = createStore();
    const challenge = store.issueChallenge(wallet.publicKey);
    const signature = sign(null, NodeBuffer.from(challenge.message), wallet.privateKey).toString("base64");
    advance(1_001);
    expect(() => store.verifyChallenge({
      challengeId: challenge.challengeId,
      walletPubkey: wallet.publicKey,
      signature
    })).toThrowError("Player session challenge expired.");

    const fresh = store.issueChallenge(wallet.publicKey);
    const freshSignature = sign(null, NodeBuffer.from(fresh.message), wallet.privateKey).toString("base64");
    const verified = store.verifyChallenge({
      challengeId: fresh.challengeId,
      walletPubkey: wallet.publicKey,
      signature: freshSignature
    });
    advance(10_001);
    expect(() => store.getSession(verified.token)).toThrowError("Player session is invalid or expired.");
  });
});
