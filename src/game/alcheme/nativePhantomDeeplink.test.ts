import bs58 from "bs58";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";

import {
  buildNativePhantomSignMessageRequestId,
  buildPhantomConnectUrl,
  buildPhantomProviderMethodUrl,
  decryptPhantomConnectCallback,
  decryptPhantomProviderCallback,
  encryptPhantomPayload,
  resolveNativePhantomTransportUrl
} from "./nativePhantomDeeplink";

describe("Phantom native deeplink contract", () => {
  it("correlates sign callbacks to the exact server challenge", async () => {
    const first = await buildNativePhantomSignMessageRequestId(new TextEncoder().encode("challenge-one"));
    const repeated = await buildNativePhantomSignMessageRequestId(new TextEncoder().encode("challenge-one"));
    const different = await buildNativePhantomSignMessageRequestId(new TextEncoder().encode("challenge-two"));

    expect(first).toBe(repeated);
    expect(first).not.toBe(different);
    expect(first).toMatch(/^signMessage-[a-f0-9]{64}$/);
  });

  it("builds encrypted Phantom connect and signMessage requests with a Last Ignition callback", () => {
    const dapp = nacl.box.keyPair();
    const phantom = nacl.box.keyPair();
    const sharedSecret = nacl.box.before(phantom.publicKey, dapp.secretKey);
    const connect = buildPhantomConnectUrl({
      appUrl: "https://game-demo.alcheme.site",
      cluster: "devnet",
      redirectUrl: "lastignition://wallet/callback",
      dappEncryptionPublicKey: bs58.encode(dapp.publicKey),
      requestId: "connect-1"
    });
    const sign = buildPhantomProviderMethodUrl({
      method: "signMessage",
      redirectUrl: "lastignition://wallet/callback",
      dappEncryptionPublicKey: bs58.encode(dapp.publicKey),
      sharedSecret,
      payload: { session: "session-1", message: bs58.encode(new Uint8Array([1, 2, 3])), display: "utf8" },
      requestId: "sign-1"
    });

    expect(connect.origin).toBe("https://phantom.app");
    expect(connect.pathname).toBe("/ul/v1/connect");
    expect(new URL(connect.searchParams.get("redirect_link")!).protocol).toBe("lastignition:");
    expect(sign.pathname).toBe("/ul/v1/signMessage");
    expect(sign.searchParams.get("nonce")).toBeTruthy();
    expect(sign.searchParams.get("payload")).toBeTruthy();
    expect(resolveNativePhantomTransportUrl(sign).toString()).toMatch(/^phantom:\/\/v1\/signMessage\?/);
  });

  it("decrypts authenticated connect and provider callbacks", () => {
    const dapp = nacl.box.keyPair();
    const phantom = nacl.box.keyPair();
    const sharedSecret = nacl.box.before(dapp.publicKey, phantom.secretKey);
    const walletPublicKey = bs58.encode(Uint8Array.from({ length: 32 }, (_, index) => index + 1));
    const connectEncrypted = encryptPhantomPayload({
      payload: { public_key: walletPublicKey, session: "session-1" },
      sharedSecret
    });
    const connectCallback = new URL("lastignition://wallet/callback");
    connectCallback.searchParams.set("request_id", "connect-1");
    connectCallback.searchParams.set("phantom_encryption_public_key", bs58.encode(phantom.publicKey));
    connectCallback.searchParams.set("nonce", connectEncrypted.nonce);
    connectCallback.searchParams.set("data", connectEncrypted.data);

    expect(decryptPhantomConnectCallback({
      callbackUrl: connectCallback.toString(),
      dappEncryptionSecretKey: dapp.secretKey
    })).toMatchObject({ requestId: "connect-1", publicKey: walletPublicKey, session: "session-1" });

    const signature = Uint8Array.from({ length: 64 }, (_, index) => index + 2);
    const providerEncrypted = encryptPhantomPayload({
      payload: { signature: bs58.encode(signature) },
      sharedSecret
    });
    const providerCallback = new URL("lastignition://wallet/callback");
    providerCallback.searchParams.set("request_id", "sign-1");
    providerCallback.searchParams.set("nonce", providerEncrypted.nonce);
    providerCallback.searchParams.set("data", providerEncrypted.data);

    expect(decryptPhantomProviderCallback({
      callbackUrl: providerCallback.toString(),
      sharedSecret
    })).toEqual({ requestId: "sign-1", payload: { signature: bs58.encode(signature) } });
  });

  it("fails closed on user rejection and tampered encrypted callbacks", () => {
    const rejected = new URL("lastignition://wallet/callback");
    rejected.searchParams.set("errorCode", "4001");
    rejected.searchParams.set("errorMessage", "User rejected the request");
    expect(() => decryptPhantomProviderCallback({
      callbackUrl: rejected.toString(),
      sharedSecret: new Uint8Array(32)
    })).toThrow(expect.objectContaining({ code: "4001" }));

    const encrypted = encryptPhantomPayload({
      payload: { signature: "not-authoritative" },
      sharedSecret: new Uint8Array(32)
    });
    const tampered = new URL("lastignition://wallet/callback");
    tampered.searchParams.set("nonce", encrypted.nonce);
    tampered.searchParams.set("data", `${encrypted.data.slice(0, -1)}${encrypted.data.endsWith("1") ? "2" : "1"}`);
    expect(() => decryptPhantomProviderCallback({
      callbackUrl: tampered.toString(),
      sharedSecret: new Uint8Array(32)
    })).toThrow(expect.objectContaining({ code: "native_wallet_callback_decryption_failed" }));
  });
});
