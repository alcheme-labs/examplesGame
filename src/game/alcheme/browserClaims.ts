import type { AlchemeRoomClaimInput, AlchemeServerClaim } from "./claims";
import { readBrowserPlayerSessionToken } from "./playerSession";

export type AlchemeRoomClaimProvider = (input: AlchemeRoomClaimInput) => Promise<AlchemeServerClaim>;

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
