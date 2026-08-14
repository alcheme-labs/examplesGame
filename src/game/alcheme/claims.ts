export interface AlchemeServerClaim {
  payload: string;
  signature: string;
}

export interface AlchemeRoomClaimInput {
  externalAppId: string;
  roomType: string;
  externalRoomId: string;
  walletPubkey: string;
}

export type AlchemeClaimResolver<Input> =
  | AlchemeServerClaim
  | ((input: Input) => Promise<AlchemeServerClaim | undefined>)
  | undefined;

export function resolveAlchemeClaim<Input>(
  claim: AlchemeClaimResolver<Input>,
  input: Input
): Promise<AlchemeServerClaim | undefined> {
  if (!claim) {
    return Promise.resolve(undefined);
  }

  if (typeof claim === "function") {
    return claim(input);
  }

  return Promise.resolve(claim);
}
