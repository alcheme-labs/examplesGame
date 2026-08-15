import type { AlchemeRoomClaimInput, AlchemeServerClaim } from "./claims";
import type { ExternalProgramSourceMaterialSubmission } from "@alcheme/sdk/runtime/source-materials";
import { readBrowserPlayerSessionToken } from "./playerSession";

export type AlchemeRoomClaimProvider = (input: AlchemeRoomClaimInput) => Promise<AlchemeServerClaim>;
export type AlchemeSourceSubmissionClaimProvider = (
  input: Omit<ExternalProgramSourceMaterialSubmission, "sourceSubmissionClaim">
) => Promise<AlchemeServerClaim>;

export function createBrowserAlchemeRoomClaimProvider(
  endpoint: string,
  fetchImpl: typeof fetch = fetch
): AlchemeRoomClaimProvider {
  const normalizedEndpoint = endpoint.trim();
  if (!normalizedEndpoint) {
    throw new Error("Alcheme room claim endpoint is required");
  }

  return async (input) => {
    const headers = new Headers({ "Content-Type": "application/json" });
    const token = readBrowserPlayerSessionToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const response = await fetchImpl(normalizedEndpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(input)
    });
    if (!response.ok) {
      throw new Error(`Alcheme room claim request failed: ${response.status}`);
    }
    return parseAlchemeServerClaim(await response.json());
  };
}

export function createBrowserAlchemeSourceSubmissionClaimProvider(
  endpoint: string,
  fetchImpl: typeof fetch = fetch
): AlchemeSourceSubmissionClaimProvider {
  const normalizedEndpoint = endpoint.trim();
  if (!normalizedEndpoint) {
    throw new Error("Alcheme source submission claim endpoint is required");
  }
  return async (input) => {
    const headers = new Headers({ "Content-Type": "application/json" });
    const token = readBrowserPlayerSessionToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const response = await fetchImpl(normalizedEndpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ appId: readAppId(input.roomKey), ...input })
    });
    if (!response.ok) {
      throw new Error(`Alcheme source submission claim request failed: ${response.status}`);
    }
    return parseAlchemeServerClaim(await response.json());
  };
}

function parseAlchemeServerClaim(value: unknown): AlchemeServerClaim {
  const candidate = value as Partial<AlchemeServerClaim> | null;
  if (
    !candidate ||
    typeof candidate.payload !== "string" ||
    !candidate.payload.trim() ||
    typeof candidate.signature !== "string" ||
    !candidate.signature.trim()
  ) {
    throw new Error("Alcheme room claim response is invalid");
  }
  return {
    payload: candidate.payload,
    signature: candidate.signature
  };
}

function readAppId(roomKey: string) {
  const match = /^external:([^:]+):/.exec(roomKey);
  if (!match?.[1]) {
    throw new Error("Alcheme external room key is invalid");
  }
  return match[1];
}
