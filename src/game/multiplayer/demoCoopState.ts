export type DemoCoopRole = "solo" | "host" | "guest";
export type DemoCoopConnectionStatus = "online" | "reconnecting" | "offline";

export interface DemoCoopPlayer {
  peerId: string;
  role: "host" | "player";
  slotIndex: 0 | 1 | 2;
  displayName: string;
  ready: boolean;
  connected: boolean;
  connectionStatus: DemoCoopConnectionStatus;
  isLocal: boolean;
}

export interface DemoCoopState {
  role: DemoCoopRole;
  roomId: string | null;
  capacity: 3;
  hostPeerId: string | null;
  localPeerId: string | null;
  players: DemoCoopPlayer[];
  localReady: boolean;
  remoteReady: boolean;
  remoteConnected: boolean;
  remoteDisplayName: string | null;
}

export function createInitialDemoCoopState(): DemoCoopState {
  return {
    role: "solo",
    roomId: null,
    capacity: 3,
    hostPeerId: null,
    localPeerId: null,
    players: [],
    localReady: false,
    remoteReady: false,
    remoteConnected: false,
    remoteDisplayName: null
  };
}

export function createDemoCoopRoomId(stageId: string) {
  const normalized = stageId.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
  return `coop-${normalized || "room"}`;
}

export function hostDemoCoopRoom(stageId: string): DemoCoopState {
  return {
    role: "host",
    roomId: createDemoCoopRoomId(stageId),
    capacity: 3,
    hostPeerId: "host",
    localPeerId: "host",
    players: [
      {
        peerId: "host",
        role: "host",
        slotIndex: 0,
        displayName: "K-27 Host",
        ready: false,
        connected: true,
        connectionStatus: "online",
        isLocal: true
      }
    ],
    localReady: false,
    remoteReady: true,
    remoteConnected: true,
    remoteDisplayName: "Morrow"
  };
}

export function joinDemoCoopRoom(stageId: string, localPeerId = "guest"): DemoCoopState {
  return {
    role: "guest",
    roomId: createDemoCoopRoomId(stageId),
    capacity: 3,
    hostPeerId: "host",
    localPeerId,
    players: [
      {
        peerId: "host",
        role: "host",
        slotIndex: 0,
        displayName: "K-27 Host",
        ready: true,
        connected: true,
        connectionStatus: "online",
        isLocal: false
      },
      {
        peerId: localPeerId,
        role: "player",
        slotIndex: 1,
        displayName: "Morrow",
        ready: false,
        connected: true,
        connectionStatus: "online",
        isLocal: true
      }
    ],
    localReady: false,
    remoteReady: true,
    remoteConnected: true,
    remoteDisplayName: "K-27 Host"
  };
}

export function toggleDemoCoopReady(state: DemoCoopState): DemoCoopState {
  if (state.role === "solo") {
    return state;
  }

  return {
    ...state,
    localReady: !state.localReady,
    players: state.players.map((player) =>
      player.peerId === state.localPeerId
        ? {
            ...player,
            ready: !state.localReady
          }
        : player
    )
  };
}

export function leaveDemoCoopRoom(): DemoCoopState {
  return createInitialDemoCoopState();
}

export function isDemoCoopLaunchReady(state: DemoCoopState) {
  if (state.role === "solo") {
    return false;
  }

  const connectedPlayers = state.players.filter((player) => player.connected);
  return connectedPlayers.length >= 2 && connectedPlayers.every((player) => player.ready);
}
