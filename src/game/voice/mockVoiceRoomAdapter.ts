import {
  type VoiceParticipantState,
  type VoiceProviderKind,
  type VoiceRoomAdapter,
  type VoiceRoomConnection,
  type VoiceRoomJoinInput,
  type VoiceRoomListener,
  type VoiceRoomSnapshot,
  type VoiceRoomStatus
} from "./voiceRoomAdapter";

export interface MockVoiceRoomConnection extends VoiceRoomConnection {
  setLocalSpeaking(isSpeaking: boolean): Promise<void>;
}

export interface MockVoiceRoomAdapterOptions {
  provider?: VoiceProviderKind;
  failNextJoin?: boolean;
}

interface MockRoom {
  roomId: string;
  participants: Map<string, Omit<VoiceParticipantState, "isLocal">>;
  connections: Set<MockConnection>;
}

interface MockConnection {
  participantId: string;
  listeners: Set<VoiceRoomListener>;
  status: VoiceRoomStatus;
}

export function createMockVoiceRoomAdapter(options: VoiceProviderKind | MockVoiceRoomAdapterOptions = "mock"): VoiceRoomAdapter {
  const normalized = normalizeOptions(options);
  const provider = normalized.provider ?? "mock";
  let failNextJoin = Boolean(normalized.failNextJoin);
  const rooms = new Map<string, MockRoom>();

  return {
    provider,
    async joinRoom(input: VoiceRoomJoinInput): Promise<MockVoiceRoomConnection> {
      if (failNextJoin) {
        failNextJoin = false;
        throw new Error(`Mock voice room join failed for ${input.roomId}`);
      }

      const room = getRoom(rooms, input.roomId);
      const connection: MockConnection = {
        participantId: input.participantId,
        listeners: new Set(),
        status: "connected"
      };

      room.participants.set(input.participantId, {
        id: input.participantId,
        displayName: input.displayName,
        isMuted: false,
        isSpeaking: false,
        connection: "connected"
      });
      room.connections.add(connection);

      const api: MockVoiceRoomConnection = {
        provider,
        roomId: input.roomId,
        getSnapshot: () => buildSnapshot(provider, room, connection),
        subscribe(listener: VoiceRoomListener) {
          connection.listeners.add(listener);
          listener(buildSnapshot(provider, room, connection));
          return () => {
            connection.listeners.delete(listener);
          };
        },
        async setMuted(isMuted: boolean) {
          const participant = room.participants.get(input.participantId);
          if (!participant || connection.status === "left") {
            return;
          }

          room.participants.set(input.participantId, {
            ...participant,
            isMuted,
            isSpeaking: isMuted ? false : participant.isSpeaking
          });
          broadcast(provider, room);
        },
        async setLocalSpeaking(isSpeaking: boolean) {
          const participant = room.participants.get(input.participantId);
          if (!participant || connection.status !== "connected") {
            return;
          }

          room.participants.set(input.participantId, {
            ...participant,
            isSpeaking: participant.isMuted ? false : isSpeaking
          });
          broadcast(provider, room);
        },
        async leave() {
          if (connection.status === "left") {
            return;
          }

          connection.status = "left";
          room.connections.delete(connection);
          room.participants.delete(input.participantId);
          connection.listeners.clear();
          broadcast(provider, room);

          if (room.participants.size === 0 && room.connections.size === 0) {
            rooms.delete(room.roomId);
          }
        }
      };

      broadcast(provider, room);
      return api;
    }
  };
}

function normalizeOptions(options: VoiceProviderKind | MockVoiceRoomAdapterOptions): MockVoiceRoomAdapterOptions {
  if (typeof options === "string") {
    return { provider: options };
  }

  return options;
}

function getRoom(rooms: Map<string, MockRoom>, roomId: string) {
  const existing = rooms.get(roomId);
  if (existing) {
    return existing;
  }

  const created: MockRoom = {
    roomId,
    participants: new Map(),
    connections: new Set()
  };
  rooms.set(roomId, created);
  return created;
}

function broadcast(provider: VoiceProviderKind, room: MockRoom) {
  for (const connection of room.connections) {
    const snapshot = buildSnapshot(provider, room, connection);
    for (const listener of connection.listeners) {
      listener(snapshot);
    }
  }
}

function buildSnapshot(provider: VoiceProviderKind, room: MockRoom, connection: MockConnection): VoiceRoomSnapshot {
  const participants = Array.from(room.participants.values()).map((participant) => ({
    ...participant,
    isLocal: participant.id === connection.participantId
  }));
  const localParticipant = room.participants.get(connection.participantId);

  return {
    provider,
    roomId: room.roomId,
    status: connection.status,
    localParticipantId: connection.participantId,
    isMuted: localParticipant?.isMuted ?? false,
    participants
  };
}
