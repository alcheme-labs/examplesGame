export type VoiceProviderKind = "mock" | "livekit" | "daily" | "agora" | "custom";

export type VoiceRoomStatus = "idle" | "joining" | "connected" | "reconnecting" | "left" | "failed";

export interface VoiceParticipantState {
  id: string;
  displayName: string;
  isLocal: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  connection: "connecting" | "connected" | "disconnected";
}

export interface VoiceRoomSnapshot {
  provider: VoiceProviderKind;
  roomId: string;
  status: VoiceRoomStatus;
  localParticipantId: string;
  isMuted: boolean;
  participants: VoiceParticipantState[];
  error?: string;
}

export interface VoiceRoomJoinInput {
  roomId: string;
  participantId: string;
  displayName: string;
  providerRoomId?: string;
  token?: string;
}

export type VoiceRoomListener = (snapshot: VoiceRoomSnapshot) => void;

export type VoiceDataHandler = (event: {
  payload: Uint8Array;
  participantId: string | null;
  topic: string | null;
}) => void;

export interface VoiceDataChannel {
  publishData(payload: Uint8Array, options: { reliable: boolean; topic: string }): Promise<void>;
  subscribeData(handler: VoiceDataHandler): () => void;
}

export interface VoiceRoomConnection {
  readonly provider: VoiceProviderKind;
  readonly roomId: string;
  readonly dataChannel?: VoiceDataChannel;
  getSnapshot(): VoiceRoomSnapshot;
  subscribe(listener: VoiceRoomListener): () => void;
  setMuted(isMuted: boolean): Promise<void>;
  leave(): Promise<void>;
}

export interface VoiceRoomAdapter {
  readonly provider: VoiceProviderKind;
  joinRoom(input: VoiceRoomJoinInput): Promise<VoiceRoomConnection>;
}

export function summarizeVoiceRoom(snapshot: VoiceRoomSnapshot) {
  const remoteParticipants = snapshot.participants.filter((participant) => !participant.isLocal);
  const speakers = snapshot.participants
    .filter((participant) => participant.isSpeaking)
    .map((participant) => participant.displayName);

  return {
    provider: snapshot.provider,
    roomId: snapshot.roomId,
    status: snapshot.status,
    isMuted: snapshot.isMuted,
    participantCount: snapshot.participants.filter((participant) => participant.connection === "connected").length,
    remoteParticipantCount: remoteParticipants.length,
    speakers,
    error: snapshot.error
  };
}
